"""Write the report as an editable Word file (.docx) with the same content and layout as the PDF. No model, no network.
usage: python frontend/submission/build_report_docx.py OUT_DIR --authors "Name (roll no), ..." [--docx PATH]
Reads OUT_DIR/_build/report.html, which build_report_pdf.py writes from REPORT.md, so the PDF and the DOCX share one
source. Needs python-docx, lxml and Pillow. Layout: US Letter, 54 pt margins, full-width title block, two columns of
241 pt with a 22 pt gap; wide figures and tables are floating tables placed at the top of the page (text wraps
above and below them in both columns), consecutive ones grouped in figure/table number order.
Equations become native Word equations (OMML); headings use Heading 1/2 so Word's navigation pane works."""
import argparse
import copy
import re
from pathlib import Path
from urllib.parse import unquote
from xml.sax.saxutils import escape

import lxml.html
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING, WD_TAB_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Pt, RGBColor
from PIL import ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--authors", required=True)
ap.add_argument("--affiliation", default="Department of AI & DS, FAST-NUCES")
ap.add_argument("--course", default="Computer Vision, Fall 2026")
ap.add_argument("--docx")
a = ap.parse_args()


def ws(s):
    return re.sub(r"\s+", " ", s or "")


OUT = Path(a.out)
root = lxml.html.parse(str(OUT / "_build/report.html")).getroot()
TITLE = ws(root.find(".//header/h1").text_content()).strip()
MAIN = root.find(".//main")

PAGE_W, MARGIN, GAP = 612, 54, 22
TEXT_W = PAGE_W - 2 * MARGIN                 # 504 pt
COL_W = (TEXT_W - GAP) / 2                   # 241 pt
SERIF, MONO, MATH = "Times New Roman", "Consolas", "Cambria Math"

doc = Document()
for s in doc.sections:  # the template has one section
    s.page_width, s.page_height = Pt(612), Pt(792)
    s.left_margin = s.right_margin = s.top_margin = Pt(MARGIN)
    s.bottom_margin, s.footer_distance, s.header_distance = Pt(58), Pt(28), Pt(28)


def set_font(target, name, size=None, bold=None, italic=None):
    """Font on a style or run; clears the template's theme fonts, which would otherwise win over the name."""
    f = target.font
    f.name = name
    rpr = target.element.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    for k in list(rf.attrib):
        del rf.attrib[k]
    for k in ("ascii", "hAnsi", "cs", "eastAsia"):
        rf.set(qn(f"w:{k}"), name)
    if size:
        f.size = Pt(size)
    if bold is not None:
        f.bold = bold
    if italic is not None:
        f.italic = italic
    f.color.rgb = RGBColor(0, 0, 0)


# pPr children after suppressAutoHyphens in the schema order (CT_PPrBase); it must be inserted before the first one.
_AFTER_SAH = ("kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi",
              "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap",
              "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr",
              "sectPr", "pPrChange")


def no_hyphens(style):
    ppr = style.element.get_or_add_pPr()
    el = parse_xml(f'<w:suppressAutoHyphens {nsdecls("w")}/>')
    nxt = next((c for c in ppr if c.tag in {qn("w:" + t) for t in _AFTER_SAH}), None)
    if nxt is None:
        ppr.append(el)
    else:
        nxt.addprevious(el)


def para_style(name, base="Normal"):
    st = doc.styles[name] if name in [s.name for s in doc.styles] else doc.styles.add_style(name, 1)
    if name != "Normal":
        st.base_style = doc.styles[base]
    return st


normal = doc.styles["Normal"]
set_font(normal, SERIF, 10)
pf = normal.paragraph_format
pf.space_before, pf.space_after, pf.line_spacing = Pt(0), Pt(5), 1.0
pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
pf.widow_control = True

for name, size, before, after, hang in (("Heading 1", 14.3, 14, 8, 26), ("Heading 2", 12, 10, 5, 30)):
    st = doc.styles[name]
    set_font(st, SERIF, size, bold=True, italic=False)
    p = st.paragraph_format
    p.space_before, p.space_after, p.keep_with_next = Pt(before), Pt(after), True
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.left_indent, p.first_line_indent = Pt(hang), Pt(-hang)
    p.tab_stops.add_tab_stop(Pt(hang))
    p.line_spacing = 1.0
    no_hyphens(st)

