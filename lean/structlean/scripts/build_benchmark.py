#!/usr/bin/env python3
"""StructLean Automated Zero-Hardcode Lean 4 Theorem Indexer.

Dynamically discovers every `check-axioms.sh` script across `papers/*/scripts/`
and `safe-zones/scripts/`, audits the entire Lean 4 codebase for zero `sorry`,
`admit`, custom `axiom`, `@[extern]`, or `@[implemented_by]`, extracts exact
declarations, docstrings, statement stubs, proof metrics, and difficulty tiers,
and emits:

  - `structlean/benchmark.json`
  - `structlean/THEOREM_CATALOG.md`

Adding new Lean 4 libraries (e.g., Papers XII-XV) requires zero edits to this
script: simply re-run `python3 structlean/scripts/build_benchmark.py`.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, OrderedDict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

ALLOWED_AXIOMS = ["Classical.choice", "Quot.sound", "propext"]

# Extensible keyword/slug mapping for the 16 canonical StructLean disciplines.
# Unknown future papers automatically derive a clean snake_case discipline tag
# from their directory slug so zero manual edits are ever required.
DISCIPLINE_RULES: list[tuple[tuple[str, ...], str]] = [
    (("frictional-limit", "frictionalduality", "masonry"), "masonry_limit_analysis"),
    (("rocking-overturning", "rockingoverturning", "rocking"), "rocking_dynamics"),
    (("friction-pendulum", "frictionisolator", "base-isolation"), "base_isolation"),
    (("hysteretic-seismic", "hystereticseismic", "hysteretic"), "hysteretic_seismic"),
    (("mdof", "soft-story", "spine"), "mdof_buildings"),
    (("cyclic-degradation", "cycliccollapse", "park-ang"), "cyclic_degradation"),
    (("progressive-collapse", "progressivecollapse", "column-loss"), "progressive_collapse"),
    (("geomechanics", "geomechanicslimit"), "geomechanics"),
    (("buckling", "snapthrough", "bucklingsnapthrough", "koiter"), "buckling_stability"),
    (("truss", "certifiedtrussopt"), "truss_optimization"),
    (("aeroelastic", "wind", "flutter", "aeroelasticwind"), "aeroelastic_wind"),
    (("safe-zones", "safezones"), "safe_zones"),
    (("crowd", "pedestrian", "lockin", "crowdlockin"), "crowd_lockin"),
    (("fatigue", "fracture", "paris", "fatiguefracture"), "fatigue_fracture"),
    (("fire", "thermal", "structuralfire"), "structural_fire"),
    (("tensegrity", "cable", "tensegritycables"), "tensegrity_cables"),
    (("biaxial", "torsion", "biaxialtorsion"), "biaxial_torsion"),
    (("continuum-fem", "prager-synge", "continuumfem"), "continuum_fem"),
    (("stochastic-fragility", "stochasticfragility", "fragility"), "stochastic_fragility"),
    (("grand-unification", "unifiedmechanics"), "grand_unification"),
]

DISCIPLINE_LABELS: dict[str, str] = {
    "grand_unification": "Grand Unification & Cross-Domain Mechanics Duality",
    "masonry_limit_analysis": "Masonry & Frictional Limit Analysis",
    "rocking_dynamics": "Rocking Block Dynamics & Overturning",
    "base_isolation": "Base Isolation & Friction Pendulum Systems",
    "hysteretic_seismic": "Hysteretic Seismic Oscillators",
    "mdof_buildings": "Multi-Story (MDOF) Buildings & Rocking Spines",
    "cyclic_degradation": "Cyclic Degradation & Park-Ang Collapse",
    "progressive_collapse": "Progressive Collapse under Column Loss",
    "geomechanics": "Non-Associative Geomechanics & Limit Analysis",
    "buckling_stability": "Buckling & Dynamic Snap-Through Stability",
    "truss_optimization": "Certified Structural Truss Optimization",
    "aeroelastic_wind": "Aeroelastic Flutter & Wind Engineering",
    "safe_zones": "Finite-Duration & 2D (PGA, Arias) Safe Zones",
    "crowd_lockin": "Pedestrian Crowd Synchronization & Lock-In",
    "fatigue_fracture": "Fatigue & Fracture Mechanics",
    "structural_fire": "Structural Fire & Cooling-Phase Collapse",
    "tensegrity_cables": "Tensegrity & Cable-Net Mechanics",
    "biaxial_torsion": "3D Biaxial & Torsional Building Duality",
    "continuum_fem": "Zero-Trust Continuum FEM Certification (Prager-Synge)",
    "stochastic_fragility": "Stochastic Collapse Fragility & Risk Bounds",
}

DIFFICULTY_ORDER = ["elementary", "intermediate", "advanced", "landmark"]

# Tactics & proof constructs tracked for difficulty scoring and benchmark metadata.
TRACKED_TACTICS: list[str] = [
    "linarith",
    "nlinarith",
    "ring",
    "field_simp",
    "positivity",
    "norm_num",
    "omega",
    "simp",
    "calc",
    "induction",
    "decide",
    "intervalIntegral",
    "HasDerivAt",
    "Tendsto",
    "exists_hasDerivAt_eq_slope",
    "intermediate_value",
    "Finset.sum",
    "Real.sqrt",
    "Real.exp",
    "Real.sin",
    "Real.cos",
    "Real.sinh",
    "Real.cosh",
    "Real.log",
]

DECL_START_RE = re.compile(
    r"^(?P<attrs>(?:@\[[^\]]+\]\s*)*)"
    r"(?P<mods>(?:(?:private|protected|noncomputable|unsafe|partial)\s+)*)"
    r"(?P<kind>theorem|lemma|def|abbrev|structure|inductive|class|instance|axiom|opaque)\s+"
    r"(?P<name>[A-Za-z0-9_.']+)"
)

BOUNDARY_KW_RE = re.compile(
    r"^(?:open|import|section|noncomputable\s+section|set_option|attribute|"
    r"notation|local|scoped|macro|syntax|elab|variable|universe|#)"
)


def int_to_roman(num: int) -> str:
    """Convert positive integer to Roman numeral (handles Papers I..L+)."""
    vals = [
        (1000, "M"), (900, "CM"), (500, "D"), (400, "CD"),
        (100, "C"), (90, "XC"), (50, "L"), (40, "XL"),
        (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I"),
    ]
    out: list[str] = []
    n = num
    for v, sym in vals:
        while n >= v:
            out.append(sym)
            n -= v
    return "".join(out)


def infer_discipline(slug: str, library: str) -> str:
    """Infer canonical discipline tag from directory slug and Lean library name."""
    haystack = f"{slug.lower()} {library.lower()}"
    for needles, discipline in DISCIPLINE_RULES:
        if any(needle in haystack for needle in needles):
            return discipline
    # Zero-hardcode fallback for any brand-new future paper topic.
    cleaned = re.sub(r"^\d+[-_]+", "", slug.lower())
    cleaned = re.sub(r"[^a-z0-9]+", "_", cleaned).strip("_")
    return cleaned or library.lower()


def strip_lean_comments_preserve_lines(text: str) -> str:
    """Strip nested Lean block comments `/- ... -/` and line comments `-- ...`
    while preserving newline count and ignoring comment tokens inside strings."""
    out: list[str] = []
    i = 0
    n = len(text)
    block_depth = 0
    in_str = False
    in_line = False
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_line:
            if ch == "\n":
                in_line = False
                out.append("\n")
            else:
                out.append(" ")
            i += 1
            continue
        if block_depth > 0:
            if ch == "/" and nxt == "-":
                block_depth += 1
                out.append("  ")
                i += 2
            elif ch == "-" and nxt == "/":
                block_depth -= 1
                out.append("  ")
                i += 2
            elif ch == "\n":
                out.append("\n")
                i += 1
            else:
                out.append(" ")
                i += 1
            continue
        if in_str:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
            elif ch == '"':
                in_str = False
                i += 1
            else:
                i += 1
            continue
        if ch == "-" and nxt == "-":
            in_line = True
            out.append("  ")
            i += 2
            continue
        if ch == "/" and nxt == "-":
            block_depth = 1
            out.append("  ")
            i += 2
            continue
        if ch == '"':
            in_str = True
            out.append(ch)
            i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def find_proof_assign_index(decl_src: str) -> int:
    """Locate the index of the declaration's proof-body `:=` delimiter.

    Properly ignores:
      - `:=` inside comments (`-- ...`, nested `/- ... -/`) and string literals
      - `:=` inside brackets `(...)`, `[...]`, `{...}`, `⟨...⟩` (e.g. default args)
      - `:=` belonging to top-level `let ... := ...` or `have ... := ...` clauses
        inside the theorem's return type signature!
    """
    i = 0
    n = len(decl_src)
    depth = 0
    in_str = False
    in_line = False
    block_depth = 0
    seen_return_colon = False
    pending_binder_assign = 0

    while i < n:
        ch = decl_src[i]
        nxt = decl_src[i + 1] if i + 1 < n else ""

        if in_line:
            if ch == "\n":
                in_line = False
            i += 1
            continue
        if block_depth > 0:
            if ch == "/" and nxt == "-":
                block_depth += 1
                i += 2
            elif ch == "-" and nxt == "/":
                block_depth -= 1
                i += 2
            else:
                i += 1
            continue
        if in_str:
            if ch == "\\" and i + 1 < n:
                i += 2
            elif ch == '"':
                in_str = False
                i += 1
            else:
                i += 1
            continue

        if ch == "-" and nxt == "-":
            in_line = True
            i += 2
            continue
        if ch == "/" and nxt == "-":
            block_depth = 1
            i += 2
            continue
        if ch == '"':
            in_str = True
            i += 1
            continue

        if ch in "([{⟨":
            depth += 1
            i += 1
            continue
        if ch in ")]}⟩":
            depth = max(0, depth - 1)
            i += 1
            continue

        if depth == 0:
            # Check for `:=`
            if ch == ":" and nxt == "=":
                if pending_binder_assign > 0:
                    pending_binder_assign -= 1
                    i += 2
                    continue
                return i

            # Single top-level `:` marks transition into return type
            if ch == ":" and nxt != "=":
                prev_ch = decl_src[i - 1] if i > 0 else ""
                if prev_ch != ":":
                    seen_return_colon = True
                i += 1
                continue

            # Track `let` / `have` binders inside the return type
            if seen_return_colon and (ch.isalpha() or ch == "_"):
                j = i
                while j < n and (decl_src[j].isalnum() or decl_src[j] in "_'"):
                    j += 1
                word = decl_src[i:j]
                prev_ok = (i == 0) or (not (decl_src[i - 1].isalnum() or decl_src[i - 1] in "_'."))
                if prev_ok and word in ("let", "have"):
                    pending_binder_assign += 1
                i = j
                continue

        i += 1

    # Fallback for Lean 4 equation-compiler declarations (`| pat => ...` without `:=`)
    m_arm = re.search(r"(?m)^\s*\|[^\n]*=>", decl_src)
    if m_arm:
        return m_arm.start()

    return -1


@dataclass
class ParsedDecl:
    full_name: str
    short_name: str
    kind: str
    file: str
    module: str
    library: str
    namespace: str
    line: int
    end_line: int
    docstring: str
    signature: str
    statement_stub: str
    proof_body: str
    proof_lines: int
    total_decl_lines: int
    mathlib_imports: list[str]
    all_imports: list[str]
    opens: list[str]
    noncomputable_section: bool
    tactics_used: list[str] = field(default_factory=list)


@dataclass
class FileAuditStats:
    file: str
    library: str
    total_lines: int
    theorems: int = 0
    lemmas: int = 0
    defs: int = 0
    structures: int = 0
    instances: int = 0
    violations: list[dict[str, Any]] = field(default_factory=list)


def extract_preceding_docstring(lines: list[str], decl_line_idx: int) -> str:
    """Extract immediately preceding `/-- ... -/` docstring above `decl_line_idx`."""
    j = decl_line_idx - 1
    while j >= 0 and lines[j].strip() == "":
        j -= 1
    if j < 0:
        return ""
    if not lines[j].rstrip().endswith("-/"):
        return ""
    # Walk backwards to find opening `/--`
    k = j
    while k >= 0:
        stripped = lines[k].lstrip()
        if stripped.startswith("/--"):
            raw_doc = "\n".join(lines[k : j + 1])
            # Strip outer `/--` and `-/`
            raw_doc = re.sub(r"^\s*/--\s?", "", raw_doc)
            raw_doc = re.sub(r"\s*-/\s*$", "", raw_doc)
            return raw_doc.strip()
        if stripped.startswith("/-!") or stripped.startswith("/-"):
            # Module docstring or plain block comment, not a declaration docstring
            return ""
        k -= 1
    return ""


def parse_lean_file(
    repo_root: Path, path: Path
) -> tuple[FileAuditStats, dict[str, ParsedDecl]]:
    """Audit a single `.lean` file and extract all top-level theorem/lemma declarations."""
    rel = path.relative_to(repo_root).as_posix()
    library = path.parts[len(repo_root.parts)] if len(path.parts) > len(repo_root.parts) else path.stem
    if library.endswith(".lean"):
        library = library[:-5]
    module = rel[:-5].replace("/", ".")

    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    stripped_text = strip_lean_comments_preserve_lines(text)
    stripped_lines = stripped_text.splitlines()

    stats = FileAuditStats(file=rel, library=library, total_lines=len(lines))

    # 1. Static audit on comment-stripped lines
    for lineno, code in enumerate(stripped_lines, 1):
        if re.search(r"\bsorry\b", code):
            stats.violations.append({"file": rel, "line": lineno, "kind": "sorry", "code": code.strip()})
        if re.search(r"\badmit\b", code):
            stats.violations.append({"file": rel, "line": lineno, "kind": "admit", "code": code.strip()})
        if re.search(r"^\s*axiom\b", code):
            stats.violations.append({"file": rel, "line": lineno, "kind": "custom_axiom", "code": code.strip()})
        if re.search(r"@\[extern\b", code):
            stats.violations.append({"file": rel, "line": lineno, "kind": "extern", "code": code.strip()})
        if re.search(r"@\[implemented_by\b", code):
            stats.violations.append({"file": rel, "line": lineno, "kind": "implemented_by", "code": code.strip()})

    # 2. Collect imports, opens, scope stack, and top-level boundaries
    all_imports: list[str] = []
    mathlib_imports: list[str] = []
    active_opens: list[str] = []
    noncomp_section = False

    # Scope stack entries are ("namespace", name) or ("section", name_or_None)
    scope_stack: list[tuple[str, str | None]] = []
    events: list[tuple[int, str, str | None, str | None, str, list[str], bool]] = []

    def current_namespace() -> str:
        return ".".join(name for kind, name in scope_stack if kind == "namespace" and name)

    for i, raw_line in enumerate(lines):
        # Use comment-stripped line for syntactic detection, raw_line for indentation/doc comments
        code_line = stripped_lines[i] if i < len(stripped_lines) else ""
        if raw_line and raw_line[0] not in (" ", "\t"):
            raw_s = raw_line.strip()
            code_s = code_line.strip()

            # Docstring / module doc comment starts a boundary for previous declaration
            if raw_s.startswith("/--") or raw_s.startswith("/-!"):
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            if not code_s:
                continue

            m_imp = re.match(r"^import\s+([A-Za-z0-9_.]+)", code_s)
            if m_imp:
                mod = m_imp.group(1)
                all_imports.append(mod)
                if mod.startswith("Mathlib"):
                    mathlib_imports.append(mod)
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            if re.match(r"^noncomputable\s+section\b", code_s):
                noncomp_section = True
                m_sec = re.match(r"^noncomputable\s+section(?:\s+([A-Za-z0-9_.]+))?", code_s)
                scope_stack.append(("section", m_sec.group(1) if m_sec else None))
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            m_sec = re.match(r"^section(?:\s+([A-Za-z0-9_.]+))?\s*$", code_s)
            if m_sec:
                scope_stack.append(("section", m_sec.group(1)))
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            m_ns = re.match(r"^namespace\s+([A-Za-z0-9_.]+)", code_s)
            if m_ns:
                scope_stack.append(("namespace", m_ns.group(1)))
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            m_end = re.match(r"^end(?:\s+([A-Za-z0-9_.]+))?\s*$", code_s)
            if m_end:
                target = m_end.group(1)
                if scope_stack:
                    if target is None:
                        scope_stack.pop()
                    else:
                        # Pop matching namespace/section
                        for idx_s in range(len(scope_stack) - 1, -1, -1):
                            if scope_stack[idx_s][1] == target:
                                scope_stack = scope_stack[:idx_s]
                                break
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            if re.match(r"^open\b", code_s):
                active_opens.append(code_s)
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))
                continue

            m_decl = DECL_START_RE.match(code_s)
            if m_decl:
                kind = m_decl.group("kind")
                name = m_decl.group("name")
                if kind == "theorem":
                    stats.theorems += 1
                elif kind == "lemma":
                    stats.lemmas += 1
                elif kind in ("def", "abbrev", "opaque"):
                    stats.defs += 1
                elif kind in ("structure", "inductive", "class"):
                    stats.structures += 1
                elif kind == "instance":
                    stats.instances += 1

                ns = current_namespace()
                full_name = f"{ns}.{name}" if ns else name
                events.append((i, kind, name, full_name, ns, list(active_opens), noncomp_section))
                continue

            if BOUNDARY_KW_RE.match(code_s):
                events.append((i, "BOUNDARY", None, None, current_namespace(), list(active_opens), noncomp_section))

    # 3. Extract full declaration texts for every theorem/lemma
    decls: dict[str, ParsedDecl] = {}
    for idx, (line_idx, kind, short_name, full_name, ns, opens_snap, noncomp_snap) in enumerate(events):
        if kind not in ("theorem", "lemma") or short_name is None or full_name is None:
            continue
        end_idx = events[idx + 1][0] if idx + 1 < len(events) else len(lines)
        # Trim trailing blank lines and standalone trailing comments
        while end_idx > line_idx + 1:
            tail = lines[end_idx - 1].strip()
            if tail == "" or tail.startswith("--"):
                end_idx -= 1
            else:
                break

        raw_decl = "\n".join(lines[line_idx:end_idx])
        assign_pos = find_proof_assign_index(raw_decl)
        if assign_pos < 0:
            raise ValueError(f"Could not split signature/proof for {full_name} at {rel}:{line_idx + 1}")

        signature = raw_decl[:assign_pos].rstrip()
        proof_body = raw_decl[assign_pos:].strip()
        statement_stub = f"{signature} := by\n  sorry"

        # Count non-blank, non-comment-only lines in the proof body
        proof_code_lines = [
            l for l in strip_lean_comments_preserve_lines(proof_body).splitlines()
            if l.strip() and l.strip() not in (":=", ":= by")
        ]
        proof_lines = max(1, len(proof_code_lines))
        total_decl_lines = end_idx - line_idx

        docstring = extract_preceding_docstring(lines, line_idx)

        # Detect tactics and mathematical constructs used in the proof body
        proof_stripped = strip_lean_comments_preserve_lines(proof_body)
        tactics_used = [
            tac for tac in TRACKED_TACTICS
            if re.search(r"(?<![A-Za-z0-9_])" + re.escape(tac) + r"(?![A-Za-z0-9_])", proof_stripped)
        ]

        decls[full_name] = ParsedDecl(
            full_name=full_name,
            short_name=short_name,
            kind=kind,
            file=rel,
            module=module,
            library=library,
            namespace=ns,
            line=line_idx + 1,
            end_line=end_idx,
            docstring=docstring,
            signature=signature,
            statement_stub=statement_stub,
            proof_body=proof_body,
            proof_lines=proof_lines,
            total_decl_lines=total_decl_lines,
            mathlib_imports=list(mathlib_imports),
            all_imports=list(all_imports),
            opens=opens_snap,
            noncomputable_section=noncomp_snap,
            tactics_used=tactics_used,
        )

    return stats, decls


def score_difficulty(decl: ParsedDecl) -> tuple[str, int]:
    """Classify proof difficulty tier (`elementary`, `intermediate`, `advanced`, `landmark`)
    based on proof length, Mathlib imports, and tactics/constructs used.

    Balanced across both continuous analysis/ODE proofs and discrete algebraic,
    polyhedral, and exact-Q certificate soundness proofs.
    """
    score = 0

    # 1. Proof length contribution (0..5)
    pl = decl.proof_lines
    if pl >= 160:
        score += 5
    elif pl >= 95:
        score += 4
    elif pl >= 50:
        score += 3
    elif pl >= 22:
        score += 2
    elif pl >= 10:
        score += 1

    # 2. Mathlib import depth across domains (0..2)
    imp_blob = " ".join(decl.mathlib_imports)
    domains = 0
    if any(k in imp_blob for k in ("MeasureTheory", "Analysis.Calculus", "Analysis.SpecialFunctions")):
        domains += 1
    if any(k in imp_blob for k in ("Topology", "Filter")):
        domains += 1
    if any(k in imp_blob for k in ("BigOperators", "Fintype", "Fin.", "Matrix", "Complex")):
        domains += 1
    if any(k in imp_blob for k in ("Data.Rat", "Tactic.Positivity", "Tactic.FieldSimp")):
        domains += 1
    if domains >= 2:
        score += 2
    elif domains == 1 or len(decl.mathlib_imports) >= 4:
        score += 1

    # 3. Mathematical constructs & tactics actually used in statement + proof (0..4)
    combined = decl.signature + "\n" + decl.proof_body
    tset = set(decl.tactics_used)

    has_analysis = any(
        k in combined
        for k in ("intervalIntegral", "HasDerivAt", "MeasureTheory", "exists_hasDerivAt_eq_slope", "intermediate_value")
    )
    has_asymptotics = any(k in combined for k in ("Tendsto", "nhds", "Filter.atTop", "ContinuousOn"))
    has_discrete_cert = (
        ("Finset.sum" in combined or "∑ " in combined)
        and any(k in combined for k in ("induction", "Rat", "checkTree", "checkGeo", "checkTruss", "checkKirsch", "checkCert", "Positivstellensatz", "nlinarith"))
    ) or ("induction" in tset) or ("Matrix" in combined) or ("Complex" in combined)

    if has_analysis:
        score += 2
    elif has_discrete_cert:
        score += 2

    if has_asymptotics:
        score += 1
    elif ("Finset.sum" in combined or "∑ " in combined) and not has_discrete_cert:
        score += 1

    rich_tactics = [
        t
        for t in (
            "nlinarith", "field_simp", "calc", "induction", "omega", "decide",
            "Finset.sum", "Real.sqrt", "Real.exp", "Real.sin", "Real.cos",
            "Real.sinh", "Real.cosh", "Real.log",
        )
        if t in tset
    ]
    if len(rich_tactics) >= 3 or len(tset) >= 6:
        score += 1

    # 4. Tier assignment (prevent tiny <30-line helper lemmas from being labeled landmark)
    if (score >= 8 and pl >= 30) or pl >= 140:
        tier = "landmark"
    elif score >= 6 or (score >= 5 and pl >= 30):
        tier = "advanced"
    elif score >= 3:
        tier = "intermediate"
    else:
        tier = "elementary"
    return tier, score


def discover_check_axioms_scripts(repo_root: Path) -> list[Path]:
    """Dynamically discover every `check-axioms.sh` script across `papers/*` and `safe-zones`."""
    paper_scripts = sorted(repo_root.glob("papers/*/scripts/check-axioms.sh"))
    safe_zone_scripts = sorted(repo_root.glob("safe-zones/scripts/check-axioms.sh"))
    return paper_scripts + safe_zone_scripts


def parse_check_axioms_script(repo_root: Path, script_path: Path) -> dict[str, Any]:
    """Parse a `check-axioms.sh` script for imports, audited theorem names, paper metadata, and discipline."""
    rel_script = script_path.relative_to(repo_root).as_posix()
    source_dir = script_path.parent.parent
    rel_source_dir = source_dir.relative_to(repo_root).as_posix()
    slug = source_dir.name

    text = script_path.read_text(encoding="utf-8")
    m_here = re.search(r"lake\s+env\s+lean\s+--stdin\s*<<\s*'?EOF'?(.*?)^EOF", text, re.S | re.M)
    lean_block = m_here.group(1) if m_here else text

    imports = re.findall(r"^\s*import\s+([A-Za-z0-9_.]+)", lean_block, re.M)
    theorems = re.findall(r"^\s*#print\s+axioms\s+([A-Za-z0-9_.']+)", lean_block, re.M)
    primary_lib = imports[0] if imports else (theorems[0].split(".")[0] if theorems else slug)

    # Paper numbering & human-readable label
    m_num = re.match(r"^(\d+)-", slug)
    if m_num:
        paper_number: int | None = int(m_num.group(1))
        paper_label = f"Paper {paper_number}"
        id_prefix = f"p{paper_number:02d}"
    elif slug == "safe-zones":
        paper_number = None
        paper_label = "Safe Zones"
        id_prefix = "sz"
    else:
        paper_number = None
        paper_label = slug.replace("-", " ").title()
        id_prefix = re.sub(r"[^a-z0-9]+", "_", slug.lower()).strip("_")

    # Extract module title from its README.md if available
    title = paper_label
    readme_path = source_dir / "README.md"
    if readme_path.exists():
        for line in readme_path.read_text(encoding="utf-8").splitlines():
            if line.startswith("# "):
                title = line[2:].strip()
                break

    discipline = infer_discipline(slug, primary_lib)

    return {
        "script": rel_script,
        "source_dir": rel_source_dir,
        "slug": slug,
        "paper": paper_label,
        "paper_number": paper_number,
        "id_prefix": id_prefix,
        "title": title,
        "library": primary_lib,
        "imports": imports,
        "discipline": discipline,
        "audited_theorems": theorems,
    }


def first_docstring_summary(docstring: str, max_len: int = 140) -> str:
    """Produce a clean single-line Markdown table summary from a Lean docstring."""
    if not docstring:
        return "*(no docstring)*"
    # Collapse whitespace and take first sentence / paragraph
    first_para = docstring.split("\n\n")[0]
    cleaned = re.sub(r"\s+", " ", first_para).strip()
    cleaned = cleaned.replace("|", "\\|")
    if len(cleaned) > max_len:
        cleaned = cleaned[: max_len - 1].rstrip() + "…"
    return cleaned


def build_benchmark(repo_root: Path) -> dict[str, Any]:
    """Scan repository, build complete StructLean dataset dict, and assert zero gaps."""
    lean_toolchain_path = repo_root / "lean-toolchain"
    lean_toolchain = (
        lean_toolchain_path.read_text(encoding="utf-8").strip()
        if lean_toolchain_path.exists()
        else "unknown"
    )

    # 1. Scan all Lean files across the repository (excluding .lake and structlean)
    lean_files = sorted(
        p for p in repo_root.rglob("*.lean")
        if ".lake" not in p.parts and "structlean" not in p.parts
    )

    all_file_stats: list[FileAuditStats] = []
    all_decls: dict[str, ParsedDecl] = {}
    all_violations: list[dict[str, Any]] = []
    lib_stats_acc: dict[str, dict[str, Any]] = {}

    for lf in lean_files:
        fstat, fdecls = parse_lean_file(repo_root, lf)
        all_file_stats.append(fstat)
        all_violations.extend(fstat.violations)
        for full_name, d in fdecls.items():
            all_decls[full_name] = d

        acc = lib_stats_acc.setdefault(
            fstat.library,
            {
                "lean_files": [],
                "total_lines": 0,
                "total_theorems": 0,
                "total_lemmas": 0,
                "total_defs": 0,
                "total_structures": 0,
                "total_instances": 0,
            },
        )
        acc["lean_files"].append(fstat.file)
        acc["total_lines"] += fstat.total_lines
        acc["total_theorems"] += fstat.theorems
        acc["total_lemmas"] += fstat.lemmas
        acc["total_defs"] += fstat.defs
        acc["total_structures"] += fstat.structures
        acc["total_instances"] += fstat.instances

    # 2. Discover & parse every check-axioms.sh script
    scripts = discover_check_axioms_scripts(repo_root)
    if not scripts:
        raise RuntimeError(f"No check-axioms.sh scripts discovered under {repo_root}")

    libraries_summary: list[dict[str, Any]] = []
    theorems_records: list[dict[str, Any]] = []
    missing_decls: list[tuple[str, str]] = []
    seen_ids: set[str] = set()

    difficulty_counter: Counter[str] = Counter()
    discipline_counter: Counter[str] = Counter()

    for sp in scripts:
        meta = parse_check_axioms_script(repo_root, sp)
        lib = meta["library"]
        lib_diff_counter: Counter[str] = Counter()

        for full_name in meta["audited_theorems"]:
            decl = all_decls.get(full_name)
            if decl is None:
                missing_decls.append((meta["script"], full_name))
                continue

            difficulty, diff_score = score_difficulty(decl)
            difficulty_counter[difficulty] += 1
            lib_diff_counter[difficulty] += 1
            discipline_counter[meta["discipline"]] += 1

            task_id = f"{meta['id_prefix']}/{full_name}"
            if task_id in seen_ids:
                raise RuntimeError(f"Duplicate benchmark theorem ID detected: {task_id}")
            seen_ids.add(task_id)

            theorems_records.append(
                {
                    "id": task_id,
                    "full_name": decl.full_name,
                    "short_name": decl.short_name,
                    "declaration_kind": decl.kind,
                    "file": decl.file,
                    "module": decl.module,
                    "library": lib,
                    "namespace": decl.namespace,
                    "line": decl.line,
                    "end_line": decl.end_line,
                    "paper": meta["paper"],
                    "paper_number": meta["paper_number"],
                    "discipline": meta["discipline"],
                    "difficulty": difficulty,
                    "difficulty_score": diff_score,
                    "docstring": decl.docstring,
                    "signature": decl.signature,
                    "statement_stub": decl.statement_stub,
                    "proof_lines": decl.proof_lines,
                    "total_decl_lines": decl.total_decl_lines,
                    "tactics_used": decl.tactics_used,
                    "mathlib_imports": decl.mathlib_imports,
                    "opens": decl.opens,
                    "noncomputable_section": decl.noncomputable_section,
                    "allowed_axioms": list(ALLOWED_AXIOMS),
                }
            )

        lacc = lib_stats_acc.get(
            lib,
            {
                "lean_files": [],
                "total_lines": 0,
                "total_theorems": 0,
                "total_lemmas": 0,
                "total_defs": 0,
                "total_structures": 0,
                "total_instances": 0,
            },
        )
        libraries_summary.append(
            {
                "library": lib,
                "paper": meta["paper"],
                "paper_number": meta["paper_number"],
                "title": meta["title"],
                "discipline": meta["discipline"],
                "discipline_label": DISCIPLINE_LABELS.get(meta["discipline"], meta["discipline"]),
                "source_dir": meta["source_dir"],
                "check_axioms_script": meta["script"],
                "lean_files": sorted(lacc["lean_files"]),
                "audited_theorems": len(meta["audited_theorems"]),
                "total_theorems": lacc["total_theorems"],
                "total_lemmas": lacc["total_lemmas"],
                "total_defs": lacc["total_defs"],
                "total_structures": lacc["total_structures"],
                "total_instances": lacc["total_instances"],
                "total_lines": lacc["total_lines"],
                "difficulty_counts": {d: lib_diff_counter.get(d, 0) for d in DIFFICULTY_ORDER},
            }
        )

    violation_counts = Counter(v["kind"] for v in all_violations)
    static_audit = {
        "sorry_count": violation_counts.get("sorry", 0),
        "admit_count": violation_counts.get("admit", 0),
        "custom_axiom_count": violation_counts.get("custom_axiom", 0),
        "extern_count": violation_counts.get("extern", 0),
        "implemented_by_count": violation_counts.get("implemented_by", 0),
        "passed": len(all_violations) == 0,
        "violations": all_violations,
    }

    total_theorems = sum(s.theorems for s in all_file_stats)
    total_lemmas = sum(s.lemmas for s in all_file_stats)
    total_defs = sum(s.defs for s in all_file_stats)
    total_structures = sum(s.structures for s in all_file_stats)
    total_instances = sum(s.instances for s in all_file_stats)
    total_lean_lines = sum(s.total_lines for s in all_file_stats)

    indexed_libs = {lib["library"] for lib in libraries_summary}
    extra_files = [s for s in all_file_stats if s.library not in indexed_libs]
    standalone_summary = {
        "files": [s.file for s in extra_files],
        "count": len(extra_files),
        "total_lines": sum(s.total_lines for s in extra_files),
        "total_theorems": sum(s.theorems for s in extra_files),
        "total_lemmas": sum(s.lemmas for s in extra_files),
        "total_defs": sum(s.defs for s in extra_files),
        "total_structures": sum(s.structures for s in extra_files),
    }

    dataset: dict[str, Any] = {
        "schema_version": "1.0.0",
        "benchmark_name": "StructLean",
        "description": (
            "Open Lean 4 Structural & Civil Engineering Theorem Benchmark and Library Catalog "
            "built from the formally verified variational mechanics monograph by "
            "Federico Carrone, Bautista Chesta, and Diego Kingston."
        ),
        "authors": ["Federico Carrone", "Bautista Chesta", "Diego Kingston"],
        "repository": "https://github.com/unbalancedparentheses/research-structural-engineering",
        "lean_toolchain": lean_toolchain,
        "allowed_axioms": list(ALLOWED_AXIOMS),
        "generated_by": "structlean/scripts/build_benchmark.py",
        "stats": {
            "libraries_count": len(libraries_summary),
            "audited_theorems_count": len(theorems_records),
            "missing_declarations_count": len(missing_decls),
            "lean_files_count": len(lean_files),
            "total_lean_lines": total_lean_lines,
            "total_theorems": total_theorems,
            "total_lemmas": total_lemmas,
            "total_theorems_and_lemmas": total_theorems + total_lemmas,
            "total_defs": total_defs,
            "total_structures": total_structures,
            "total_instances": total_instances,
            "standalone_executables": standalone_summary,
            "median_proof_lines": (
                sorted(r["proof_lines"] for r in theorems_records)[len(theorems_records) // 2]
                if theorems_records
                else 0
            ),
            "mean_proof_lines": (
                round(sum(r["proof_lines"] for r in theorems_records) / len(theorems_records), 2)
                if theorems_records
                else 0.0
            ),
            "max_proof_lines": max((r["proof_lines"] for r in theorems_records), default=0),
            "static_audit": static_audit,
            "by_difficulty": {d: difficulty_counter.get(d, 0) for d in DIFFICULTY_ORDER},
            "by_discipline": dict(OrderedDict(sorted(discipline_counter.items()))),
        },
        "libraries": libraries_summary,
        "theorems": theorems_records,
    }

    if missing_decls:
        details = "\n".join(f"  - {scr}: {name}" for scr, name in missing_decls)
        raise RuntimeError(f"Missing {len(missing_decls)} audited theorem declaration(s):\n{details}")

    if not static_audit["passed"]:
        details = "\n".join(
            f"  - {v['file']}:{v['line']} [{v['kind']}]: {v['code']}" for v in all_violations
        )
        raise RuntimeError(f"Static soundness audit FAILED with {len(all_violations)} violation(s):\n{details}")

    return dataset


def github_heading_anchor(heading_text: str) -> str:
    """Compute exact GitHub-Flavored Markdown heading anchor slug."""
    s = heading_text.lower()
    s = re.sub(r"[^\w\s-]", "", s)
    s = s.replace(" ", "-")
    return s


def render_catalog_markdown(dataset: dict[str, Any]) -> str:
    """Render `structlean/THEOREM_CATALOG.md` from the generated benchmark dataset."""
    st = dataset["stats"]
    sa = st["static_audit"]
    libs = dataset["libraries"]
    thms = dataset["theorems"]

    lines: list[str] = []
    lines.append("# StructLean Theorem Catalog")
    lines.append("")
    lines.append(
        "> Automatically generated by [`structlean/scripts/build_benchmark.py`](scripts/build_benchmark.py) "
        "from [`benchmark.json`](benchmark.json). Do not edit manually — re-run the indexer after adding "
        "or modifying any Lean 4 library."
    )
    lines.append("")
    lines.append(
        f"**Authors:** {', '.join(dataset['authors'])}  "
    )
    lines.append(
        f"**Toolchain:** `{dataset['lean_toolchain']}` · **Allowed Axioms:** "
        f"`{{{', '.join(dataset['allowed_axioms'])}}}`"
    )
    lines.append("")

    # 1. Codebase & Static Audit Summary
    lines.append("## Codebase & Soundness Summary")
    lines.append("")
    lines.append("| Metric | Value |")
    lines.append("|---|---:|")
    lines.append(f"| Audited Lean 4 Libraries | **{st['libraries_count']}** |")
    lines.append(f"| Kernel-Audited Core Theorems (`#print axioms`) | **{st['audited_theorems_count']}** |")
    lines.append(f"| Missing Declarations | **{st['missing_declarations_count']}** |")
    lines.append(f"| Total `.lean` Source Files | **{st['lean_files_count']}** |")
    lines.append(f"| Total Lean 4 Lines of Code | **{st['total_lean_lines']:,}** |")
    lines.append(
        f"| Total Declarations (`theorem` / `lemma` / `def` / `structure`) | "
        f"**{st['total_theorems']}** / **{st['total_lemmas']}** / **{st['total_defs']}** / **{st['total_structures']}** |"
    )
    lines.append(
        f"| Audited Proof Length (median / mean / max lines) | "
        f"**{st['median_proof_lines']}** / **{st['mean_proof_lines']}** / **{st['max_proof_lines']}** |"
    )
    lines.append(
        f"| Static Audit (`sorry` / `admit` / custom `axiom` / `extern` / `implemented_by`) | "
        f"**{sa['sorry_count']} / {sa['admit_count']} / {sa['custom_axiom_count']} / "
        f"{sa['extern_count']} / {sa['implemented_by_count']}** (`PASS`) |"
    )
    lines.append("")

    # 2. Difficulty Distribution
    lines.append("## Difficulty Tier Distribution")
    lines.append("")
    lines.append("| Tier | Audited Theorems | Share | Criteria Summary |")
    lines.append("|---|---:|---:|---|")
    tier_desc = {
        "elementary": "Short algebraic/structural proofs (< 25 lines, local tactics)",
        "intermediate": "Moderate proofs combining nonlinear algebra, calculus, or multi-step bounds",
        "advanced": "Substantial proofs with ODE/integral analysis, asymptotics, or certificate soundness",
        "landmark": "Deep centerpiece theorems (long constructive proofs, Bellman optimality, phase limits)",
    }
    total_aud = max(1, st["audited_theorems_count"])
    for d in DIFFICULTY_ORDER:
        cnt = st["by_difficulty"][d]
        pct = 100.0 * cnt / total_aud
        lines.append(f"| `{d}` | **{cnt}** | {pct:.1f}% | {tier_desc[d]} |")
    lines.append("")

    # 3. Per-Library & Per-Discipline Summary Table
    lines.append("## Libraries by Paper & Engineering Discipline")
    lines.append("")
    lines.append(
        "| Paper | Library | Discipline | Audited | Total Thm+Lem | Defs/Structs | LOC | Elem | Inter | Adv | Land |"
    )
    lines.append("|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for lib in libs:
        dc = lib["difficulty_counts"]
        heading = f"{lib['paper']} — `{lib['discipline']}`"
        anchor = github_heading_anchor(heading)
        lines.append(
            f"| [{lib['paper']}](#{anchor}) | [`{lib['library']}`](../{lib['library']}.lean) | "
            f"`{lib['discipline']}` | **{lib['audited_theorems']}** | "
            f"{lib['total_theorems'] + lib['total_lemmas']} | "
            f"{lib['total_defs']}/{lib['total_structures']} | {lib['total_lines']:,} | "
            f"{dc['elementary']} | {dc['intermediate']} | {dc['advanced']} | {dc['landmark']} |"
        )
    se = st.get("standalone_executables", {})
    if se.get("count", 0) > 0:
        lines.append(
            f"| Native CLI | {se['count']} Exact-Q Verifiers | `certcheck_cli` | **0** | "
            f"{se['total_theorems'] + se['total_lemmas']} | "
            f"{se['total_defs']}/{se['total_structures']} | {se['total_lines']:,} | 0 | 0 | 0 | 0 |"
        )
    lines.append(
        f"| **TOTAL** | **{st['libraries_count']} Libraries** | "
        f"**{len(st['by_discipline'])} Disciplines** | **{st['audited_theorems_count']}** | "
        f"**{st['total_theorems_and_lemmas']}** | **{st['total_defs']}/{st['total_structures']}** | "
        f"**{st['total_lean_lines']:,}** | "
        f"**{st['by_difficulty']['elementary']}** | **{st['by_difficulty']['intermediate']}** | "
        f"**{st['by_difficulty']['advanced']}** | **{st['by_difficulty']['landmark']}** |"
    )
    lines.append("")
    lines.append("---")
    lines.append("")

    # 4. Detailed Per-Paper & Discipline Sections
    by_lib: dict[str, list[dict[str, Any]]] = {}
    for r in thms:
        by_lib.setdefault(r["library"], []).append(r)

    for lib in libs:
        lib_thms = by_lib.get(lib["library"], [])
        lines.append(f"## {lib['paper']} — `{lib['discipline']}`")
        lines.append("")
        lines.append(
            f"**Module:** [{lib['title']}](../{lib['source_dir']}/README.md) · "
            f"**Lean Library:** [`{lib['library']}/`](../{lib['library']}/) · "
            f"**Axiom Audit:** [`{lib['check_axioms_script']}`](../{lib['check_axioms_script']}) · "
            f"**Audited Theorems:** {len(lib_thms)}"
        )
        lines.append("")
        lines.append("| # | Theorem | Source | Difficulty | Proof Lines | Summary |")
        lines.append("|---:|---|---|---|---:|---|")
        for idx, r in enumerate(lib_thms, 1):
            src_link = f"[`{Path(r['file']).name}#L{r['line']}`](../{r['file']}#L{r['line']})"
            thm_link = f"[`{r['full_name']}`](../{r['file']}#L{r['line']})"
            summary = first_docstring_summary(r["docstring"])
            lines.append(
                f"| {idx} | {thm_link} | {src_link} | `{r['difficulty']}` | {r['proof_lines']} | {summary} |"
            )
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def build_hard_subset(dataset: dict[str, Any], min_proof_lines: int = 30) -> dict[str, Any]:
    """Curate de-inflated `StructLean-Hard`: genuinely multi-step theorems excluding
    short one-line / algebraic wrapper proofs (`difficulty in {'advanced', 'landmark'}`
    and `proof_lines >= min_proof_lines`)."""
    hard_thms = [
        r
        for r in dataset["theorems"]
        if r["difficulty"] in ("advanced", "landmark") and r["proof_lines"] >= min_proof_lines
    ]
    diff_ctr = Counter(r["difficulty"] for r in hard_thms)
    disc_ctr = Counter(r["discipline"] for r in hard_thms)
    lib_ctr = Counter(r["library"] for r in hard_thms)
    proof_lens = sorted(r["proof_lines"] for r in hard_thms)
    return {
        "schema_version": "1.0.0",
        "benchmark_name": "StructLean-Hard",
        "description": (
            f"Curated de-inflated subset of StructLean retaining genuinely multi-step theorems "
            f"(difficulty in {{advanced, landmark}} and proof_lines >= {min_proof_lines}) across "
            f"the 8 core v3.0.0 Lean 4 libraries."
        ),
        "selection_criteria": {
            "difficulties": ["advanced", "landmark"],
            "min_proof_lines": min_proof_lines,
        },
        "authors": dataset["authors"],
        "repository": dataset["repository"],
        "lean_toolchain": dataset["lean_toolchain"],
        "allowed_axioms": dataset["allowed_axioms"],
        "generated_by": "structlean/scripts/build_benchmark.py",
        "stats": {
            "libraries_count": len(lib_ctr),
            "hard_theorems_count": len(hard_thms),
            "total_audited_pool": dataset["stats"]["audited_theorems_count"],
            "retention_pct": round(
                100.0 * len(hard_thms) / max(1, dataset["stats"]["audited_theorems_count"]), 1
            ),
            "median_proof_lines": proof_lens[len(proof_lens) // 2] if proof_lens else 0,
            "mean_proof_lines": (
                round(sum(proof_lens) / len(proof_lens), 2) if proof_lens else 0.0
            ),
            "min_proof_lines": proof_lens[0] if proof_lens else 0,
            "max_proof_lines": proof_lens[-1] if proof_lens else 0,
            "by_difficulty": {d: diff_ctr.get(d, 0) for d in ("advanced", "landmark")},
            "by_library": dict(OrderedDict(sorted(lib_ctr.items()))),
            "by_discipline": dict(OrderedDict(sorted(disc_ctr.items()))),
        },
        "theorems": hard_thms,
    }


def render_hard_catalog_markdown(hard_ds: dict[str, Any]) -> str:
    """Render `structlean/HARD_CATALOG.md` from `hard_benchmark.json`."""
    st = hard_ds["stats"]
    thms = hard_ds["theorems"]
    lines: list[str] = [
        "# StructLean-Hard Curated Theorem Catalog",
        "",
        "> Automatically generated by [`structlean/scripts/build_benchmark.py`](scripts/build_benchmark.py) "
        "from [`hard_benchmark.json`](hard_benchmark.json). Excludes short/trivial algebraic wrappers; "
        f"retains strictly `advanced` and `landmark` theorems with `proof_lines >= {hard_ds['selection_criteria']['min_proof_lines']}`.",
        "",
        f"**Authors:** {', '.join(hard_ds['authors'])}  ",
        f"**Toolchain:** `{hard_ds['lean_toolchain']}` · **Allowed Axioms:** `{{{', '.join(hard_ds['allowed_axioms'])}}}`",
        "",
        "## Summary",
        "",
        "| Metric | Value |",
        "|---|---:|",
        f"| Curated Hard Theorems | **{st['hard_theorems_count']}** (of {st['total_audited_pool']} audited, {st['retention_pct']}%) |",
        f"| Libraries Represented | **{st['libraries_count']}** |",
        f"| Proof Length (min / median / mean / max lines) | **{st['min_proof_lines']}** / **{st['median_proof_lines']}** / **{st['mean_proof_lines']}** / **{st['max_proof_lines']}** |",
        f"| Tier Split (`advanced` / `landmark`) | **{st['by_difficulty']['advanced']}** / **{st['by_difficulty']['landmark']}** |",
        "",
        "## Per-Library Breakdown",
        "",
        "| Library | Hard Theorems |",
        "|---|---:|",
    ]
    for lib, cnt in st["by_library"].items():
        lines.append(f"| `{lib}` | **{cnt}** |")
    lines.extend([
        "",
        "## Complete `StructLean-Hard` Theorem Table",
        "",
        "| # | Library | Theorem | Source | Tier | Proof Lines | Summary |",
        "|---:|---|---|---|---|---:|---|",
    ])
    for idx, r in enumerate(thms, 1):
        src_link = f"[`{Path(r['file']).name}#L{r['line']}`](../{r['file']}#L{r['line']})"
        thm_link = f"[`{r['full_name']}`](../{r['file']}#L{r['line']})"
        summary = first_docstring_summary(r["docstring"])
        lines.append(
            f"| {idx} | `{r['library']}` | {thm_link} | {src_link} | `{r['difficulty']}` | {r['proof_lines']} | {summary} |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build StructLean benchmark.json, hard_benchmark.json, and catalogs from Lean 4 sources."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parents[2],
        help="Path to repository root (default: auto-detected).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Output directory for benchmark.json and THEOREM_CATALOG.md (default: <repo-root>/structlean).",
    )
    args = parser.parse_args()

    repo_root = args.repo_root.resolve()
    out_dir = (args.out_dir or (repo_root / "structlean")).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    dataset = build_benchmark(repo_root)
    hard_ds = build_hard_subset(dataset, min_proof_lines=30)

    json_path = out_dir / "benchmark.json"
    json_path.write_text(
        json.dumps(dataset, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    catalog_path = out_dir / "THEOREM_CATALOG.md"
    catalog_path.write_text(render_catalog_markdown(dataset), encoding="utf-8")

    hard_json_path = out_dir / "hard_benchmark.json"
    hard_json_path.write_text(
        json.dumps(hard_ds, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    hard_catalog_path = out_dir / "HARD_CATALOG.md"
    hard_catalog_path.write_text(render_hard_catalog_markdown(hard_ds), encoding="utf-8")

    st = dataset["stats"]
    hst = hard_ds["stats"]
    print(f"StructLean benchmark generated successfully:")
    print(f"  Libraries indexed   : {st['libraries_count']}")
    print(f"  Audited theorems    : {st['audited_theorems_count']} (missing: {st['missing_declarations_count']})")
    print(f"  StructLean-Hard     : {hst['hard_theorems_count']} theorems (median {hst['median_proof_lines']} lines, max {hst['max_proof_lines']})")
    print(f"  Total .lean files   : {st['lean_files_count']} ({st['total_lean_lines']:,} LOC)")
    print(
        f"  Total declarations  : {st['total_theorems']} theorems, {st['total_lemmas']} lemmas, "
        f"{st['total_defs']} defs, {st['total_structures']} structures, {st['total_instances']} instances"
    )
    print(f"  Static audit        : PASS (0 sorry, 0 admit, 0 custom axiom, 0 extern, 0 implemented_by)")
    print(f"  Difficulty breakdown: {st['by_difficulty']}")
    print(f"  JSON written        : {json_path.relative_to(repo_root)} & {hard_json_path.relative_to(repo_root)}")
    print(f"  Catalogs written    : {catalog_path.relative_to(repo_root)} & {hard_catalog_path.relative_to(repo_root)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
