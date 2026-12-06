"""E5, one bounded experiment (FINAL-03 A3): are the frozen decoder's own alternative hypotheses useful?

The upstream bidirectional beam search (third_party/LoGoHTR/comer/utils/generation_utils.py, beam_search) rescores
2 x beam_size = 20 hypotheses and returns only the best. `nbest` below repeats that function's steps with the same
upstream calls (_beam_search, _rate, to_tgt_output, BeamSearchScorer) and returns all 20 with their scores; nothing
upstream or frozen is changed. Faithfulness check: its best hypothesis must equal the engine's output on every crop.

Pre-registered rule (written before the run):
  - top-1 parses under the frozen strict grammar -> keep it (never replaced);
  - else take the distinct strict values among the 20 hypotheses; exactly one value -> 'alternative', else none.
  The other field is never consulted; the score is used only for ranking, never as a confidence.
Stop rule: if the rule adds any wrong value, or adds no exact value, the stable pipeline is kept and nothing ships.

Data: dev split A of the fresh synthetic cheques (train parquet, never used by the research; build_dev.py), ATHN mode
(the deployed default), words and figures crops. Locked research samples are not used.
usage: nbest.py [--limit N] [--fields written,numeric]   -> results/e5_nbest_devA_<fields>.json"""
import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import ROOT, engine, load_rgb  # noqa: E402

import torch  # noqa: E402
from einops import rearrange  # noqa: E402
import athn  # noqa: E402  (frozen, on the path set by backend.engine)
import eval_metrics as em  # noqa: E402
import smoke_inference as si  # noqa: E402
engine()  # loading the frozen model puts the upstream package (third_party/LoGoHTR) on the path
from comer.datamodule import vocab  # noqa: E402
from comer.utils.beam_search import BeamSearchScorer  # noqa: E402
from comer.utils.utils import to_tgt_output  # noqa: E402