title_st = para_style("Paper Title")
set_font(title_st, SERIF, 17.2, bold=True)
title_st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
title_st.paragraph_format.space_before, title_st.paragraph_format.space_after = Pt(22), Pt(13)
no_hyphens(title_st)
author_st = para_style("Paper Authors")
set_font(author_st, SERIF, 12)
author_st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
author_st.paragraph_format.space_after = Pt(0)
cap_st = para_style("Float Caption")
set_font(cap_st, SERIF, 9)
cap_st.paragraph_format.space_before, cap_st.paragraph_format.space_after = Pt(5), Pt(10)
ref_st = para_style("Reference")
set_font(ref_st, SERIF, 9)
r = ref_st.paragraph_format
r.alignment, r.space_after, r.left_indent, r.first_line_indent = WD_ALIGN_PARAGRAPH.LEFT, Pt(1.5), Pt(19), Pt(-19)
r.tab_stops.add_tab_stop(Pt(19))
cell_st = para_style("Table Text")
set_font(cell_st, SERIF, 9)
cell_st.paragraph_format.alignment, cell_st.paragraph_format.space_after = WD_ALIGN_PARAGRAPH.LEFT, Pt(0)
eq_st = para_style("Equation")
eq_st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
eq_st.paragraph_format.space_before, eq_st.paragraph_format.space_after = Pt(6), Pt(8)
eq_st.paragraph_format.tab_stops.add_tab_stop(Pt(COL_W / 2), WD_TAB_ALIGNMENT.CENTER)
eq_st.paragraph_format.tab_stops.add_tab_stop(Pt(COL_W), WD_TAB_ALIGNMENT.RIGHT)
fig_st = para_style("Figure")
fig_st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
fig_st.paragraph_format.space_before, fig_st.paragraph_format.keep_with_next = Pt(4), True
list_st = para_style("List Item")
list_st.paragraph_format.space_after = Pt(2)
list_st.paragraph_format.left_indent, list_st.paragraph_format.first_line_indent = Pt(15), Pt(-15)
list_st.paragraph_format.tab_stops.add_tab_stop(Pt(15))

# Hyphenate justified text, as the PDF does.
st_el = doc.settings.element  # schema order: autoHyphenation follows defaultTabStop
st_el.find(qn("w:defaultTabStop")).addnext(parse_xml(f'<w:autoHyphenation {nsdecls("w")}/>'))
zoom = st_el.find(qn("w:zoom"))
if zoom is not None and zoom.get(qn("w:percent")) is None:  # the python-docx template omits the required percent
    zoom.set(qn("w:percent"), "100")


# ---- sections ---------------------------------------------------------------------------------------------------
def set_cols(sect_pr, n):
    cols = sect_pr.find(qn("w:cols"))
    if cols is None:
        cols = parse_xml(f'<w:cols {nsdecls("w")}/>')
        sect_pr.append(cols)
    cols.set(qn("w:num"), str(n))
    cols.set(qn("w:space"), str(int(GAP * 20)))


def section_break(new_cols, start="continuous"):
    """End the current section at the last paragraph and start one with new_cols columns. A continuous start balances
    the columns above the break; "nextPage" lets them fill top to bottom instead (used where the next float cannot fit
    on the page anyway: LibreOffice does not balance a section that contains equation objects)."""
    body = doc.element.body
    final = body.find(qn("w:sectPr"))
    last = final.getprevious()
    if last is None or last.tag != qn("w:p") or last.find(".//" + qn("w:sectPr")) is not None:
        last = doc.add_paragraph()._p  # after a table: Word needs a paragraph to hold the break
        last.get_or_add_pPr().append(parse_xml(f'<w:spacing {nsdecls("w")} w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>'))
    last.get_or_add_pPr().append(copy.deepcopy(final))
    t = final.find(qn("w:type"))
    if t is None:
        final.insert(0, parse_xml(f'<w:type {nsdecls("w")} w:val="{start}"/>'))
    else:
        t.set(qn("w:val"), start)
    set_cols(final, new_cols)


