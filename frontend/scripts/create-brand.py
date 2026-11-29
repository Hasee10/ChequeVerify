"""Build scalable, outlined brand variants from the shared approved geometry.
Requires fontTools only at asset-authoring time. No source-image processing.
"""
import json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen

ROOT = Path(__file__).resolve().parents[1]
spec = json.loads((ROOT / 'src/brand/identity.json').read_text())
out = ROOT / 'public/brand'
palette = spec['palette']
defs = '<defs>' + ''.join(
    f'<linearGradient id="{name}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{color}"/><stop offset="1" stop-color="{color}" stop-opacity=".78"/></linearGradient>'
    for name, color in palette.items()) + '</defs>'
paths = ''.join(f'<path data-layer="{p["id"]}" d="{p["path"]}" fill="url(#{p["color"]})"/>' for p in spec['layers'])
def svg(content, viewbox, extra=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" {extra}>{defs}{content}</svg>'
out.joinpath('emblem.svg').write_text(svg(paths, '0 0 100 100'), encoding='utf-8')
dark_paths = ''.join(f'<path data-layer="{p["id"]}" d="{p["path"]}" fill="{"#a6b9a2" if p["id"] == "scan-brackets" else palette[p["color"]]}"/>' for p in spec['layers'])
out.joinpath('emblem-dark.svg').write_text(svg(dark_paths, '0 0 100 100'), encoding='utf-8')
# At favicon sizes the same sheets and check retain solid colour and crisp edges.
flat = ''.join(f'<path class="{p["id"]}" d="{p["path"]}" fill="{palette[p["color"]]}"/>' for p in spec['layers'])
out.joinpath('favicon.svg').write_text(svg('<style>@media(prefers-color-scheme:dark){.scan-brackets{fill:#a6b9a2}}</style>' + flat, '0 0 100 100'), encoding='utf-8')
# A restrained offset edge gives publication artwork dimensionality without a raster background.
edge = ''.join(f'<path d="{p["path"]}" fill="{palette[p["color"]]}" opacity=".18" transform="translate(.6 1)"/>' for p in spec['layers'])
out.joinpath('emblem-dimensional-dark.svg').write_text(svg(edge + dark_paths, '0 0 100 100'), encoding='utf-8')
out.joinpath('emblem-dimensional.svg').write_text(svg(edge + paths, '0 0 100 100'), encoding='utf-8')

font = instantiateVariableFont(TTFont(ROOT / 'public/fonts/Manrope.ttf'), {'wght': 550})
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
scale, x = 44 / font['head'].unitsPerEm, 112
def lettering(dark=False):
    global x
    x = 112
    result = ''
    for index, char in enumerate('ChequeVerify'):
        glyph = glyphs[cmap[ord(char)]]
        pen = SVGPathPen(glyphs); glyph.draw(pen)
        color = ('#f4f2e9' if index < 6 else '#cbb7ce') if dark else palette['charcoal' if index < 6 else 'plum']
        result += f'<path d="{pen.getCommands()}" transform="translate({x:.3f} 65) scale({scale:.6f} {-scale:.6f})" fill="{color}"/>'
        x += glyph.width * scale - 1.45
    return result
for dark in [False, True]:
    word = lettering(dark)
    out.joinpath('wordmark-dark.svg' if dark else 'wordmark.svg').write_text(svg((dark_paths if dark else paths) + word, f'0 0 {x+4:.2f} 100'), encoding='utf-8')
print('Created shared SVG variants from identity.json; wordmarks contain paths, not font dependencies.')
