#!/usr/bin/env python3
"""Package clean Zenodo archives, arXiv source tarballs, and SHA256SUMS manifests.

Outputs (written into gitignored `dist/`):
  1. dist/zenodo/research-structural-engineering-v<VER>-full.tar.gz
     + dist/zenodo/SHA256SUMS-v<VER>.txt
     (Full-portfolio snapshot for a Restricted Zenodo timestamp: excludes .git,
      .lake, target, dist, __pycache__, .pytest_cache, siamart*.cls, TeX aux.)
  2. dist/zenodo/paper-<ID>-manuscript.pdf (+ paper-<ID>-supplement.pdf where applicable)
     + dist/zenodo/paper-<ID>-artifacts-v<VER>.zip
     + dist/zenodo/paper-<ID>-SHA256SUMS-v<VER>.txt
     for ALL 19 papers ID in {01..19}
     (Self-contained per-paper Zenodo preprint + artifact bundle: only that paper's
      PDFs, journal LaTeX folder if present, code/data, Lean 4 library if applicable,
      lakefile.toml, lean-toolchain, and LICENSE—zero leakage of other unpublished papers.)
  3. dist/arxiv/paper-<ID>-arxiv.tar.gz
     for ID in {01, 04, 06, 07, 08, 14, 15, 16, 17, 19}
     (Clean arXiv AutoTeX-ready source tarballs with pre-generated main.bbl,
      line numbers disabled for preprint reading, zero dependency on proprietary
      siamart220329.cls, and verified offline via 2-pass pdflatex.)

Run inside `nix develop`:
  nix develop --command python3 scripts/package_submission_kits.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
DIST_ZENODO = DIST / "zenodo"
DIST_ARXIV = DIST / "arxiv"
ZENODO_JSON = ROOT / ".zenodo.json"

PAPERS = {
    "01": {
        "tier": "tier-a",
        "slug": "01-first-yield-collapse-clock",
        "kind": "jmps_supp",
        "jdir": "jmps",
        "lean": "FirstYieldCollapseClock",
    },
    "02": {
        "tier": "tier-b",
        "slug": "02-continuum-rigid-plastic-commutation",
        "kind": "typst",
        "jdir": None,
        "lean": None,
    },
    "03": {
        "tier": "tier-a",
        "slug": "03-dynamic-drucker-prager",
        "kind": "typst",
        "jdir": None,
        "lean": None,
    },
    "04": {
        "tier": "tier-a",
        "slug": "04-legendre-anti-inversion-stabileo",
        "kind": "eesd",
        "jdir": "eesd",
        "lean": None,
    },
    "05": {
        "tier": "tier-b",
        "slug": "05-universal-seismic-energy",
        "kind": "typst",
        "jdir": None,
        "lean": None,
    },
    "06": {
        "tier": "tier-a",
        "slug": "06-rocking-overturning",
        "kind": "eesd",
        "jdir": "eesd",
        "lean": "RockingOverturning",
    },
    "07": {
        "tier": "tier-a",
        "slug": "07-friction-pendulum-arias",
        "kind": "eesd",
        "jdir": "eesd",
        "lean": "FrictionIsolator",
    },
    "08": {
        "tier": "tier-a",
        "slug": "08-continuum-fem-prager-synge",
        "kind": "cmame",
        "jdir": "cmame",
        "lean": "ContinuumFEM",
    },
    "09": {
        "tier": "tier-b",
        "slug": "09-stochastic-fragility-risk",
        "kind": "typst",
        "jdir": None,
        "lean": "StochasticFragility",
    },
    "10": {
        "tier": "tier-a",
        "slug": "10-frictional-limit-analysis",
        "kind": "typst",
        "jdir": None,
        "lean": "FrictionalDuality",
    },
    "11": {
        "tier": "tier-a",
        "slug": "11-geomechanics-limit-analysis",
        "kind": "typst",
        "jdir": None,
        "lean": "GeomechanicsLimit",
    },
    "12": {
        "tier": "tier-a",
        "slug": "12-certified-truss-opt",
        "kind": "typst",
        "jdir": None,
        "lean": "CertifiedTrussOpt",
    },
    "13": {
        "tier": "tier-b",
        "slug": "13-tensegrity-cables",
        "kind": "typst",
        "jdir": None,
        "lean": "TensegrityCables",
    },
    "14": {
        "tier": "tier-a",
        "slug": "14-rare-gap-buckling",
        "kind": "siam",
        "jdir": "siam",
        "lean": "RareGapBuckling",
    },
    "15": {
        "tier": "tier-a",
        "slug": "15-spectral-load-capacity-certification",
        "kind": "siam",
        "jdir": "siam",
        "lean": "SpectralLoadCapacity",
    },
    "16": {
        "tier": "tier-a",
        "slug": "16-price-of-no-preview-isolation",
        "kind": "siam",
        "jdir": "siam",
        "lean": "NoPreviewIsolation",
    },
    "17": {
        "tier": "tier-a",
        "slug": "17-sharp-seismic-joint-separation",
        "kind": "siam_single",
        "jdir": "siam",
        "lean": "SeismicJointSeparation",
    },
    "18": {
        "tier": "tier-b",
        "slug": "18-3d-biaxial-torsion",
        "kind": "typst",
        "jdir": None,
        "lean": "BiaxialTorsion",
    },
    "19": {
        "tier": "tier-a",
        "slug": "19-nonlinear-seismic-pounding",
        "kind": "eesd",
        "jdir": "eesd",
        "lean": "NonlinearPounding",
    },
}

EXCLUDED_DIRS = {
    ".git",
    ".lake",
    "dist",
    "target",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    "node_modules",
    ".venv",
    "venv",
    # Internal-only trees that must never reach a public archive.
    ".github",          # CI + encrypted-vault deploy workflows
    "submission_kits",  # journal cover letters & submission playbook
}

EXCLUDED_SUFFIXES = {
    ".olean",
    ".ilean",
    ".trace",
    ".aux",
    ".log",
    ".out",
    ".toc",
    ".bbl",
    ".blg",
    ".fls",
    ".fdb_latexmk",
    ".synctex.gz",
    ".spl",
    ".pyc",
    ".pyo",
}

# Confidential / internal files excluded from every public archive (repo-relative POSIX paths).
EXCLUDED_REL_PATHS = {
    "docs/fiuba-resumen-preprint-confidencial.typ",
    "docs/fiuba-resumen-preprint-confidencial.pdf",
    "docs/fiuba-hoja-de-ruta-fase2-confidencial.typ",
    "docs/fiuba-hoja-de-ruta-fase2-confidencial.pdf",
    "scripts/build_encrypted_site.py",
}

# Defense in depth: any path whose name matches these markers is never archived.
CONFIDENTIAL_NAME_RE = re.compile(
    r"confiden|cover_letter|encrypt|secret|private|token|\.env$|credential", re.IGNORECASE
)

EXCLUDED_NAMES = {
    ".DS_Store",
    ".env",
    "siamart220329.cls",
    "siamart251216.cls",
    "siamplain.bst",
    "catalog_149eq.bin",
}

SIAM_ARXIV_COMPAT_STY = r"""% Lightweight standard-article compatibility layer for arXiv preprints
% converted from SIAM siamart220329 Main + Supplement LaTeX sources.
\NeedsTeXFormat{LaTeX2e}
\ProvidesPackage{siam_arxiv_compat}[2026/12/03 arXiv compatibility layer for SIAM manuscripts]