# ---- inline text ------------------------------------------------------------------------------------------------
def add_inline(par, el, fmt=None, include_tail=False):
    parent = dict(fmt or {})  # the tail (text after this element) keeps the enclosing formatting
    fmt = dict(parent)
    tag = el.tag if isinstance(el.tag, str) else ""
    if tag in ("strong", "b"):
        fmt["bold"] = True
    elif tag in ("em", "i"):
        fmt["italic"] = True
    elif tag == "code":
        fmt["code"] = True
    elif tag == "sub":
        fmt["sub"] = True
    elif tag == "sup":
        fmt["sup"] = True
    if tag == "br":
        par.add_run().add_break(WD_BREAK.LINE)
    else:
        emit(par, el.text, fmt)
        for c in el:
            add_inline(par, c, fmt, include_tail=True)
    if include_tail:
        emit(par, el.tail, parent)


def emit(par, text, fmt):
    text = ws(text)
    if not text:
        return
    run = par.add_run(text)
    if fmt.get("bold"):
        run.bold = True
    if fmt.get("italic"):
        run.italic = True
    if fmt.get("code"):
        set_font(run, MONO, 8.6 if not fmt.get("small") else 7.8)
    if fmt.get("sub"):
        run.font.subscript = True
    if fmt.get("sup"):
        run.font.superscript = True


def trim(par):
    runs = [r for r in par.runs if r.text]
    if runs:
        runs[0].text = runs[0].text.lstrip()
        runs[-1].text = runs[-1].text.rstrip()


def paragraph(el, style=None, fmt=None):
    p = doc.add_paragraph(style=style)
    add_inline(p, el, fmt)
    trim(p)
    return p


# ---- MathML -> OMML (the subset REPORT.md uses) -----------------------------------------------------------------
OPEN, CLOSE = "([{", ")]}"


def mrun(text, upright=False):
    sty = "<m:rPr><m:nor/></m:rPr>" if upright else ""
    if len(text) == 1 and 0x1D49C <= ord(text) <= 0x1D4B5:  # e.g. U+1D4A6 -> K in script style (font-independent)
        text, sty = chr(ord("A") + ord(text) - 0x1D49C), '<m:rPr><m:scr m:val="script"/><m:sty m:val="i"/></m:rPr>'
    return (f'<m:r>{sty}<w:rPr><w:rFonts w:ascii="{MATH}" w:hAnsi="{MATH}"/><w:sz w:val="22"/></w:rPr>'
            f'<m:t xml:space="preserve">{escape(text)}</m:t></m:r>')


def is_nary(e):
    return e.tag in ("munder", "munderover") and e[0].tag == "mo" and e[0].text.strip() in "∑∏∫"


def seq(children):
    out, i = [], 0
    while i < len(children):
        c = children[i]
        if is_nary(c):  # the operand runs to the next unmatched closer, or ',' / '=' at the same depth
            j, depth = i + 1, 0
            while j < len(children):
                t = children[j].text.strip() if children[j].tag == "mo" and children[j].text else ""
                if t in OPEN:
                    depth += 1 if t else 0
                elif t in CLOSE and t:
                    if depth == 0:
                        break
                    depth -= 1
                elif t in (",", "=") and depth == 0:
                    break
                j += 1
            sub = f"<m:sub>{conv(c[1])}</m:sub>"
            sup = f"<m:sup>{conv(c[2])}</m:sup>" if c.tag == "munderover" else "<m:sup/>"
            hide = "" if c.tag == "munderover" else '<m:supHide m:val="1"/>'
            out.append(f'<m:nary><m:naryPr><m:chr m:val="{c[0].text.strip()}"/><m:limLoc m:val="undOvr"/>{hide}'
                       f'</m:naryPr>{sub}{sup}<m:e>{seq(children[i + 1:j])}</m:e></m:nary>')
            i = j
            continue
        out.append(conv(c))
        i += 1
    return "".join(out)


