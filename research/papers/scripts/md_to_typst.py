#!/usr/bin/env python3
"""
Convert flagship Markdown+LaTeX manuscripts (papers/00*/paper.md) into
publication-grade Typst manuscripts (papers/00*/main.typ) using Pandoc 3.x
and the shared papers/_template/article.typ journal template.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

PAPER_META = {
    "01-first-yield-collapse-clock": {
        "short_title": "First Yield and Small-Noise Collapse",
        "supplement_short_title": "Online Resource 1: First Yield and Small-Noise Collapse",
        "venue": None,
        "use_bibtex": True,
        "bib_style": "springer-mathphys",
    },
    "02-continuum-rigid-plastic-commutation": {
        "short_title": "Commutation Regimes and Radiation Gap in the Rigid-Plastic Limit",
        "venue": None,
        "use_bibtex": True,
    },
    "03-dynamic-drucker-prager": {
        "short_title": "Singular Stiffness Limits and Collapse-Mode Inversion in Frames",
        "venue": None,
        "use_bibtex": False,
    },
    "04-legendre-anti-inversion-stabileo": {
        "short_title": "Legendre Shear Envelopes for Steel Moment Frames",
        "venue": None,
        "use_bibtex": True,
    },
    "05-universal-seismic-energy": {
        "short_title": "Worst-Case Seismic Energy of Nonlinear Structures",
        "venue": None,
        "use_bibtex": False,
    },
}


def run_pandoc(md_text: str) -> str:
    cmd = [
        "pandoc",
        "-f",
        "markdown+tex_math_dollars+pipe_tables+smart-auto_identifiers",
        "-t",
        "typst",
        "--wrap=none",
    ]
    res = subprocess.run(
        cmd,
        input=md_text.encode("utf-8"),
        capture_output=True,
        check=True,
    )
    out = res.stdout.decode("utf-8")
    # Collapse sentinel-marked math thousands separators (`1 upright("THOUCOMMA") 500`)
    # into tight Typst math literals (`"1,500"`). Because THOUCOMMA is only emitted by
    # normalize_latex_norms inside validated math spans, non-math prose/comments/code are immune.
    out = re.sub(
        r'(?<![\d.])(\d{1,3}(?:\s+upright\("THOUCOMMA"\)\s+\d{3})+(?:\.\d+)?)(?!\d)',
        lambda n: '"' + re.sub(r'\s+upright\("THOUCOMMA"\)\s+', ",", n.group(1)) + '"',
        out,
    )
    return out


def normalize_latex_norms(math_body: str) -> str:
    """
    Convert LaTeX norm bars (\\| ... \\|, \\bigl\\| ... \\bigr\\|, \\left\\| ... \\right\\|)
    into semantic \\lVert ... \\rVert so Pandoc emits crisp Typst lr(bar.v.double ... bar.v.double)
    with tight delimiter kerning and properly placed trailing subscripts.
    """
    # Tight thousands-separator commas inside math mode ({,} -> \text{THOUCOMMA} -> "1,500")
    s = re.sub(
        r"(?<![\d.])(\d{1,3}(?:\{,\}\d{3})+(?:\.\d+)?)(?!\d)",
        lambda m: m.group(1).replace("{,}", r"\text{THOUCOMMA}"),
        math_body,
    )
    # Sized left/right norm delimiters first
    s = re.sub(r"\\(?:left|[bB]igg?l)\\\|", r"\\lVert ", s)
    s = re.sub(r"\\(?:right|[bB]igg?r)\\\|", r"\\rVert ", s)
    # Pair remaining bare \| ... \| sequentially within the math expression
    tokens = s.split(r"\|")
    if len(tokens) > 1 and (len(tokens) - 1) % 2 == 0:
        rebuilt: list[str] = [tokens[0]]
        for idx, piece in enumerate(tokens[1:]):
            delim = r"\lVert " if idx % 2 == 0 else r"\rVert "
            rebuilt.append(delim)
            rebuilt.append(piece)
        s = "".join(rebuilt)
    return s


def normalize_norms_in_markdown(text: str) -> str:
    """Apply norm normalization inside both $$...$$ and $...$ math spans."""
    def repl_disp(m: re.Match[str]) -> str:
        return "$$" + normalize_latex_norms(m.group(1)) + "$$"

    def repl_inline(m: re.Match[str]) -> str:
        return "$" + normalize_latex_norms(m.group(1)) + "$"

    text = re.sub(r"\$\$(.*?)\$\$", repl_disp, text, flags=re.S)
    text = re.sub(r"(?<!\$)\$(?!\$)([^$\n]+?)(?<!\\)\$(?!\$)", repl_inline, text)
    return text


def preprocess_display_math(text: str) -> tuple[str, dict[str, str]]:
    """
    Extract \\tag{...} from every $$...$$ display math block and replace with
    unique sentinel tags so Pandoc converts the pure math cleanly and we can
    restore exact right-aligned Typst equation numbering #num-eq("TAG")[...].
    Preserves leading indentation when $$...$$ sits inside a list item.
    """
    tag_map: dict[str, str] = {}
    counter = 0

    def repl(match: re.Match[str]) -> str:
        nonlocal counter
        indent = match.group(1) or ""
        inner = match.group(2)
        m_tag = re.search(r"\\tag\{([^}]+)\}", inner)
        if not m_tag:
            body_lines = "\n".join(indent + l.lstrip() for l in inner.strip().splitlines())
            return f"\n\n{indent}$$\n{body_lines}\n{indent}$$\n\n"
        tag = m_tag.group(1).strip()
        cleaned = re.sub(r"\s*\\tag\{[^}]+\}\s*", "", inner).strip()
        body_lines = "\n".join(indent + l.lstrip() for l in cleaned.splitlines())
        counter += 1
        key = f"TYPSTEQTAGKEY{counter:04d}END"
        tag_map[key] = tag
        return f"\n\n{indent}{key}START\n\n{indent}$$\n{body_lines}\n{indent}$$\n\n{indent}{key}STOP\n\n"

    out = re.sub(r"(?:^([ \t]*))?\$\$(.*?)\$\$", repl, text, flags=re.S | re.M)
    return out, tag_map


def clean_caption_md(raw_cap: str) -> str:
    """Strip outer italic/bold Figure N prefix so Typst's Figure N: doesn't duplicate it."""
    cap = raw_cap.strip()
    m = re.match(r"^\*(Figure\s+\d+[.:]\s*)(.*)\*$", cap, flags=re.S)
    if m:
        return m.group(2).strip()
    m = re.match(r"^\*Figure\s+\d+[.:]\*\s*(.*)$", cap, flags=re.S)
    if m:
        return m.group(1).strip()
    m = re.match(r"^\*\*Figure\s+\d+[.:]\*\*\s*\*(.*)\*$", cap, flags=re.S)
    if m:
        return m.group(1).strip()
    m = re.match(r"^\*\*Figure\s+\d+[.:]\*\*\s*(.*)$", cap, flags=re.S)
    if m:
        return m.group(1).strip()
    m = re.match(r"^Figure\s+\d+[.:]\s*(.*)$", cap, flags=re.S)
    if m:
        return m.group(1).strip()
    return cap


def preprocess_figures(text: str) -> tuple[str, list[tuple[str, str]]]:
    """
    Replace ![alt](path) + optional following caption paragraph with sentinels
    TYPSTFIGPLACEHOLDER0001 so figures become native Typst #figure(...) blocks.
    """
    lines = text.splitlines()
    out_lines: list[str] = []
    figures: list[tuple[str, str]] = []
    i = 0
    while i < len(lines):
        m_img = re.match(r"^!\[(.*)\]\(([^)]+)\)\s*$", lines[i])
        if not m_img:
            out_lines.append(lines[i])
            i += 1
            continue

        alt = m_img.group(1).strip()
        img_path = m_img.group(2).strip()
        cap_md = ""

        j = i + 1
        if j < len(lines) and lines[j].strip() == "":
            j += 1
        if j < len(lines) and re.match(r"^(\*{1,2})Figure\s+\d+[.:]", lines[j].strip()):
            cap_md = clean_caption_md(lines[j].strip())
            i = j + 1
        else:
            cap_md = clean_caption_md(alt)
            i += 1

        idx = len(figures)
        figures.append((img_path, cap_md))
        out_lines.append("")
        out_lines.append(f"TYPSTFIGPLACEHOLDER{idx:04d}END")
        out_lines.append("")

    return "\n".join(out_lines), figures


def is_pipe_table_start(lines: list[str], idx: int) -> bool:
    if idx + 1 >= len(lines):
        return False
    l0 = lines[idx].strip()
    l1 = lines[idx + 1].strip()
    return (
        l0.startswith("|")
        and l0.endswith("|")
        and l1.startswith("|")
        and bool(re.match(r"^\|[\s:|-]+\|$", l1))
    )


def preprocess_captioned_tables(text: str) -> tuple[str, list[tuple[str, str, bool]]]:
    """
    Pair top-level table caption paragraphs (`**Table N. ...**` or `<!-- table-caption -->`
    / `<!-- table-caption keep -->` followed by a bold line) with the immediately following
    Markdown pipe table so Typst binds caption + repeating table header structurally via
    #captioned-table(breakable: ...)[...][...].
    """
    lines = text.splitlines()
    out_lines: list[str] = []
    tables: list[tuple[str, str, bool]] = []
    i = 0
    while i < len(lines):
        s = lines[i].strip()
        is_explicit_cap = False
        force_keep = False
        cap_idx = i
        if s in ("<!-- table-caption -->", "<!-- table-caption keep -->") and i + 1 < len(lines):
            is_explicit_cap = True
            force_keep = s == "<!-- table-caption keep -->"
            cap_idx = i + 1
            s = lines[cap_idx].strip()

        is_table_cap = is_explicit_cap or (
            s.startswith("**Table ")
            and (s.endswith("**") or s.endswith(".**") or ".**" in s[:40])
        )
        if is_table_cap:
            j = cap_idx + 1
            while j < len(lines) and lines[j].strip() == "":
                j += 1
            if is_pipe_table_start(lines, j):
                k = j
                while k < len(lines) and lines[k].strip().startswith("|"):
                    k += 1
                cap_md = lines[cap_idx].strip()
                tbl_md = "\n".join(lines[j:k])
                n_data_rows = max(0, (k - j) - 2)
                keep_together = force_keep or n_data_rows <= 9
                idx = len(tables)
                tables.append((cap_md, tbl_md, keep_together))
                out_lines.append("")
                out_lines.append(f"TYPSTTBLPLACEHOLDER{idx:04d}END")
                out_lines.append("")
                i = k
                continue

        out_lines.append(lines[i])
        i += 1

    return "\n".join(out_lines), tables


def preprocess_semantic_blocks(text: str) -> tuple[str, list[tuple[str, str]]]:
    """
    Extract explicit HTML-comment semantic blocks:
      <!-- begin:statement --> ... <!-- end:statement -->
      <!-- begin:remark --> ... <!-- end:remark -->
      <!-- begin:proof --> ... <!-- end:proof -->
    HTML comments are invisible on GitHub Markdown while giving Typst exact boundaries
    for ARMA-style theorem boxes, lighter remark framing, and flush-right QED squares.
    """
    blocks: list[tuple[str, str]] = []

    pattern = re.compile(
        r"<!--\s*begin:(statement|remark|proof)\s*-->\s*\n(.*?)\n\s*<!--\s*end:\1\s*-->",
        flags=re.S,
    )

    def repl(m: re.Match[str]) -> str:
        kind = m.group(1)
        inner = m.group(2).strip()
        idx = len(blocks)
        blocks.append((kind, inner))
        return f"\n\nTYPSTBLKPLACEHOLDER{idx:04d}END\n\n"

    out = pattern.sub(repl, text)
    return out, blocks


def strip_horizontal_rules(text: str) -> str:
    text = re.sub(r"(?m)^\s*---\s*$", "", text)
    text = text.replace(r"`\varepsilon_{\mathrm{fd}} = 10^{-6}`", r"$\varepsilon_{\mathrm{fd}} = 10^{-6}$")
    text = text.replace(
        r"`max(|d_1|/d_{1,\mathrm{coll}}, |d_2|/d_{2,\mathrm{coll}}) >= 1`",
        r"$\max(|d_1|/d_{1,\mathrm{coll}}, |d_2|/d_{2,\mathrm{coll}}) \ge 1$",
    )
    lines = text.splitlines()
    norm_lines: list[str] = []
    in_range_item = False
    for line in lines:
        if re.match(r"^2–3\.\s+", line):
            in_range_item = True
            norm_lines.append("**2–3.** " + re.sub(r"^2–3\.\s+", "", line))
            continue
        if in_range_item:
            if line.strip() == "":
                norm_lines.append(line)
                continue
            if line.startswith("   "):
                norm_lines.append(line[3:])
                continue
            in_range_item = False
        norm_lines.append(line)

    out: list[str] = []
    for idx, line in enumerate(norm_lines):
        if (
            idx > 0
            and re.match(r"^(?:- |\* |\d+\.\s)", line)
            and out
            and out[-1].strip() != ""
            and not re.match(r"^(?:- |\* |\d+\.\s|\s+|<!--)", out[-1])
        ):
            out.append("")
        out.append(line)
    return "\n".join(out)


def split_document(md_text: str, use_bibtex: bool) -> dict[str, str]:
    lines = md_text.splitlines()
    title = ""
    venue_in_doc = ""
    abstract_lines: list[str] = []
    keywords = ""
    msc = ""
    body_start = 0

    i = 0
    while i < len(lines):
        if lines[i].startswith("# "):
            title = lines[i][2:].strip()
            i += 1
            break
        i += 1

    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("## Abstract"):
            i += 1
            break
        if (
            s.startswith("*")
            and s.endswith("*")
            and not s.startswith("**")
            and not s.startswith("*¹")
            and not s.startswith("*²")
            and not s.startswith("*^")
            and "Facultad de Ingeniería" not in s
            and "Stabileo" not in s
        ):
            venue_in_doc = s.strip("*").strip()
        i += 1

    # Scan abstract body until Keywords / MSC / --- / ## 1.
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("**Keywords:**") or s.startswith("**MSC 2020:**"):
            break
        if s.startswith("## 1.") or s == "---":
            break
        abstract_lines.append(lines[i])
        i += 1

    # Scan front-matter tail (Keywords and optional MSC 2020, in either order, allowing blank lines)
    while i < len(lines):
        s = lines[i].strip()
        if s == "":
            i += 1
            continue
        if s.startswith("**Keywords:**"):
            keywords = s[len("**Keywords:**"):].strip()
            i += 1
            continue
        if s.startswith("**MSC 2020:**"):
            msc = s[len("**MSC 2020:**"):].strip()
            i += 1
            continue
        break

    while i < len(lines) and (lines[i].strip() == "" or lines[i].strip() == "---"):
        i += 1
    body_start = i
    body_lines = lines[body_start:]

    if use_bibtex:
        for k in range(len(body_lines) - 1, -1, -1):
            if re.match(r"^##\s+References\b", body_lines[k]):
                body_lines = body_lines[:k]
                break

    return {
        "title": title,
        "venue_in_doc": venue_in_doc,
        "abstract": "\n".join(abstract_lines).strip(),
        "keywords": keywords,
        "msc": msc,
        "body": "\n".join(body_lines).strip(),
    }


def convert_semantic_block(kind: str, inner_md: str) -> str:
    inner_md = normalize_norms_in_markdown(strip_horizontal_rules(inner_md))
    if kind in ("statement", "remark"):
        # Extract leading **Label (...).** from the beginning of the block
        m = re.match(r"^\*\*([^*\n]+?\.)\*\*\s*(.*)$", inner_md, flags=re.S)
        if not m:
            raise RuntimeError(f"Expected bold lead-in at start of {kind} block: {inner_md[:80]!r}")
        lead_md = m.group(1).strip()
        rest_md = m.group(2).strip()
        lead_typ = run_pandoc(lead_md).strip()
        lead_typ = postprocess_typst_safe(lead_typ, {}, [], [], [])

        rest_md, blk_figs = preprocess_figures(rest_md)
        rest_md, blk_tbls = preprocess_captioned_tables(rest_md)
        rest_md, blk_tags = preprocess_display_math(rest_md)
        rest_typ = run_pandoc(rest_md).strip()
        rest_typ = postprocess_typst_safe(rest_typ, blk_tags, blk_figs, blk_tbls, [])
        fn = "statement-block" if kind == "statement" else "remark-block"
        return f"#{fn}[{lead_typ}][\n{rest_typ}\n]"

    # kind == "proof"
    m = re.match(r"^\*([^*]+?\.)\*\s*(.*)$", inner_md, flags=re.S)
    if m:
        label_md = m.group(1).strip()
        rest_md = m.group(2).strip()
    else:
        label_md = "Proof."
        rest_md = inner_md

    # Strip terminal QED square from prose or terminal display equation
    rest_md = re.sub(r"\s*\$\\square\$\s*$", "", rest_md)
    rest_md = re.sub(r"(\s*(?:\\quad\s*)?\\square)\s*(\$\$)\s*$", r"\2", rest_md)

    rest_md, blk_figs = preprocess_figures(rest_md)
    rest_md, blk_tbls = preprocess_captioned_tables(rest_md)
    rest_md, blk_tags = preprocess_display_math(rest_md)
    rest_typ = run_pandoc(rest_md).strip()
    rest_typ = postprocess_typst_safe(rest_typ, blk_tags, blk_figs, blk_tbls, [])

    last_line = next((l.rstrip() for l in reversed(rest_typ.splitlines()) if l.strip()), "")
    ends_with_block = (
        last_line.endswith("$")
        and rest_typ.rstrip().endswith("\n$")
        or last_line == "]"
        or bool(re.match(r"^\s*[+-]\s", last_line))
    )
    label_typ = run_pandoc(label_md).strip()
    label_typ = postprocess_typst_safe(label_typ, {}, [], [], [])
    ewb = "true" if ends_with_block else "false"
    return f"#proof-block(label-text: [{label_typ}], ends-with-block: {ewb})[\n{rest_typ}\n]"


def convert_markdown_doc(
    md_path: Path,
    out_path: Path,
    *,
    short_title: str,
    default_venue: str | None,
    use_bibtex: bool,
    bib_style: str = "ieee",
    abstract_label: str = "Abstract.",
) -> Path:
    md_text = md_path.read_text(encoding="utf-8")
    parts = split_document(md_text, use_bibtex=use_bibtex)

    title_typ = run_pandoc(normalize_norms_in_markdown(parts["title"])).strip()
    venue_raw = parts["venue_in_doc"] or default_venue
    venue_typ = run_pandoc(normalize_norms_in_markdown(venue_raw)).strip() if venue_raw else ""

    abs_md, abs_tags = preprocess_display_math(normalize_norms_in_markdown(parts["abstract"]))
    abs_typ = run_pandoc(abs_md).strip()
    abs_typ = postprocess_typst_safe(abs_typ, abs_tags, [], [], [])

    kw_typ = run_pandoc(parts["keywords"]).strip() if parts["keywords"] else ""
    msc_typ = run_pandoc(parts["msc"]).strip() if parts["msc"] else ""

    body_md = strip_horizontal_rules(parts["body"])
    body_md, blocks = preprocess_semantic_blocks(body_md)
    body_md = normalize_norms_in_markdown(body_md)
    body_md, figures = preprocess_figures(body_md)
    body_md, tables = preprocess_captioned_tables(body_md)
    body_md, tag_map = preprocess_display_math(body_md)

    body_typ = run_pandoc(body_md).strip()
    body_typ = postprocess_typst_safe(body_typ, tag_map, figures, tables, blocks)

    venue_line = f"  venue: [{venue_typ}],\n" if venue_typ else ""
    abs_label_line = f'  abstract-label: "{abstract_label}",\n' if abstract_label != "Abstract." else ""
    kw_line = f"  keywords: [{kw_typ}],\n" if kw_typ else ""
    msc_line = f"  msc: [{msc_typ}],\n" if msc_typ else ""
    rel_template = os.path.relpath(ROOT / "papers" / "_template" / "article.typ", out_path.parent)
    header = f'''#import "{rel_template}": *

#show: article.with(
  title: [{title_typ}],
  short-title: "{short_title}",
{venue_line}{abs_label_line}  abstract: [
{abs_typ}
  ],
{kw_line}{msc_line})

'''

    if use_bibtex:
        footer = f'\n\n#bibliography("refs.bib", title: "References", style: "{bib_style}")\n'
    else:
        footer = "\n"

    out_path.write_text(header + body_typ + footer, encoding="utf-8")
    print(
        f"Wrote {out_path} ({len(tag_map)} top eqs, {len(figures)} figs, "
        f"{len(tables)} captioned tables, {len(blocks)} semantic blocks)"
    )
    return out_path


def find_paper_dir(slug: str) -> Path:
    matches = sorted((ROOT / "papers").glob(f"tier-*/{slug}"))
    if matches:
        return matches[0]
    direct = ROOT / "papers" / slug
    if direct.exists():
        return direct
    raise FileNotFoundError(f"Could not find paper directory for slug: {slug}")


def convert_paper(slug: str) -> Path:
    meta = PAPER_META[slug]
    paper_dir = find_paper_dir(slug)
    bib_style = meta.get("bib_style", "ieee")
    out_path = convert_markdown_doc(
        paper_dir / "paper.md",
        paper_dir / "main.typ",
        short_title=meta["short_title"],
        default_venue=meta["venue"],
        use_bibtex=meta["use_bibtex"],
        bib_style=bib_style,
    )
    supp_md = paper_dir / "supplement.md"
    if supp_md.exists():
        convert_markdown_doc(
            supp_md,
            paper_dir / "supplement.typ",
            short_title=meta.get("supplement_short_title", f"Online Resource 1: {meta['short_title']}"),
            default_venue="Online Resource 1",
            use_bibtex=meta["use_bibtex"],
            bib_style=bib_style,
            abstract_label="Overview.",
        )
    return out_path


def cleanup_inline_typst(typ: str) -> str:
    typ = re.sub(r"(@[A-Za-z0-9_:-]+)(?=@[A-Za-z0-9_:-]+)", r"\1 ", typ)
    typ = re.sub(r"@([A-Za-z0-9_]+)(--)", r"#cite(<\1>)\2", typ)
    typ = re.sub(
        r"upright\(([A-Za-z](?: [A-Za-z])+)\)",
        lambda m: f'upright("{m.group(1).replace(" ", "")}")',
        typ,
    )
    return typ


def postprocess_typst_safe(
    typ: str,
    tag_map: dict[str, str],
    figures: list[tuple[str, str]],
    tables: list[tuple[str, str, bool]],
    blocks: list[tuple[str, str]],
) -> str:
    # 1. Restore equation tags
    for key, tag in tag_map.items():
        pattern = rf"{re.escape(key)}START\s*(.*?)\s*{re.escape(key)}STOP"

        def eq_repl(m: re.Match[str], t: str = tag) -> str:
            math_body = m.group(1).strip()
            return f'#num-eq("{t}")[\n{math_body}\n]'

        new_typ, n = re.subn(pattern, eq_repl, typ, flags=re.S)
        if n != 1:
            raise RuntimeError(f"Expected 1 match for {key} (tag {tag}), got {n}")
        typ = new_typ

    # 2. Restore native #figure(...) blocks
    for idx, (img_path, cap_md) in enumerate(figures):
        cap_typ = cleanup_inline_typst(run_pandoc(normalize_norms_in_markdown(cap_md)).strip())
        fig_call = f'#figure(\n  image("{img_path}", width: 100%),\n  caption: [{cap_typ}],\n)'
        sentinel = f"TYPSTFIGPLACEHOLDER{idx:04d}END"
        if sentinel not in typ:
            raise RuntimeError(f"Missing figure sentinel {sentinel}")
        typ = typ.replace(sentinel, fig_call)

    # 2a. Restore structurally bound captioned tables
    for idx, (cap_md, tbl_md, keep_together) in enumerate(tables):
        cap_typ = cleanup_inline_typst(run_pandoc(normalize_norms_in_markdown(cap_md)).strip())
        tbl_typ = run_pandoc(normalize_norms_in_markdown(tbl_md)).strip()
        tbl_typ = postprocess_typst_safe(tbl_typ, {}, [], [], [])
        # Strip Pandoc's outer #figure(align(center)[#table(...)] , kind: table) wrapper
        # so #captioned-table owns the native table directly.
        m_fig = re.match(
            r"^#figure\(\s*align\([^,]+,\s*(?:#)?(table\(.*\))\s*\)\s*,\s*kind:\s*table\s*,?\s*\)$",
            tbl_typ,
            flags=re.S,
        )
        m_fig2 = re.match(
            r"^#figure\(\s*align\([^)]+\)\[#(table\(.*\))\]\s*,\s*kind:\s*table\s*,?\s*\)$",
            tbl_typ,
            flags=re.S,
        )
        if m_fig:
            tbl_inner = "#" + m_fig.group(1)
        elif m_fig2:
            tbl_inner = "#" + m_fig2.group(1)
        else:
            tbl_inner = tbl_typ
        tbl_inner = re.sub(r"table\.header\(", "table.header(repeat: true, ", tbl_inner, count=1)
        # Convert bold-first-cell rows whose remaining cells are all empty into full-width
        # spanning regime subheaders (keeps narrow first columns like epsilon or c compact).
        m_cols = re.search(r"columns:\s*(\d+),", tbl_inner)
        if m_cols:
            n_cols = int(m_cols.group(1))
            if n_cols >= 2:
                empty_tail = r"(?:,\s*\[\]){" + str(n_cols - 1) + r"}"
                tbl_inner = re.sub(
                    rf"(?m)^([ \t]*)\[(#strong\[.*?\])\]{empty_tail},\s*$",
                    rf'\1table.cell(colspan: {n_cols}, fill: rgb("#EDF2F7"), align: left)[\2],',
                    tbl_inner,
                )
        # Replace Pandoc's `auto` column alignments with explicit `left` so centering the
        # outer table never causes unspecified prose columns to inherit center alignment.
        tbl_inner = re.sub(
            r"align:\s*\(([^)]+)\)",
            lambda m: "align: (" + re.sub(r"\bauto\b", "left", m.group(1)) + ")",
            tbl_inner,
        )
        # Keep short scientific notation (e.g. $1.33 times 10^(- 13)$) unbroken inside table cells.
        tbl_inner = re.sub(
            r"\$([+-]?\s*\d+(?:\.\d+)?\s*times\s*10\^\([^)$\n]+\))\$",
            r"#box[$\1$]",
            tbl_inner,
        )
        # Keep bracketed numeric confidence intervals and compact [95% CI] / UB X% tags unbroken.
        tbl_inner = re.sub(
            r"\\\[(\s*[+-]?[0-9,.]+\s*,\s*[+-]?[0-9,.]+\s*)\\\]",
            r"#box[\[\1\]]",
            tbl_inner,
        )
        tbl_inner = re.sub(r"\\\[95% CI\\\]", r"#box[\[95% CI\]]", tbl_inner)
        tbl_inner = re.sub(r"\bUB\s+([0-9.]+%)", r"#box[UB \1]", tbl_inner)
        brk_arg = "(breakable: false)" if keep_together else ""
        tbl_call = f"#captioned-table{brk_arg}[\n  {cap_typ}\n][\n{tbl_inner}\n]"
        sentinel = f"TYPSTTBLPLACEHOLDER{idx:04d}END"
        if sentinel not in typ:
            raise RuntimeError(f"Missing table sentinel {sentinel}")
        typ = typ.replace(sentinel, tbl_call)

    # 2b. Fix Pandoc's spaced `upright(y i e l d)` -> properly kerned `upright("yield")`
    typ = re.sub(
        r"upright\(([A-Za-z](?: [A-Za-z])+)\)",
        lambda m: f'upright("{m.group(1).replace(" ", "")}")',
        typ,
    )

    # 3. Remove Pandoc #horizontalrule leftovers
    typ = re.sub(r"(?m)^#horizontalrule\s*$", "", typ)

    # 4. Shift Markdown ## -> = and ### -> ==
    def shift_heading(m: re.Match[str]) -> str:
        eqs = m.group(1)
        rest = m.group(2)
        new_eqs = eqs[1:] if len(eqs) > 1 else eqs
        return f"{new_eqs} {rest}"

    typ = re.sub(r"(?m)^(={2,5})\s+(.*)$", shift_heading, typ)

    # 5. Clean up Pandoc's `table.hline()` and replace fixed-percentage `columns: (10.71%, ...)`
    typ = re.sub(r"(?m)^\s*table\.hline\(\),\s*$", "", typ)

    def auto_table_cols(m: re.Match[str]) -> str:
        n_cols = len(re.findall(r"[\d.]+%", m.group(1)))
        return f"columns: {n_cols},"

    typ = re.sub(r"columns:\s*\(([\d.%\s,]+)\),", auto_table_cols, typ)

    # 5b. Fallback for any remaining Pandoc `parallel` tokens inside math `$ ... $`
    def fix_parallel_in_math(m: re.Match[str]) -> str:
        inner = m.group(1)
        inner = re.sub(r"\[parallel\]", "[$bar.v.double$]", inner)
        inner = re.sub(r"(?<![A-Za-z0-9_])parallel(?![A-Za-z0-9])", "bar.v.double", inner)
        return "$" + inner + "$"

    typ = re.sub(r"(?<!\\)\$([^$]+?)(?<!\\)\$", fix_parallel_in_math, typ, flags=re.S)

    # 6. Legacy styling for Theorem / Proposition / Lemma / Corollary / ... lead-ins in sibling papers
    def style_thm_lead(m: re.Match[str]) -> str:
        lead = m.group(1)
        return f'#text(fill: navy, weight: "bold")[{lead}]'

    typ = re.sub(
        r"(?m)^\*((?:Theorem|Proposition|Lemma|Corollary|Definition|Conjecture|Remark|Assumption|Hypothesis)\s+[^*\n]+\.)\*",
        style_thm_lead,
        typ,
    )

    # 7. Separate adjacent Typst citations and protect `@Key--`
    typ = re.sub(r"(@[A-Za-z0-9_:-]+)(?=@[A-Za-z0-9_:-]+)", r"\1 ", typ)
    typ = re.sub(r"@([A-Za-z0-9_]+)(--)", r"#cite(<\1>)\2", typ)

    # 8. Restore explicit semantic blocks last (already postprocessed recursively)
    for idx, (kind, inner_md) in enumerate(blocks):
        blk_typ = convert_semantic_block(kind, inner_md)
        sentinel = f"TYPSTBLKPLACEHOLDER{idx:04d}END"
        if sentinel not in typ:
            raise RuntimeError(f"Missing semantic block sentinel {sentinel}")
        typ = typ.replace(sentinel, blk_typ)

    return typ


if __name__ == "__main__":
    slugs = sys.argv[1:] if len(sys.argv) > 1 else list(PAPER_META.keys())
    for s in slugs:
        convert_paper(s)
