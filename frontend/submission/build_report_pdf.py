"""Render REPORT.md as a two-column academic paper (US Letter) with headless Chrome. No model, no network.
usage: python frontend/submission/build_report_pdf.py OUT_DIR --authors "Name (roll no), ..." [--pdf PATH] [--chrome PATH]
Needs markdown-it-py. Figures: src="repo:<path>" (repository) and src="build:<file>" (OUT_DIR/_build/figures, made by
build_report_figures.py). Writes OUT_DIR/ChequeVerify_Report.pdf (or --pdf) and keeps the HTML in OUT_DIR/_build.
Layout conventions of a LaTeX two-column article: 10 pt Times-style body, 14.3 pt section heads, 9 pt captions and
references, booktabs-style tables, captions below floats; class "wide" makes a figure or table span both columns."""
import argparse
import html
import os
import re
import shutil
import subprocess
from pathlib import Path

from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--authors", required=True, help='comma-separated, e.g. "Name A (i000001), Name B (i000002)"')
ap.add_argument("--affiliation", default="Department of AI &amp; DS, FAST-NUCES")
ap.add_argument("--course", default="Computer Vision, Fall 2026")
ap.add_argument("--pdf")
ap.add_argument("--chrome", default=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
a = ap.parse_args()
OUT = Path(a.out)
BUILD = OUT / "_build"
FIGS = BUILD / "figures"

src = (ROOT / "frontend/submission/REPORT.md").read_text(encoding="utf-8")
src = re.sub(r"<!--.*?-->", "", src, flags=re.S).strip()
title, body = src.split("\n", 1)
title = title.lstrip("# ").strip()
for tag, base in (("repo:", ROOT), ("build:", FIGS)):
    for rel in re.findall(rf'src="{tag}([^"]+)"', body):
        p = (base / rel).resolve()
        assert p.is_file(), p
        body = body.replace(f'src="{tag}{rel}"', f'src="{p.as_uri()}"')
md = MarkdownIt("commonmark", {"html": True, "typographer": False}).enable("table")
c = md.render(body)

# Headings: "1. Title" -> number + title (hanging), subsections "1.1 Title", appendix "A".
c = re.sub(r"<h2>(\d+)\. (.*?)</h2>", r'<h2><span class="no">\1</span><span>\2</span></h2>', c)
c = re.sub(r"<h2>Appendix ([A-Z])\. (.*?)</h2>", r'<h2 class="app"><span class="no">\1</span><span>\2</span></h2>', c)
c = re.sub(r"<h3>(\d+\.\d+) (.*?)</h3>", r'<h3><span class="no">\1</span><span>\2</span></h3>', c)
# Tables: caption paragraph before the table -> float with the caption below, as in the reference.
c = re.sub(r'<p class="tcap( wide)?">(.*?)</p>\s*(<table>.*?</table>)',
           lambda m: f'<div class="float tbl{m[1] or ""}">{m[3]}<p class="cap">{m[2]}</p></div>', c, flags=re.S)
c = re.sub(r"<b>(Figure|Table) (\d+)\.</b>", r"<b>\1 \2:</b>", c)
c = re.sub(r'<figure( class="wide")?>', lambda m: f'<figure class="float{" wide" if m[1] else ""}">', c)
c = c.replace("<figcaption>", '<figcaption class="cap">')
assert "tcap" not in c, "table caption not attached to a table"

title_html = re.sub(r"(\w+-\w+)", r'<span style="white-space:nowrap">\1</span>', html.escape(title))
authors = "".join(f"<span>{html.escape(x.strip())}</span>" for x in a.authors.split(","))
CSS = """
@page { size: 612pt 792pt; margin: 54pt 54pt 58pt 54pt;
  @bottom-center { content: counter(page); font: 10pt 'Times New Roman', serif; color: #000; } }
html { font: 10pt/12pt 'Times New Roman', 'TeX Gyre Termes', serif; color: #000; background: #fff; }
body { margin: 0; -webkit-font-smoothing: auto; }
header.tb { text-align: center; margin: 22pt 0 20pt; }
header.tb h1 { font: bold 17.2pt/21pt 'Times New Roman', serif; margin: 0 auto 13pt; text-wrap: balance; max-width: 470pt; }
header.tb .au { font-size: 12pt; line-height: 15pt; }
header.tb .au span { display: inline-block; margin: 0 14pt; }
main { columns: 2; column-gap: 22pt; column-fill: balance; widows: 2; orphans: 2; }
p { margin: 0 0 5pt; text-align: justify; hyphens: auto; }
h2 { font: bold 14.3pt/17pt 'Times New Roman', serif; margin: 14pt 0 8pt; padding-left: 26pt; text-indent: -26pt; break-after: avoid; }
h2:first-child { margin-top: 0; }
h2 .no { display: inline-block; min-width: 26pt; text-indent: 0; }
h3 { font: bold 12pt/14pt 'Times New Roman', serif; margin: 10pt 0 5pt; padding-left: 30pt; text-indent: -30pt; break-after: avoid; }
h3 .no { display: inline-block; min-width: 30pt; text-indent: 0; }
h2 + h3 { margin-top: 4pt; }
strong, b { font-weight: bold; }
ul, ol { margin: 0 0 6pt; padding-left: 15pt; } li { margin: 0 0 2pt; text-align: justify; hyphens: auto; }
li > ul { margin: 2pt 0 0; } li::marker { font-weight: normal; }
ul > li::marker { content: "\\2022  "; }
code { font: 8.6pt 'Consolas', 'Courier New', monospace; hyphens: none; }
a { color: #000; text-decoration: none; }
.float { break-inside: avoid; margin: 4pt 0 10pt; }
.wide { column-span: all; margin: 4pt 0 12pt; }
figure { text-align: center; }
figure img { max-width: 100%; display: block; margin: 0 auto 5pt; }
.cap { font: 9pt/11pt 'Times New Roman', serif; text-align: justify; margin: 5pt 0 0; hyphens: auto; }
table { border-collapse: collapse; font: 9pt/11pt 'Times New Roman', serif; margin: 0 auto; width: 100%; }
.wide table { width: auto; min-width: 72%; }
td:first-child { hyphens: none; }
th, td { padding: 1.6pt 4pt; text-align: left; vertical-align: top; }
th { font-weight: normal; border-top: 1pt solid #000; border-bottom: .5pt solid #000; }
tbody tr:last-child td { border-bottom: 1pt solid #000; }
/* grid, not position:absolute: out-of-flow numbers stop Chrome balancing the columns */
.eq { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; margin: 6pt 0 8pt; }
.eq::before { content: ''; }
.eq math { font-size: 11pt; }
.eqno { justify-self: end; font-size: 10pt; }
ol.refs { font-size: 9pt; line-height: 11pt; padding-left: 19pt; margin-top: 0; }
ol.refs li { margin: 0 0 1.5pt; text-align: left; }
ol.refs li::marker { content: "[" counter(list-item) "] "; }
h2.app { margin-top: 16pt; }
"""
page = f"""<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>{html.escape(title)}</title>
<meta name="author" content="{html.escape(a.authors)}"><style>{CSS}</style></head><body>
<header class="tb"><h1>{title_html}</h1>
<div class="au">{authors}</div>
<div class="au"><span>{a.affiliation}</span><span>{a.course}</span></div></header>
<main>{c}</main></body></html>"""
BUILD.mkdir(parents=True, exist_ok=True)
hp = BUILD / "report.html"
hp.write_text(page, encoding="utf-8")
pdf = Path(a.pdf) if a.pdf else OUT / "ChequeVerify_Report.pdf"
# Chrome hyphenates only with its downloaded dictionaries; give the headless run its own profile holding a copy of
# them (the user's own profile is never used). Without them the text is still correct, only unhyphenated.
prof = BUILD / "chrome_profile"
hy = Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/User Data/hyphen-data"
if hy.is_dir() and not (prof / "hyphen-data").is_dir():
    shutil.copytree(hy, prof / "hyphen-data")
subprocess.run([a.chrome, "--headless=new", f"--user-data-dir={prof}", "--disable-gpu", "--no-pdf-header-footer",
                "--allow-file-access-from-files", f"--print-to-pdf={pdf}", hp.as_uri()],
               check=True, capture_output=True, timeout=180)
# Chrome silently shrinks every page when any element is wider than the text block (a no-wrap table did this once:
# 10 pt text came out at 8.4 pt). Refuse such a PDF: the cap height of 10 pt Times New Roman is about 6.6 pt.
try:
    import statistics
    import pypdfium2
    tp = pypdfium2.PdfDocument(str(pdf))[0].get_textpage()
    caps = [tp.get_charbox(i) for i in range(tp.count_chars()) if tp.get_text_range(i, 1) in "BDEHT"]
    cap = statistics.median(b[3] - b[1] for b in caps)
    assert cap > 6.3, f"Chrome scaled the page down (cap height {cap:.2f} pt, expected about 6.6): something is too wide"
except ImportError:
    print("pypdfium2 not installed: page-scale check skipped")
try:  # Chrome writes only the title; add the authors to the document properties (pages are copied unchanged)
    from pypdf import PdfWriter
    w = PdfWriter(clone_from=pdf)
    w.add_metadata({"/Title": title, "/Author": html.unescape(a.authors), "/Subject": html.unescape(a.course)})
    with open(pdf, "wb") as fh:
        w.write(fh)
except ImportError:
    print("pypdf not installed: author metadata not set")
print("->", pdf, f"{pdf.stat().st_size / 1e6:.1f} MB")