def conv(e):
    t, kids = e.tag, list(e)
    text = (e.text or "").strip()
    if t in ("math", "mrow", "mtd"):
        if (len(kids) >= 2 and kids[0].tag == "mo" and (kids[0].text or "").strip() in OPEN):
            o = kids[0].text.strip()
            last = (kids[-1].text or "").strip() if kids[-1].tag == "mo" else None
            if last == CLOSE[OPEN.index(o)]:
                return f'<m:d><m:dPr><m:begChr m:val="{o}"/><m:endChr m:val="{last}"/></m:dPr><m:e>{seq(kids[1:-1])}</m:e></m:d>'
            if o == "{" and len(kids) == 2 and kids[1].tag == "mtable":
                return f'<m:d><m:dPr><m:begChr m:val="{{"/><m:endChr m:val=""/></m:dPr><m:e>{conv(kids[1])}</m:e></m:d>'
        return seq(kids)
    if t == "mi":
        return mrun(text, upright=len(text) > 1)
    if t == "mn":
        return mrun(text)
    if t == "mo":
        return mrun(text, upright=len(text) > 1)
    if t == "mtext":
        return mrun(text, upright=True)
    if t == "mspace":
        return mrun("\u2005")
    if t == "msub":
        return f"<m:sSub><m:e>{conv(kids[0])}</m:e><m:sub>{conv(kids[1])}</m:sub></m:sSub>"
    if t == "msup":
        return f"<m:sSup><m:e>{conv(kids[0])}</m:e><m:sup>{conv(kids[1])}</m:sup></m:sSup>"
    if t == "mover" and kids[1].tag == "mo" and kids[1].text.strip() == "^":
        return f'<m:acc><m:accPr><m:chr m:val="\u0302"/></m:accPr><m:e>{conv(kids[0])}</m:e></m:acc>'
    if t == "mfrac":
        bar = '<m:fPr><m:type m:val="noBar"/></m:fPr>' if e.get("linethickness") == "0" else ""
        return f"<m:f>{bar}<m:num>{conv(kids[0])}</m:num><m:den>{conv(kids[1])}</m:den></m:f>"
    if t == "mtable":
        ncol = max(len(r) for r in kids)
        rows = "".join("<m:mr>" + "".join(f"<m:e>{conv(c)}</m:e>" for c in r) + "</m:mr>" for r in kids)
        return (f'<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="{ncol}"/><m:mcJc m:val="left"/></m:mcPr></m:mc>'
                f'</m:mcs></m:mPr>{rows}</m:m>')
    raise ValueError(f"MathML element not handled: {t}")


def equation(div):
    p = doc.add_paragraph(style="Equation")
    # A minimum line height that already fits the equation: LibreOffice otherwise sizes its equation objects late and
    # stops balancing the columns of the section. "At least" never clips, so Word shows the equation unchanged.
    tall = any(div.find(f".//{t}") is not None for t in ("mfrac", "mtable", "munderover", "munder"))
    p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.AT_LEAST
    p.paragraph_format.line_spacing = Pt(40 if tall else 16)
    eqno = div.find('span[@class="eqno"]').text_content().strip()
    if eqno in COLUMN_BREAK_BEFORE:
        p.add_run().add_break(WD_BREAK.COLUMN)
    p.add_run("\t")
    p._p.append(parse_xml(f'<m:oMath {nsdecls("m", "w")}>{conv(div.find("math"))}</m:oMath>'))
    p.add_run("\t" + eqno)


# ---- tables -----------------------------------------------------------------------------------------------------
FONT9 = ImageFont.truetype("C:/Windows/Fonts/times.ttf", 90)  # 10x size, so getlength()/10 is points at 9 pt


def tw(s):
    return FONT9.getlength(s) / 10


def col_widths(rows, avail, fill):
    n = len(rows[0])
    full = [max(tw(ws(r[c].text_content()).strip()) for r in rows) + 9 for c in range(n)]
    word = [max(max((tw(w) for w in ws(r[c].text_content()).split()), default=0) for r in rows) + 9 for c in range(n)]
    if sum(full) <= avail:
        w = full
        target = avail if fill else max(sum(full), 0.72 * TEXT_W)
        return [x * target / sum(w) for x in w]
    spare = avail - sum(word)
    flex = [f - m for f, m in zip(full, word)]
    return [m + spare * f / sum(flex) for m, f in zip(word, flex)]