def nbest(m, src, src_mask, beam_size, max_len, alpha, early_stopping, temperature, **_):
    """Upstream beam_search steps for batch 1, returning every rescored hypothesis (sequence, score)."""
    batch_size = src[0].shape[0] * 2
    batch_beam_size = batch_size * beam_size
    half = batch_beam_size // 2
    for i in range(len(src)):
        src[i] = torch.cat((src[i], src[i]), dim=0)
        src_mask[i] = torch.cat((src_mask[i], src_mask[i]), dim=0)
    l2r = torch.full((batch_size // 2, 1), fill_value=vocab.SOS_IDX, dtype=torch.long, device=m.device)
    r2l = torch.full((batch_size // 2, 1), fill_value=vocab.EOS_IDX, dtype=torch.long, device=m.device)
    scorer = BeamSearchScorer(batch_size, beam_size, alpha, early_stopping, m.device)
    hyps, scores = m._beam_search(src=src, src_mask=src_mask, input_ids=torch.cat((l2r, r2l), dim=0), beam_scorer=scorer,
                                  beam_size=beam_size, max_len=max_len, temperature=temperature)
    for i in range(half, batch_beam_size):
        hyps[i] = torch.flip(hyps[i], dims=[0])
    lens = [len(h) + 1 for h in hyps]
    r2l_tgt, r2l_out = to_tgt_output(hyps[:half], "r2l", m.device, pad_to_len=max(lens))
    l2r_tgt, l2r_out = to_tgt_output(hyps[half:], "l2r", m.device, pad_to_len=max(lens))
    rev = m._rate(src, src_mask, torch.cat((l2r_tgt, r2l_tgt), dim=0), torch.cat((l2r_out, r2l_out), dim=0), alpha, temperature)
    scores = scores + torch.cat((rev[half:], rev[:half]), dim=0)
    scores = rearrange(scores, "(b m) -> b m", b=batch_size)
    a, b = torch.chunk(scores, 2, dim=0)
    flat = torch.cat((a, b), dim=1)[0]                       # [2 * beam_size], same order as upstream
    idx = [(k // beam_size) * half + (k % beam_size) for k in range(2 * beam_size)]
    return [(hyps[j], float(flat[k])) for k, j in enumerate(idx)]


def run(rgb, field):
    eng = engine()
    img, _ = athn.apply(rgb, eng.proposed_cfg)
    lit = eng.model
    with torch.inference_mode():
        x, msk = si.preprocess_array(img)
        cm = lit.comer_model
        feature, fmask = cm.encoder(x, msk)                       # as comer.CoMER.beam_search does
        alts = nbest(cm.decoder, [feature], [fmask], **lit.hparams)
    texts = [("".join(eng.vocab.indices2words(h.tolist())), s) for h, s in alts]
    texts.sort(key=lambda t: -t[1])
    return texts


def value(text, field):
    v = em.numeric_value(text) if field == "numeric" else em.words_value(text)
    return None if v is None else f"{v:.2f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    ap.add_argument("--fields", default="written,numeric", help="comma list; numeric-only run added after the time budget ran out")
    a = ap.parse_args()
    idx = json.loads((ROOT / "frontend/.demo-data/rr/dev_index.json").read_text(encoding="utf-8"))
    items = [x for x in idx["syn"] if x["split"] == "A"][: a.limit]
    fields = a.fields.split(",")
    out, rows = HERE / "results" / f"e5_nbest_devA_{'_'.join(fields)}.json", []
    for k, it in enumerate(items):
        for field, suffix, gt_text in (("written", "words", it["words_gt"]), ("numeric", "num", it["fig_gt"])):
            if field not in fields:
                continue
            rgb = load_rgb(ROOT / "frontend/.demo-data/rr" / f"{it['id']}_{suffix}.png")
            h, w = rgb.shape[:2]
            if not (1 / 64 <= h / w <= 17):
                rows.append({"id": it["id"], "field": field, "skipped": "aspect outside the model range"})
                continue
            t0 = time.perf_counter()
            ref = engine().recognize(rgb, field, "proposed")["raw_text"]     # the deployed path, unchanged
            alts = run(rgb, field)
            s = time.perf_counter() - t0
            gt = value(gt_text, field)
            top1 = value(alts[0][0], field)
            vals = sorted({value(t, field) for t, _ in alts} - {None})
            alt = None if top1 is not None else (vals[0] if len(vals) == 1 else None)
            rows.append({"id": it["id"], "field": field, "gt_text": gt_text, "gt": gt, "engine_top1": ref,
                         "faithful": alts[0][0] == ref, "hyps": [[t, round(sc, 4)] for t, sc in alts],
                         "top1_value": top1, "distinct_values": vals, "rule_value": top1 if top1 is not None else alt,
                         "oracle_exact": gt is not None and gt in vals, "seconds": round(s, 2)})
            print(f"{k + 1}/{len(items)} {it['id']} {field}: top1={alts[0][0]!r} vals={vals} gt={gt}", flush=True)
    done = [r for r in rows if "skipped" not in r]
    summ = {}
    for field in fields:
        R = [r for r in done if r["field"] == field]
        t_ex = sum(r["top1_value"] is not None and r["top1_value"] == r["gt"] for r in R)
        t_wr = sum(r["top1_value"] is not None and r["top1_value"] != r["gt"] for r in R)
        r_ex = sum(r["rule_value"] is not None and r["rule_value"] == r["gt"] for r in R)
        r_wr = sum(r["rule_value"] is not None and r["rule_value"] != r["gt"] for r in R)
        summ[field] = {"n": len(R), "top1_exact": t_ex, "top1_wrong": t_wr, "rule_exact": r_ex, "rule_wrong": r_wr,
                       "added_exact": r_ex - t_ex, "added_wrong": r_wr - t_wr,
                       "oracle_any_of_20_exact": sum(r["oracle_exact"] for r in R),
                       "faithful": sum(r["faithful"] for r in R)}
    verdict = ("keep stable pipeline" if any(s["added_wrong"] > 0 for s in summ.values())
               or sum(s["added_exact"] for s in summ.values()) == 0 else "promising on dev only: needs independent evaluation")
    json.dump({"rule": "top-1 if it parses, else the single distinct strict value among the 20 hypotheses",
               "data": "dev split A, fresh synthetic cheques, ATHN", "summary": summ, "verdict": verdict,
               "skipped": [r for r in rows if "skipped" in r], "rows": done}, open(out, "w", encoding="utf-8"), indent=1)
    print(json.dumps(summ, indent=1), verdict, "->", out)


if __name__ == "__main__":
    main()
