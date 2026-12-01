# Write browser-equivalent grayscale (EXIF-oriented, <=1024 wide, BT.601 luma) for the suggestion code.
import sys, json
from PIL import Image, ImageOps
out = {}
for p in sys.argv[2:]:
    im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
    s = min(1.0, 1024 / im.width)
    if s < 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.BILINEAR)
    g = im.convert("L")
    name = p.replace("\\", "/").split("/")[-1].rsplit(".", 1)[0]
    open(f"{sys.argv[1]}/{name}.gray", "wb").write(g.tobytes())
    out[name] = {"w": g.width, "h": g.height, "orig": p}
json.dump(out, open(f"{sys.argv[1]}/index.json", "w"), indent=1)
print(out)