def border(cell, **sides):
    tcpr = cell._tc.get_or_add_tcPr()
    b = tcpr.find(qn("w:tcBorders"))
    if b is None:
        b = parse_xml(f'<w:tcBorders {nsdecls("w")}/>')
        tcpr.append(b)
    for side, sz in sides.items():
        b.append(parse_xml(f'<w:{side} {nsdecls("w")} w:val="single" w:sz="{sz}" w:space="0" w:color="000000"/>'))


def table(tbl_el, wide, parent=None):
    rows = [tr.findall("./th") + tr.findall("./td") for tr in tbl_el.iter("tr")]
    widths = col_widths(rows, TEXT_W if wide else COL_W, fill=not wide)
    t = (parent or doc).add_table(len(rows), len(rows[0]))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    tblpr = t._tbl.tblPr
    for tag in ("w:tblBorders", "w:tblStyle"):
        x = tblpr.find(qn(tag))
        if x is not None:
            tblpr.remove(x)
    look = tblpr.find(qn("w:tblLook"))  # schema order: tblCellMar comes before tblLook
    (look.addprevious if look is not None else tblpr.append)(parse_xml(f'<w:tblCellMar {nsdecls("w")}><w:top w:w="32" w:type="dxa"/><w:left w:w="80" w:type="dxa"/>'
                           f'<w:bottom w:w="32" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>'))
    grid = t._tbl.tblGrid.findall(qn("w:gridCol"))
    for i, w in enumerate(widths):
        grid[i].set(qn("w:w"), str(int(w * 20)))
    for ri, (row_el, row) in enumerate(zip(rows, t.rows)):
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        for ci, (src, cell) in enumerate(zip(row_el, row.cells)):
            cell.width = Pt(widths[ci])
            p = cell.paragraphs[0]
            p.style = doc.styles["Table Text"]
            p.paragraph_format.keep_with_next = True  # keeps the rows and the caption together
            add_inline(p, src, {"small": True})
            trim(p)
            if ri == 0:
                border(cell, top=8, bottom=4)
            if ri == len(rows) - 1:
                border(cell, bottom=8)
    return t


# ---- figures ----------------------------------------------------------------------------------------------------
def figure(fig, wide):
    """Picture paragraph (keep with next) followed by its caption paragraph."""
    img = fig.find(".//img")
    path = Path(unquote(img.get("src")).removeprefix("file:///"))
    pct = float(re.search(r"width:(\d+)%", img.get("style", "width:100%"))[1]) / 100
    p = doc.add_paragraph(style="Figure")
    p.add_run().add_picture(str(path), width=Pt((TEXT_W if wide else COL_W) * pct))
    cap = doc.add_paragraph(style="Float Caption")
    cap.paragraph_format.keep_together = True
    add_inline(cap, fig.find("figcaption"))
    trim(cap)


def float_no(el):
    cap = el.find(".//figcaption") if el.tag == "figure" else el.find('p[@class="cap"]')
    return re.match(r"\s*(Figure|Table) (\d+):", cap.text_content()).groups()


def wide_floats(els):
    """Consecutive wide figures/tables, in number order, in a one-column section between continuous section breaks
    (Word balances the two columns above the break). PLACE below moves a float so that it fits on its page."""
    first = " ".join(float_no(els[0])) in NEW_PAGE
    section_break(1, "nextPage" if first else "continuous")
    kinds = {float_no(e)[0] for e in els}  # figures of one kind in number order; mixed groups keep source order
    for el in (sorted(els, key=lambda e: int(float_no(e)[1])) if len(kinds) == 1 else els):
        start = len(doc.element.body)
        if " ".join(float_no(el)) in NEW_PAGE and not first:
            doc.element.body[start - 2].addnext(parse_xml(f'<w:p {nsdecls("w")}><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>'))
        if el.tag == "figure":
            figure(el, True)
        else:
            table(el.find(".//table"), True)
            paragraph(el.find('p[@class="cap"]'), "Float Caption")
    section_break(2)


