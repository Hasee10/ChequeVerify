"""Shared fixture: frozen words_value and the Python segmentation on many strings; the TS port must match exactly."""
import json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from amountseg import segment, em  # noqa: E402
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
def b100(n): return ONES[n] if n < 20 else TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])
def words(n, title=False, and_=True):
    parts = []
    if n >= 1000: parts += [b100(n // 1000), "thousand"]; n %= 1000
    if n >= 100: parts += [ONES[n // 100], "hundred"]; n %= 100
    if n: parts += (["and"] if parts and and_ else []) + [b100(n)]
    s = " ".join(parts)
    return s.title() if title else s
texts = set()
for n in list(range(1, 130)) + list(range(130, 10000, 37)):
    for t in (words(n), words(n, True), words(n, and_=False)):
        texts.add(t); texts.add(t.replace(" ", "")); texts.add(t.replace(" ", "") + "only"); texts.add(t + " only")
texts |= {"five lakh twenty thousand", "fivelakhtwentythousand", "one crore", "onecrore", "ten million", "tenmillion",
          "two lakhs", "twolakhs", "rupees five hundred only", "rupeesfivehundredonly", "five hundred rupees only",
          "fivehundredrupeesonly", "five hundred and fifty paisa", "fivehundredandfiftypaisa", "twenty rupees and fifty paise",
          "oner", "Fivethousandanty", "imiminsimation", "andonly", "fiventhousand only", "only", "and", "rupees", "zero",
          "onezero", "fivethousand five", "Fiventhousand", "Twhousandintuderand", "seventeen", "sevenseventeen",
          "eightyeight", "eighty eight", "hundred", "thousandthousand", "fourtyseven", "ninetynine", "ninety-nine",
          "Five-thousand", "5000", "Rs 5000", "", "  ", "a", "onethousandonehundredandone", "sixty six", "sixtysix",
          "elevenhundred", "twentyten", "onehundredthousand", "fivehundredthousand", "nineninenine"}
for f in ("results/devA_raw.json", "results/diagnostic_two_samples.json"):
    for r in json.load(open(HERE / f, encoding="utf-8")):
        for k, v in r.items():
            if k.startswith(("whole_", "lines_", "words_")) and k != "lines_info":
                for p in ([v["raw"]] if isinstance(v, dict) else v): texts.add(p)
                if isinstance(v, list): texts.add(" ".join(v))
rows = []
for t in sorted(texts):
    v = em.words_value(t)
    rows.append({"text": t, "words_value": None if v is None else f"{v:.2f}", "segment": segment(t)})
out = HERE.parents[1] / "tests" / "fixtures" / "amount_words_fixture.json"
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps({"source": "scripts/eval_metrics.py words_value (frozen) + experiments amountseg.py", "rows": rows}, ensure_ascii=False), encoding="utf-8")
import collections
print(len(rows), collections.Counter(r["segment"]["status"] for r in rows), "valid strict:", sum(r["words_value"] is not None for r in rows), out)
