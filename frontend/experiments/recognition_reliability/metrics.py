"""Metrics from raw dev outputs. Usage: metrics.py <scratch> <dev.json> [<dev.json> ...]"""
import json, sys
sys.path.insert(0, sys.argv[1])
from amountseg import split_unique, value
import eval_metrics as em

def lev(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1): cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]

def cer(p, g): return lev(p, g) / max(1, len(g))

R = []
for f in sys.argv[2:]: R += json.load(open(f))
VARS = [("whole", "baseline"), ("whole", "proposed"), ("lines", "baseline"), ("lines", "proposed"), ("words", "baseline"), ("words", "proposed")]
def pieces(r, v, m):
    x = r[f"{v}_{m}"]
    return [x["raw"]] if isinstance(x, dict) else x
out = {}
for kind in ("syn", "gnhk"):
    S = [r for r in R if r["kind"] == kind]
    if not S: continue
    out[kind] = {"n": len(S)}
    print(f"\n== {kind}  n={len(S)}")
    if kind == "syn":
        print(f"{'pipeline':22s} {'CER':>6s} {'CERnosp':>8s} {'parsed':>7s} {'correct':>8s} {'WRONG':>6s} | +textseg: {'parsed':>6s} {'correct':>8s} {'WRONG':>6s}")
    else:
        print(f"{'pipeline':22s} {'CER':>6s} {'CERnosp':>8s} {'WER':>6s} {'exact':>6s} {'amount-parse(textseg)':>22s}")
    for v, m in VARS:
        row = {}
        cs, cn, par, cor, wro, par2, cor2, wro2, we, ex, fp = [], [], 0, 0, 0, 0, 0, 0, [], 0, 0
        for r in S:
            pc = pieces(r, v, m); pred = " ".join(p for p in pc if p).strip(); g = r["gt"]
            cs.append(cer(pred.lower(), g.lower())); cn.append(cer(pred.lower().replace(" ", ""), g.lower().replace(" ", "")))
            if kind == "syn":
                gv = str(em.words_value(g))
                v1 = value(pc, False); v2 = value(pc, True)
                par += v1 is not None; cor += v1 == gv; wro += v1 is not None and v1 != gv
                par2 += v2 is not None; cor2 += v2 == gv; wro2 += v2 is not None and v2 != gv
            else:
                pw, gw = pred.lower().split(), g.lower().split()
                we.append(lev(pw, gw) / len(gw)); ex += pred.lower() == g.lower()
                fp += value(pc, True) is not None
        n = len(S); mean = lambda x: sum(x) / len(x)
        row = {"cer": round(mean(cs), 3), "cer_nospace": round(mean(cn), 3)}
        if kind == "syn":
            row.update(parsed=par, correct=cor, wrong=wro, ts_parsed=par2, ts_correct=cor2, ts_wrong=wro2)
            print(f"{v+'/'+m:22s} {row['cer']:6.3f} {row['cer_nospace']:8.3f} {par:7d} {cor:8d} {wro:6d} |           {par2:6d} {cor2:8d} {wro2:6d}")
        else:
            row.update(wer=round(mean(we), 3), exact=ex, textseg_false_amounts=fp)
            print(f"{v+'/'+m:22s} {row['cer']:6.3f} {row['cer_nospace']:8.3f} {row['wer']:6.3f} {ex:6d} {fp:22d}")
        out[kind][f"{v}/{m}"] = row
    # segmentation geometry
    if kind == "syn":
        ml = sum(r["n_lines"] for r in S); amb = sum(1 for r in S for L in r["lines"] if L["words"] is None); tot = sum(len(r["lines"]) for r in S)
        cnt = sum(1 for r in S if all(L["words"] is not None for L in r["lines"]) and sum(len(L["words"]) for L in r["lines"]) == len(r["gt"].split()))
        print(f"segmentation: lines found {ml} (multi-line crops {sum(r['n_lines']>1 for r in S)}), lines refused as ambiguous {amb}/{tot}, crops with exact word count {cnt}/{len(S)}")
    else:
        amb = sum(1 for r in S for L in r["lines"] if L["words"] is None)
        cnt = sum(1 for r in S if r["n_lines"] == 1 and r["lines"][0]["words"] and len(r["lines"][0]["words"]) == len(r["gt"].split()))
        over = sum(1 for r in S if r["n_lines"] == 1 and r["lines"][0]["words"] and len(r["lines"][0]["words"]) > len(r["gt"].split()))
        print(f"segmentation: single-line {sum(r['n_lines']==1 for r in S)}/{len(S)}, ambiguous lines {amb}, exact word count {cnt}/{len(S)}, over-split {over}")
    out[kind]["segmentation"] = {"ambiguous_lines": amb, "exact_word_count": cnt}
json.dump(out, open(sys.argv[2].replace(".json", "_metrics.json"), "w"), indent=1)
