"""Raw recognition outputs on a dev split for: whole crop (frozen modes), per-line, per-word (image segmentation).
Usage: run_dev.py <scratch> <split A|B|diag> <out.json>. Metrics are computed separately from the raw outputs."""
import json, sys, time
sys.path.insert(0, sys.argv[1])
from harness import *
from segment import segment
split, outp = sys.argv[2], sys.argv[3]
D = ROOT / "frontend/.demo-data/rr"; idx = json.load(open(D / "dev_index.json"))
items = []
if split == "diag":
    items = [("SYN_0102_words", ROOT / "data/benchmarks/syn_cheques/SYN_0102_words.png", "Two Thousand Nine Hundred and Forty Seven", "syn_locked_test_diagnostic"),
             ("H09_crop", ROOT / "data/handwritten_examples/crops/H09.png", "Five thousand only", "genuine_examined"),
             ("sample_example9_full", ROOT / "data/handwritten_examples/raw/sample_example9.jpeg", "Five thousand only", "genuine_examined")]
else:
    items += [(s["id"], D / f"{s['id']}_words.png", s["words_gt"], "syn") for s in idx["syn"] if s["split"] == split and s["words_gt"]]
    items += [(g["id"], D / f"{g['id']}.png", g["gt"], "gnhk") for g in idx["gnhk_lines"] if g["split"] == split]
res = []
done = {r["id"] for r in json.load(open(outp))} if Path(outp).exists() else set()
if done: res = json.load(open(outp))
t0 = time.time()
for k, (iid, p, gt, kind) in enumerate(items):
    if iid in done: continue
    rgb = load_rgb(p); seg, info = segment(rgb)
    r = {"id": iid, "kind": kind, "gt": gt, "n_lines": len(seg), "lines_info": {k2: v for k2, v in info.items()},
         "lines": [{"box": [int(v) for v in L["box"]], "words": None if L["words"] is None else [[int(v) for v in b] for b in L["words"]],
                    "ambiguous_gaps": L["word_info"].get("ambiguous_gaps")} for L in seg]}
    for mode in ("baseline", "proposed"):
        r[f"whole_{mode}"] = rec(rgb, "written", mode)
        r[f"lines_{mode}"] = [rec(rgb[L["box"][1]:L["box"][3], :], "written", mode)["raw"] for L in seg] if len(seg) > 1 else [r[f"whole_{mode}"]["raw"]]
        pieces = []
        for L in seg:
            for (a, b, c, d) in (L["words"] or [L["box"]]):
                pieces.append(rec(rgb[b:d, a:c], "written", mode)["raw"])
        r[f"words_{mode}"] = pieces
    res.append(r)
    json.dump(res, open(outp, "w"), indent=1, default=str)
    print(f"{k+1}/{len(items)} {time.time()-t0:.0f}s {iid} | {gt} | B:{r['whole_baseline']['raw']} | A:{r['whole_proposed']['raw']} | wordsA:{' '.join(r['words_proposed'])}", flush=True)
print("DONE", len(res))
