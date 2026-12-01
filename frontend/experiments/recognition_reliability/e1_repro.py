import json, sys
sys.path.insert(0, sys.argv[1])
from harness import *
RR = sys.argv[1]
sug = json.load(open(f"{RR}/suggest.json"))
src = {"SYN_0102_words": ROOT / "data/benchmarks/syn_cheques/SYN_0102_words.png",
       "sample_example9": ROOT / "data/handwritten_examples/raw/sample_example9.jpeg"}
out = {}
for name, p in src.items():
    rgb = load_rgb(p); out[name] = {"image_wh": [rgb.shape[1], rgb.shape[0]]}
    for field in ("numeric", "written"):
        c, px = crop_frac(rgb, sug[name][field])
        Image.fromarray(c).save(f"{RR}/e1_{name}_{field}.png")
        out[name][field] = {"crop_px": px, "crop_wh": [c.shape[1], c.shape[0]]}
        for mode in ("baseline", "proposed"):
            out[name][field][mode] = rec(c, field, mode)
        print(name, field, json.dumps(out[name][field]), flush=True)
json.dump(out, open(f"{RR}/e1.json", "w"), indent=1)