\RequirePackage[margin=1in]{geometry}
\RequirePackage{ifpdf}
\RequirePackage{amsmath,amsthm,amssymb,amsfonts}
\RequirePackage{graphicx}
\RequirePackage{xcolor}
\RequirePackage[colorlinks=true,linkcolor=blue!60!black,citecolor=blue!60!black,urlcolor=blue!60!black]{hyperref}

\numberwithin{equation}{section}

% Standard theorem environments numbered per section (matching siamart one-counter convention)
\theoremstyle{plain}
\newtheorem{theorem}{Theorem}[section]
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{corollary}[theorem]{Corollary}
\newtheorem{proposition}[theorem]{Proposition}
\theoremstyle{definition}
\newtheorem{definition}[theorem]{Definition}

% Compatibility macros for siamart220329 & ntheorem styling directives
\providecommand{\siamprelabel}{}
\providecommand{\proofbox}{\square}
\providecommand{\headers}[2]{}
\providecommand{\email}[1]{\texttt{\href{mailto:#1}{#1}}}
\providecommand{\newsiamremark}[2]{%
  \theoremstyle{remark}%
  \newtheorem{#1}[theorem]{#2}%
}
\providecommand{\newsiamthm}[2]{%
  \theoremstyle{plain}%
  \newtheorem{#1}[theorem]{#2}%
}
\providecommand{\theoremheaderfont}[1]{}
\providecommand{\theorembodyfont}[1]{}
\providecommand{\theoremseparator}[1]{}
\providecommand{\theoremsymbol}[1]{}

% Keywords and MSCcodes environments
\newenvironment{keywords}{%
  \par\smallskip\noindent\textbf{Keywords.}\ \ignorespaces
}{\par\smallskip}
\newenvironment{MSCcodes}{%
  \par\noindent\textbf{MSC codes.}\ \ignorespaces
}{\par\medskip}

% Clean hyperref unique anchor prefix support
\providecommand{\theHtheorem}{\siamprelabel\arabic{section}.\arabic{theorem}}
"""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def should_include(rel_path: Path) -> bool:
    for part in rel_path.parts:
        if part in EXCLUDED_DIRS:
            return False
    if rel_path.as_posix() in EXCLUDED_REL_PATHS:
        return False
    if any(CONFIDENTIAL_NAME_RE.search(part) for part in rel_path.parts):
        return False
    if rel_path.name in EXCLUDED_NAMES:
        return False
    if rel_path.suffix in EXCLUDED_SUFFIXES:
        return False
    if rel_path.name.endswith(".synctex.gz"):
        return False
    return True


def collect_repo_files() -> list[Path]:
    files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS)
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            rel = fpath.relative_to(ROOT)
            if should_include(rel):
                files.append(fpath)
    return files


def build_full_portfolio_tarball(version: str) -> None:
    DIST_ZENODO.mkdir(parents=True, exist_ok=True)
    tar_path = DIST_ZENODO / f"research-structural-engineering-v{version}-full.tar.gz"
    sums_path = DIST_ZENODO / f"SHA256SUMS-v{version}.txt"
    prefix = Path(f"research-structural-engineering-v{version}")

    files = collect_repo_files()
    manifest_lines: list[str] = []
    print(f"[1/3] Building full-portfolio Zenodo tarball ({len(files)} files) -> {tar_path.name}")
    with tarfile.open(tar_path, "w:gz", format=tarfile.PAX_FORMAT) as tf:
        for fpath in files:
            rel = fpath.relative_to(ROOT)
            tf.add(fpath, arcname=str(prefix / rel), recursive=False)
            if rel.suffix in {".pdf", ".lean", ".py", ".json", ".tex", ".typ", ".bib", ".rs", ".toml", ".nix"}:
                manifest_lines.append(f"{sha256_file(fpath)}  {rel.as_posix()}")

    sums_path.write_text("\n".join(manifest_lines) + "\n", encoding="utf-8")
    print(
        f"  OK: {tar_path.name} ({tar_path.stat().st_size / (1024*1024):.2f} MiB) | "
        f"{sums_path.name} ({len(manifest_lines)} hashes)"
    )


def build_per_paper_zenodo_zips(version: str) -> None:
    print(f"[2/3] Building {len(PAPERS)} isolated per-paper Zenodo companion zips & manuscript PDFs...")
    for pid, cfg in sorted(PAPERS.items()):
        pdir = ROOT / "papers" / cfg["tier"] / cfg["slug"]
        lean_name = cfg.get("lean")
        zip_path = DIST_ZENODO / f"paper-{pid}-artifacts-v{version}.zip"
        sums_path = DIST_ZENODO / f"paper-{pid}-SHA256SUMS-v{version}.txt"

        # Copy standalone manuscript PDF (+ supplement PDF if present) for direct Zenodo PDF preview
        jdir = cfg.get("jdir")
        main_pdf = (pdir / jdir / "main.pdf") if (jdir and (pdir / jdir / "main.pdf").exists()) else (pdir / "paper.pdf")
        if main_pdf.exists():
            shutil.copy2(main_pdf, DIST_ZENODO / f"paper-{pid}-manuscript.pdf")
        supp_pdf = (pdir / jdir / "supplement.pdf") if (jdir and (pdir / jdir / "supplement.pdf").exists()) else (pdir / "supplement.pdf")
        if supp_pdf.exists():
            shutil.copy2(supp_pdf, DIST_ZENODO / f"paper-{pid}-supplement.pdf")

        selected: list[Path] = []
        # Include entire paper directory (cleaned of excluded files)
        for dirpath, dirnames, filenames in os.walk(pdir):
            dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS)
            for fname in sorted(filenames):
                fp = Path(dirpath) / fname
                if should_include(fp.relative_to(ROOT)):
                    selected.append(fp)

        # Include that paper's Lean 4 library (if present) + shared Lean build config + root license
        if lean_name:
            lean_dir = ROOT / lean_name
            lean_root_file = ROOT / f"{lean_name}.lean"
            if lean_dir.exists():
                for dirpath, dirnames, filenames in os.walk(lean_dir):
                    dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS)
                    for fname in sorted(filenames):
                        fp = Path(dirpath) / fname
                        if should_include(fp.relative_to(ROOT)):
                            selected.append(fp)
            extra_files = [lean_root_file, ROOT / "lakefile.toml", ROOT / "lean-toolchain", ROOT / "LICENSE"]
        else:
            extra_files = [ROOT / "LICENSE"]
        for extra in extra_files:
            if extra.exists():
                selected.append(extra)
        # Paper 08 also ships the certstruct Python SDK
        if pid == "08" and (ROOT / "certstruct").exists():
            for dirpath, dirnames, filenames in os.walk(ROOT / "certstruct"):
                dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS)
                for fname in sorted(filenames):
                    fp = Path(dirpath) / fname
                    if should_include(fp.relative_to(ROOT)):
                        selected.append(fp)
        # Papers 16, 17, 19 reference the shared 149-record strong-motion manifest
        if pid in {"16", "17", "19"}:
            cat_manifest = ROOT / "earthquake-benchmark" / "data" / "catalog_manifest.json"
            if cat_manifest.exists():
                selected.append(cat_manifest)

        selected = sorted(set(selected))
        manifest_lines: list[str] = []
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for fp in selected:
                rel = fp.relative_to(ROOT)
                zf.write(fp, arcname=rel.as_posix())
                manifest_lines.append(f"{sha256_file(fp)}  {rel.as_posix()}")
            zf.writestr("SHA256SUMS.txt", "\n".join(manifest_lines) + "\n")

        sums_path.write_text("\n".join(manifest_lines) + "\n", encoding="utf-8")
        print(
            f"  OK: {zip_path.name} ({zip_path.stat().st_size / (1024*1024):.2f} MiB, "
            f"{len(selected)} files)"
        )


def _extract_between(text: str, start_pat: str, end_pat: str) -> str:
    m1 = re.search(start_pat, text)
    if not m1:
        raise RuntimeError(f"Start pattern not found: {start_pat}")
    sub = text[m1.end():]
    m2 = re.search(end_pat, sub)
    if not m2:
        raise RuntimeError(f"End pattern not found: {end_pat}")
    return sub[:m2.start()]


def _run_pdflatex(cwd: Path, tex_name: str = "main.tex") -> None:
    cmd = ["pdflatex", "-interaction=nonstopmode", "-halt-on-error", tex_name]
    res = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, errors="replace")
    if res.returncode != 0:
        tail = "\n".join((res.stdout + "\n" + res.stderr).splitlines()[-40:])
        raise RuntimeError(f"pdflatex failed in {cwd}:\n{tail}")


def _run_bibtex(cwd: Path, aux_stem: str = "main") -> None:
    res = subprocess.run(["bibtex", aux_stem], cwd=cwd, capture_output=True, text=True, errors="replace")
    if res.returncode != 0:
        raise RuntimeError(f"bibtex failed in {cwd}:\n{res.stdout}\n{res.stderr}")


def _build_siam_unified_arxiv(pid: str, jdir: Path, stage: Path) -> list[str]:
    """Combine SIAM main.tex + supplement.tex into one clean standard-article arXiv source."""
    main_src = (jdir / "main.tex").read_text(encoding="utf-8")
    supp_src = (jdir / "supplement.tex").read_text(encoding="utf-8")
    shared_src = (jdir / "shared.tex").read_text(encoding="utf-8")

    # Extract any custom preamble lines between \input{shared} and \begin{document} (excluding \externaldocument)
    m_shared = re.search(r"\\input\{shared\}", main_src)
    m_beg = re.search(r"\\begin\{document\}", main_src)
    assert m_shared and m_beg
    extra_preamble = main_src[m_shared.end():m_beg.start()]
    extra_preamble = re.sub(r"\\externaldocument(?:\[[^\]]*\])*\{[^}]*\}", "", extra_preamble)

    main_body = _extract_between(
        main_src,
        r"\\begin\{document\}",
        r"\\bibliographystyle\{[^}]*\}\s*\\bibliography\{[^}]*\}",
    )
    supp_body = _extract_between(
        supp_src,
        r"\\maketitle",
        r"\\bibliographystyle\{[^}]*\}\s*\\bibliography\{[^}]*\}",
    )

    # Guard \theHtheorem redefinition cleanly if shared.tex uses \renewcommand
    shared_patched = shared_src.replace(
        r"\renewcommand{\theHtheorem}",
        r"\providecommand{\theHtheorem}{}\renewcommand{\theHtheorem}",
    )
    # In Paper 16, shared.tex uses \theoremstyle{plain}...\newtheorem{remark}{Remark}[section]
    # which works directly with amsthm + our compatibility no-ops; ensure \theoremstyle{remark}
    if pid == "16":
        shared_patched = shared_patched.replace(
            "\\theoremstyle{plain}\n\\theoremheaderfont{\\normalfont\\itshape}\n\\theorembodyfont{\\normalfont}",
            "\\theoremstyle{remark}",
        )

    (stage / "siam_arxiv_compat.sty").write_text(SIAM_ARXIV_COMPAT_STY, encoding="utf-8")
    (stage / "shared.tex").write_text(shared_patched, encoding="utf-8")
    shutil.copy2(jdir / "refs.bib", stage / "refs.bib")
    shutil.copytree(jdir / "figures", stage / "figures")

    unified_tex = (
        "% Auto-generated arXiv preprint source combining Main Article and Supplementary Materials.\n"
        "% Compiles natively under standard LaTeX article class without proprietary siamart classes.\n"
        "\\documentclass[11pt]{article}\n"
        "\\usepackage{siam_arxiv_compat}\n"
        "\\input{shared}\n"
        + extra_preamble
        + "\n\\begin{document}\n"
        + main_body
        + "\n\\clearpage\n"
        + "\\appendix\n"
        + "\\renewcommand{\\siamprelabel}{SM}\n"
        + "\\setcounter{section}{0}\n"
        + "\\setcounter{table}{0}\n"
        + "\\setcounter{figure}{0}\n"
        + "\\renewcommand{\\thesection}{SM\\arabic{section}}\n"
        + "\\renewcommand{\\thesubsection}{SM\\arabic{section}.\\arabic{subsection}}\n"
        + "\\renewcommand{\\theequation}{SM\\arabic{section}.\\arabic{equation}}\n"
        + "\\renewcommand{\\thetable}{SM\\arabic{table}}\n"
        + "\\renewcommand{\\thefigure}{SM\\arabic{figure}}\n"
        + "\\begin{center}\\Large\\bfseries Supplementary Materials\\end{center}\n"
        + "\\medskip\n"
        + supp_body
        + "\n\\bibliographystyle{plain}\n"
        + "\\bibliography{refs}\n"
        + "\\end{document}\n"
    )
    (stage / "main.tex").write_text(unified_tex, encoding="utf-8")

    # Compile to generate main.bbl and verify zero undefined references/citations
    _run_pdflatex(stage)
    _run_bibtex(stage)
    _run_pdflatex(stage)
    _run_pdflatex(stage)

    log_txt = (stage / "main.log").read_text(encoding="utf-8", errors="replace")
    if re.search(r"There were undefined references|Citation `.*' on page .* undefined|multiply-defined labels", log_txt):
        bad = [l for l in log_txt.splitlines() if re.search(r"undefined|multiply-defined", l, re.I)]
        raise RuntimeError(f"Paper {pid} arXiv build has unresolved refs/cites:\n" + "\n".join(bad[:20]))

    return ["main.tex", "shared.tex", "siam_arxiv_compat.sty", "main.bbl", "figures"]


def _build_native_arxiv(pid: str, jdir: Path, stage: Path) -> list[str]:
    """Package EESD (article) or CMAME (elsarticle) source for arXiv with prebuilt main.bbl."""
    main_src = (jdir / "main.tex").read_text(encoding="utf-8")
    # Disable review line numbering cleanly for arXiv preprint display
    arxiv_src = re.sub(
        r"^\s*\\linenumbers\b",
        lambda _m: "% \\linenumbers % disabled for arXiv preprint",
        main_src,
        flags=re.M,
    )
    (stage / "main.tex").write_text(arxiv_src, encoding="utf-8")
    shutil.copy2(jdir / "refs.bib", stage / "refs.bib")
    shutil.copytree(jdir / "figures", stage / "figures")

    _run_pdflatex(stage)
    _run_bibtex(stage)
    _run_pdflatex(stage)
    _run_pdflatex(stage)

    log_txt = (stage / "main.log").read_text(encoding="utf-8", errors="replace")
    if re.search(r"There were undefined references|Citation `.*' on page .* undefined|multiply-defined labels", log_txt):
        bad = [l for l in log_txt.splitlines() if re.search(r"undefined|multiply-defined", l, re.I)]
        raise RuntimeError(f"Paper {pid} arXiv build has unresolved refs/cites:\n" + "\n".join(bad[:20]))

    return ["main.tex", "main.bbl", "figures"]


def _build_siam_single_arxiv(pid: str, jdir: Path, stage: Path) -> list[str]:
    """Convert single-file SIAM siamart220329 main.tex into a clean standard-article arXiv source."""
    main_src = (jdir / "main.tex").read_text(encoding="utf-8")
    arxiv_src = re.sub(
        r"\\documentclass\[[^\]]*\]\{siamart220329\}",
        (
            "% Auto-generated arXiv preprint source converted from SIAM siamart220329.\n"
            "% Compiles natively under standard LaTeX article class without proprietary siamart classes.\n"
            "\\\\documentclass[11pt]{article}\n"
            "\\\\usepackage{siam_arxiv_compat}"
        ),
        main_src,
        count=1,
    )
    arxiv_src = arxiv_src.replace(r"\bibliographystyle{siamplain}", r"\bibliographystyle{plain}")

    (stage / "siam_arxiv_compat.sty").write_text(SIAM_ARXIV_COMPAT_STY, encoding="utf-8")
    (stage / "main.tex").write_text(arxiv_src, encoding="utf-8")
    shutil.copy2(jdir / "refs.bib", stage / "refs.bib")
    shutil.copytree(jdir / "figures", stage / "figures")

    _run_pdflatex(stage)
    _run_bibtex(stage)
    _run_pdflatex(stage)
    _run_pdflatex(stage)

    log_txt = (stage / "main.log").read_text(encoding="utf-8", errors="replace")
    if re.search(r"There were undefined references|Citation `.*' on page .* undefined|multiply-defined labels", log_txt):
        bad = [l for l in log_txt.splitlines() if re.search(r"undefined|multiply-defined", l, re.I)]
        raise RuntimeError(f"Paper {pid} arXiv build has unresolved refs/cites:\n" + "\n".join(bad[:20]))

    return ["main.tex", "siam_arxiv_compat.sty", "main.bbl", "figures"]


def _build_jmps_unified_arxiv(pid: str, jdir: Path, stage: Path) -> list[str]:
    """Combine Elsevier elsarticle JMPS main.tex + supplement.tex into one clean arXiv preprint."""
    main_src = (jdir / "main.tex").read_text(encoding="utf-8")
    supp_src = (jdir / "supplement.tex").read_text(encoding="utf-8")

    m_beg = re.search(r"\\begin\{document\}", main_src)
    assert m_beg
    preamble = main_src[:m_beg.start()]
    preamble = re.sub(r"^\s*\\usepackage\{xr-hyper\}\s*\n?", "", preamble, flags=re.M)
    preamble = re.sub(r"^\s*\\externaldocument(?:\[[^\]]*\])*\{[^}]*\}\s*\n?", "", preamble, flags=re.M)

    supp_helpers = (
        "\n% Helpers imported from supplement.tex for unified arXiv preprint\n"
        "\\definecolor{rowtint}{HTML}{EDF2F7}\n"
        "\\newcommand{\\stacked}[2]{\\begin{tabular}[t]{@{}l@{}}#1\\\\{}#2\\end{tabular}}\n"
        "\\newcommand{\\stackedr}[2]{\\begin{tabular}[t]{@{}r@{}}#1\\\\{}#2\\end{tabular}}\n"
        "\\makeatletter\n"
        "\\newcommand{\\FloatBarrier}{\\@ifundefined{@deferlist}{}{\\ifx\\@deferlist\\@empty\\else\\clearpage\\fi}}\n"
        "\\makeatother\n"
    )

    main_body = _extract_between(
        main_src,
        r"\\begin\{document\}",
        r"\\bibliographystyle\{[^}]*\}\s*\\bibliography\{[^}]*\}",
    )
    main_body = re.sub(
        r"^\s*\\linenumbers\b",
        lambda _m: "% \\linenumbers % disabled for arXiv preprint",
        main_body,
        flags=re.M,
    )

    supp_abs = _extract_between(supp_src, r"\\begin\{abstract\}", r"\\end\{abstract\}").strip()
    supp_body = _extract_between(
        supp_src,
        r"\\end\{frontmatter\}",
        r"\\bibliographystyle\{[^}]*\}\s*\\bibliography\{[^}]*\}",
    )
    supp_body = re.sub(
        r"^\s*\\linenumbers\b",
        lambda _m: "% \\linenumbers % disabled for arXiv preprint",
        supp_body,
        flags=re.M,
    )

    unified_tex = (
        "% Auto-generated arXiv preprint combining Main Article and Electronic Supplementary Material.\n"
        + preamble
        + supp_helpers
        + "\n\\begin{document}\n"
        + main_body
        + "\n\\clearpage\n"
        + "\\setcounter{section}{0}\n"
        + "\\setcounter{table}{0}\n"
        + "\\setcounter{equation}{0}\n"
        + "\\renewcommand{\\thesection}{S\\arabic{section}}\n"
        + "\\renewcommand{\\thesubsection}{S\\arabic{section}.\\arabic{subsection}}\n"
        + "\\renewcommand{\\thetable}{S\\arabic{table}}\n"
        + "\\renewcommand{\\theequation}{S\\arabic{equation}}\n"
        + "\\renewcommand{\\theHsection}{S\\arabic{section}}\n"
        + "\\renewcommand{\\theHsubsection}{S\\arabic{section}.\\arabic{subsection}}\n"
        + "\\renewcommand{\\theHtable}{S\\arabic{table}}\n"
        + "\\renewcommand{\\theHequation}{S\\arabic{equation}}\n"
        + "\\begin{center}\\Large\\bfseries Electronic Supplementary Material (Online Resource~1):\\\\[4pt]\n"
        + "\\large Numerical Methodology, Convergence Audits, and Parameter Certificates\\end{center}\n"
        + "\\medskip\n"
        + "\\noindent\\textit{Overview.} "
        + supp_abs
        + "\n\\medskip\n"
        + supp_body
        + "\n\\bibliographystyle{elsarticle-num}\n"
        + "\\bibliography{refs}\n"
        + "\\end{document}\n"
    )
    (stage / "main.tex").write_text(unified_tex, encoding="utf-8")
    shutil.copy2(jdir / "refs.bib", stage / "refs.bib")
    shutil.copytree(jdir / "figures", stage / "figures")

    _run_pdflatex(stage)
    _run_bibtex(stage)
    _run_pdflatex(stage)
    _run_pdflatex(stage)

    log_txt = (stage / "main.log").read_text(encoding="utf-8", errors="replace")
    if re.search(r"There were undefined references|Citation `.*' on page .* undefined|multiply-defined labels", log_txt):
        bad = [l for l in log_txt.splitlines() if re.search(r"undefined|multiply-defined", l, re.I)]
        raise RuntimeError(f"Paper {pid} arXiv build has unresolved refs/cites:\n" + "\n".join(bad[:20]))

    return ["main.tex", "main.bbl", "figures"]


def build_arxiv_tarballs() -> None:
    DIST_ARXIV.mkdir(parents=True, exist_ok=True)
    latex_papers = {pid: cfg for pid, cfg in sorted(PAPERS.items()) if cfg["kind"] != "typst"}
    print(f"[3/3] Building & offline-verifying {len(latex_papers)} arXiv source tarballs...")
    for pid, cfg in latex_papers.items():
        jdir = ROOT / "papers" / cfg["tier"] / cfg["slug"] / cfg["jdir"]
        tar_path = DIST_ARXIV / f"paper-{pid}-arxiv.tar.gz"
        with tempfile.TemporaryDirectory(prefix=f"arxiv_stage_{pid}_") as tmp:
            stage = Path(tmp) / "stage"
            stage.mkdir()
            if cfg["kind"] == "siam":
                items = _build_siam_unified_arxiv(pid, jdir, stage)
            elif cfg["kind"] == "siam_single":
                items = _build_siam_single_arxiv(pid, jdir, stage)
            elif cfg["kind"] == "jmps_supp":
                items = _build_jmps_unified_arxiv(pid, jdir, stage)
            else:
                items = _build_native_arxiv(pid, jdir, stage)

            with tarfile.open(tar_path, "w:gz", format=tarfile.PAX_FORMAT) as tf:
                for item in items:
                    tf.add(stage / item, arcname=item)

            # Offline arXiv AutoTeX verification: unpack tarball alone (no refs.bib, no siamart) and run 2x pdflatex
            verify_dir = Path(tmp) / "verify"
            verify_dir.mkdir()
            with tarfile.open(tar_path, "r:gz") as tf:
                tf.extractall(verify_dir)
            _run_pdflatex(verify_dir)
            _run_pdflatex(verify_dir)
            pinfo = subprocess.check_output(["pdfinfo", str(verify_dir / "main.pdf")], text=True)
            m = re.search(r"^Pages:\s*(\d+)", pinfo, re.M)
            pages = m.group(1) if m else "?"
            print(
                f"  OK: {tar_path.name} ({tar_path.stat().st_size / 1024:.1f} KiB) — "
                f"verified offline AutoTeX compile -> {pages} pp."
            )


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument(
        "--only-full",
        action="store_true",
        help="Rebuild only the full-portfolio tarball + SHA256SUMS (leave per-paper zips & arXiv kits untouched)",
    )
    args = ap.parse_args()
    zmeta = json.loads(ZENODO_JSON.read_text(encoding="utf-8"))
    version = zmeta.get("version", "8.0.0")
    build_full_portfolio_tarball(version)
    if args.only_full:
        return 0
    build_per_paper_zenodo_zips(version)
    build_arxiv_tarballs()
    print(f"\nAll Zenodo & arXiv release kits built cleanly in {DIST.relative_to(ROOT)}/ (version {version}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