# ---- document ---------------------------------------------------------------------------------------------------
title_p = doc.add_paragraph(TITLE, style="Paper Title")
GAP_AU = "\u2003\u2003"
doc.add_paragraph(GAP_AU.join(x.strip() for x in a.authors.split(",")), style="Paper Authors")
last = doc.add_paragraph(f"{a.affiliation}{GAP_AU}{a.course}", style="Paper Authors")
last.paragraph_format.space_after = Pt(20)
set_cols(doc.sections[0]._sectPr, 1)
section_break(2)

# Where a wide float would not fit in the space left on its page, Word moves it to the next page and leaves a gap.
# PLACE moves such a float to just before the paragraph or heading that starts with the given text (checked by
# rendering with LibreOffice); every other float keeps its REPORT.md position. Content is unchanged.
PLACE = {"Figure 11": "Missing spaces."}
# LibreOffice does not balance the columns of the section holding Eqs. 4-5 (it puts all of it in the left column);
# a column break before Eq. 4 splits that text near the middle instead. NEW_PAGE starts a float on a new page:
# Table 5 fits below that text, Figure 7 does not.
NEW_PAGE = {"Figure 7"}
COLUMN_BREAK_BEFORE = {"(4)"}
ELEMS = list(MAIN)
for label, start in PLACE.items():
    fl = next(e for e in ELEMS if "float" in (e.get("class") or "") and " ".join(float_no(e)) == label)
    ELEMS.remove(fl)
    target = next(i for i, e in enumerate(ELEMS) if ws(e.text_content()).strip().startswith(start))
    ELEMS.insert(target, fl)

pending = []
for el in ELEMS:
    cls = el.get("class") or ""
    if "float" in cls and "wide" in cls:
        pending.append(el)
        continue
    if pending:
        wide_floats(pending)
        pending = []
    if el.tag == "h2":
        no = el.find('span[@class="no"]')
        txt = ws(el.text_content()).strip() if no is None else f"{no.text}\t{ws(no.getnext().text_content()).strip()}"
        doc.add_paragraph(txt, style="Heading 1")
    elif el.tag == "h3":
        no = el.find('span[@class="no"]')
        doc.add_paragraph(f"{no.text}\t{ws(no.getnext().text_content()).strip()}", style="Heading 2")
    elif el.tag == "p":
        paragraph(el)
    elif el.tag == "div" and cls == "eq":
        equation(el)
    elif el.tag in ("ol", "ul"):
        for n, li in enumerate(el.findall("li"), 1):
            if cls == "refs":
                p = doc.add_paragraph(f"[{n}]\t", style="Reference")
            else:
                p = doc.add_paragraph(f"{n}.\t" if el.tag == "ol" else "\u2022\t", style="List Item")
            add_inline(p, li)
            trim(p)
    elif "float" in cls:
        if el.tag == "figure":
            figure(el, False)
        else:
            table(el.find(".//table"), False)
            paragraph(el.find('p[@class="cap"]'), "Float Caption")
    else:
        raise ValueError(f"unhandled element {el.tag}.{cls}")

assert not pending, "a wide float at the very end has no paragraph to anchor to"
section_break(2)  # a continuous break at the end makes Word balance the columns on the last page

# centred page numbers (all sections inherit the first footer)
fp = doc.sections[0].footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
fp._p.append(parse_xml(f'<w:fldSimple {nsdecls("w")} w:instr="PAGE"><w:r><w:rPr><w:rFonts w:ascii="{SERIF}" '
                       f'w:hAnsi="{SERIF}"/><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>'))
cp = doc.core_properties
cp.title, cp.author, cp.subject = TITLE, a.authors, a.course
cp.comments = "Generated from REPORT.md by frontend/submission/build_report_docx.py"
out = Path(a.docx) if a.docx else OUT / "ChequeVerify_Report.docx"
doc.save(out)
print("->", out, f"{out.stat().st_size / 1e6:.1f} MB")
