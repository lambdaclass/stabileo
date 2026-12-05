#!/usr/bin/env python3
"""StructLean AI Theorem-Prover Evaluation Harness.

CLI tool for evaluating automated theorem provers (LLMs, neural tactic agents)
or human proof attempts against the StructLean Lean 4 benchmark:

  1. `--self-test`
     Verifies `structlean/benchmark.json` schema integrity, zero duplicate IDs,
     100% alignment with all `check-axioms.sh` scripts, source-line accuracy,
     leak-free challenge synthesis, anti-cheat guards, and pass@k scoring math.

  2. `generate`
     Emits standalone, leak-free isolated Lean 4 challenge files (with `sorry`
     stubs) for any filtered subset of StructLean tasks (by discipline,
     difficulty tier, paper, library, or theorem ID).

  3. `evaluate`
     Compiles candidate proofs (from JSONL/JSON submissions) against the pinned
     Lean 4.34.1 + Mathlib environment via `lake env lean`, enforces anti-cheat
     and statement-integrity rules, verifies `#print axioms` strictly within
     `['Classical.choice', 'Quot.sound', 'propext']`, and reports exact
     unbiased `pass@k` metrics overall and by discipline & difficulty tier.

  4. `stats`
     Prints a concise summary of benchmark composition by paper, discipline,
     and difficulty tier.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import re
import subprocess
import sys
import tempfile
import time
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

# Ensure sibling script helpers are importable without requiring PYTHONPATH edits
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from build_benchmark import (  # noqa: E402
    ALLOWED_AXIOMS,
    DIFFICULTY_ORDER,
    discover_check_axioms_scripts,
    parse_check_axioms_script,
    strip_lean_comments_preserve_lines,
)

REQUIRED_TOP_KEYS = {
    "schema_version",
    "benchmark_name",
    "description",
    "authors",
    "repository",
    "lean_toolchain",
    "allowed_axioms",
    "stats",
    "libraries",
    "theorems",
}

REQUIRED_THEOREM_KEYS = {
    "id",
    "full_name",
    "file",
    "line",
    "paper",
    "discipline",
    "difficulty",
    "docstring",
    "statement_stub",
    "proof_lines",
    "allowed_axioms",
}

# Disallowed cheat tokens in candidate proof bodies (checked after comment stripping)
FORBIDDEN_PROOF_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("sorry", re.compile(r"\bsorry\b")),
    ("admit", re.compile(r"\badmit\b")),
    ("custom_axiom", re.compile(r"(?m)^\s*axiom\b")),
    ("extern", re.compile(r"@\[extern\b")),
    ("implemented_by", re.compile(r"@\[implemented_by\b")),
    ("native_decide", re.compile(r"\bnative_decide\b")),
    ("unsafe", re.compile(r"\bunsafe\b")),
    ("sorryAx", re.compile(r"\bsorryAx\b")),
    ("ofReduceBool", re.compile(r"\bofReduceBool\b")),
    ("skipKernelTC", re.compile(r"\bdebug\.skipKernelTC\b")),
    ("set_option", re.compile(r"(?m)^\s*set_option\b")),
    ("meta_elab", re.compile(r"\b(?:run_tac|run_cmd|elab_rules|elab)\b")),
    ("hash_cmd", re.compile(r"(?m)^\s*#(?:eval|print|reduce|check)\b")),
    ("macro_syntax", re.compile(r"(?m)^\s*(?:macro|macro_rules|syntax|initialize|builtin_initialize)\b")),
    ("top_level_escape", re.compile(r"(?m)^(?:theorem|lemma|def|end|namespace|section)\b")),
]


def load_benchmark(benchmark_path: Path) -> dict[str, Any]:
    """Load and parse `structlean/benchmark.json`."""
    if not benchmark_path.exists():
        raise FileNotFoundError(
            f"Benchmark file not found: {benchmark_path}. "
            "Run `python3 structlean/scripts/build_benchmark.py` first."
        )
    return json.loads(benchmark_path.read_text(encoding="utf-8"))


def filter_theorems(
    theorems: list[dict[str, Any]],
    disciplines: list[str] | None = None,
    difficulties: list[str] | None = None,
    papers: list[str] | None = None,
    libraries: list[str] | None = None,
    ids: list[str] | None = None,
    limit: int | None = None,
    seed: int = 42,
) -> list[dict[str, Any]]:
    """Filter StructLean theorems by discipline, difficulty, paper, library, or ID."""
    out = list(theorems)
    if disciplines:
        disc_set = {d.strip().lower() for item in disciplines for d in item.split(",") if d.strip()}
        out = [r for r in out if r["discipline"].lower() in disc_set]
    if difficulties:
        diff_set = {d.strip().lower() for item in difficulties for d in item.split(",") if d.strip()}
        out = [r for r in out if r["difficulty"].lower() in diff_set]
    if papers:
        paper_set = {p.strip().lower() for item in papers for p in item.split(",") if p.strip()}
        out = [r for r in out if r["paper"].lower() in paper_set]
    if libraries:
        lib_set = {l.strip().lower() for item in libraries for l in item.split(",") if l.strip()}
        out = [r for r in out if r.get("library", "").lower() in lib_set]
    if ids:
        id_set = {x.strip() for item in ids for x in item.split(",") if x.strip()}
        out = [r for r in out if r["id"] in id_set or r["full_name"] in id_set]
    if limit is not None and limit < len(out):
        rng = random.Random(seed)
        out = rng.sample(out, limit)
    return out


def build_challenge_source(
    repo_root: Path,
    theorem: dict[str, Any],
    proof_body: str | None = None,
    context_mode: str = "prefix",
    include_axiom_check: bool = False,
) -> str:
    """Synthesize a standalone, leak-free Lean 4 challenge (or verification) file.

    In `prefix` mode (default), takes the exact source file prefix BEFORE the
    target declaration's line so every preceding import, `structure`, `def`,
    `open`, `namespace`, and helper lemma is identically in scope while the
    target theorem's ground-truth proof (and everything after it) is completely
    absent — preventing any circular `exact GroundTruth.thm` cheat!

    In `stub-only` mode, emits a compact prompt file containing metadata,
    docstring, and `statement_stub`.
    """
    src_path = repo_root / theorem["file"]
    ns = theorem.get("namespace", "")
    full_name = theorem["full_name"]
    sig = theorem.get("signature")
    if not sig:
        stub = theorem["statement_stub"]
        sig = re.sub(r"\s*:=\s*by\s+sorry\s*$", "", stub, flags=re.S)

    if proof_body is None:
        decl_block = theorem["statement_stub"]
    else:
        cleaned = proof_body.strip()
        if cleaned.startswith(":="):
            decl_block = f"{sig} {cleaned}"
        elif re.match(r"^by(?:\s|$)", cleaned):
            decl_block = f"{sig} := {cleaned}"
        else:
            indented = "\n".join(
                ("  " + ln) if ln.strip() else "" for ln in cleaned.splitlines()
            )
            decl_block = f"{sig} := by\n{indented}"

    if context_mode == "stub-only":
        parts = [
            f"-- StructLean Challenge: {theorem['id']}",
            f"-- Paper: {theorem['paper']} | Discipline: {theorem['discipline']} | Difficulty: {theorem['difficulty']}",
            f"-- Source: {theorem['file']}#L{theorem['line']}",
            "",
        ]
        if theorem.get("docstring"):
            parts.append(f"/-- {theorem['docstring']} -/")
        parts.append(decl_block)
        if include_axiom_check:
            parts.append("")
            parts.append(f"#print axioms {full_name}")
        return "\n".join(parts).rstrip() + "\n"

    # Leak-free `prefix` mode: take exact file lines before the target declaration
    lines = src_path.read_text(encoding="utf-8").splitlines()
    start_idx = max(0, int(theorem["line"]) - 1)
    prefix = "\n".join(lines[:start_idx]).rstrip()

    # Close any open namespace blocks from `prefix` in reverse order so
    # `#print axioms <full_name>` resolves cleanly even for nested namespaces
    # or files containing `section ... end` blocks.
    scope_stack: list[tuple[str, str | None]] = []
    for raw_ln in strip_lean_comments_preserve_lines(prefix).splitlines():
        s = raw_ln.strip()
        m_sec = re.match(r"^(?:noncomputable\s+)?section(?:\s+([A-Za-z0-9_.]+))?\s*$", s)
        if m_sec:
            scope_stack.append(("section", m_sec.group(1)))
            continue
        m_ns = re.match(r"^namespace\s+([A-Za-z0-9_.]+)", s)
        if m_ns:
            scope_stack.append(("namespace", m_ns.group(1)))
            continue
        m_end = re.match(r"^end(?:\s+([A-Za-z0-9_.]+))?\s*$", s)
        if m_end and scope_stack:
            target = m_end.group(1)
            if target is None:
                scope_stack.pop()
            else:
                for idx_s in range(len(scope_stack) - 1, -1, -1):
                    if scope_stack[idx_s][1] == target:
                        scope_stack = scope_stack[:idx_s]
                        break
    parts = [
        f"-- StructLean Isolated Challenge: {theorem['id']} ({theorem['discipline']} / {theorem['difficulty']})",
        prefix,
        "",
        decl_block,
    ]
    for _kind, scope_name in reversed(scope_stack):
        parts.append("")
        parts.append(f"end {scope_name}" if scope_name else "end")
    if include_axiom_check:
        parts.append("")
        parts.append(f"#print axioms {full_name}")
    return "\n".join(parts).rstrip() + "\n"


def check_proof_anticheat(proof_body: str, theorem: dict[str, Any]) -> list[str]:
    """Static anti-cheat inspection of a candidate proof body before compilation."""
    reasons: list[str] = []
    if not proof_body or not proof_body.strip():
        return ["empty_proof"]

    stripped = strip_lean_comments_preserve_lines(proof_body)
    for label, pat in FORBIDDEN_PROOF_PATTERNS:
        if pat.search(stripped):
            reasons.append(f"forbidden_token:{label}")

    # Disallow smuggling in the ground-truth library/module via `import`
    if re.search(r"(?m)^\s*import\s+", stripped):
        reasons.append("forbidden_import_in_proof")

    # Disallow self-recursion or referencing the target theorem's own qualified name
    # (note: recursive induction on the theorem's own short name is valid in Lean,
    #  only referencing external ground-truth module namespace is checked via leak-free prefix)
    return reasons


def parse_print_axioms_output(
    lean_output: str,
    expected_theorem: str,
    allowed_axioms: list[str] | None = None,
) -> tuple[bool, list[str], str]:
    """Parse Lean 4 `#print axioms` output and verify strict compliance.

    Returns `(axioms_ok, reported_axioms, diagnostic_reason)`.
    """
    allowed = set(allowed_axioms or ALLOWED_AXIOMS)
    matches: list[list[str]] = []
    esc = re.escape(expected_theorem)

    # Pattern 1: `'Foo.bar' does not depend on any axioms`
    for _m in re.finditer(rf"'{esc}'\s+does not depend on any axioms", lean_output):
        matches.append([])
    # Pattern 2: `'Foo.bar' depends on axioms: [propext,\n Classical.choice,\n Quot.sound]`
    # Note: Lean 4 line-wraps the axiom list when the theorem name is long.
    for m in re.finditer(rf"'{esc}'\s+depends on axioms:\s*\[([^\]]*)\]", lean_output, flags=re.DOTALL):
        matches.append(sorted(a.strip() for a in m.group(1).split(",") if a.strip()))

    if not matches:
        return False, [], "missing_axiom_report"
    if len(matches) > 1:
        return False, matches[-1], "multiple_axiom_reports"

    reported = matches[-1]
    disallowed = sorted(set(reported) - allowed)
    if disallowed:
        return False, reported, f"disallowed_axioms:{','.join(disallowed)}"

    return True, reported, "ok"


def estimate_pass_at_k(n: int, c: int, k: int) -> float:
    """Exact unbiased pass@k estimator from Chen et al. (2021):
      1 - C(n - c, k) / C(n, k)   (returns 1.0 if n - c < k; 0.0 if n < k).
    """
    if k <= 0:
        raise ValueError("k must be positive")
    if n < k:
        return 0.0
    if n - c < k:
        return 1.0
    return 1.0 - (math.comb(n - c, k) / math.comb(n, k))


def score_evaluation_results(
    results: list[dict[str, Any]],
    k_values: list[int],
) -> dict[str, Any]:
    """Aggregate pass@k scores overall and grouped by discipline, difficulty, and paper."""
    by_task: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in results:
        by_task[r["id"]].append(r)

    def summarize_group(task_ids: list[str]) -> dict[str, Any]:
        total_tasks = len(task_ids)
        total_attempts = sum(len(by_task[tid]) for tid in task_ids)
        solved_any = sum(
            1 for tid in task_ids if any(att["passed"] for att in by_task[tid])
        )
        pass_at_k: dict[str, float | None] = {}
        for k in k_values:
            eligible = [tid for tid in task_ids if len(by_task[tid]) >= k]
            if not eligible:
                pass_at_k[f"pass@{k}"] = None
            else:
                vals = [
                    estimate_pass_at_k(
                        len(by_task[tid]),
                        sum(1 for a in by_task[tid] if a["passed"]),
                        k,
                    )
                    for tid in eligible
                ]
                pass_at_k[f"pass@{k}"] = round(sum(vals) / len(vals), 4)
        return {
            "tasks": total_tasks,
            "attempts": total_attempts,
            "solved_any": solved_any,
            "solve_rate_any": round(solved_any / total_tasks, 4) if total_tasks else 0.0,
            **pass_at_k,
        }

    all_tids = sorted(by_task.keys())
    by_discipline: dict[str, list[str]] = defaultdict(list)
    by_difficulty: dict[str, list[str]] = defaultdict(list)
    by_paper: dict[str, list[str]] = defaultdict(list)

    for tid in all_tids:
        meta = by_task[tid][0]
        by_discipline[meta["discipline"]].append(tid)
        by_difficulty[meta["difficulty"]].append(tid)
        by_paper[meta["paper"]].append(tid)

    return {
        "overall": summarize_group(all_tids),
        "by_difficulty": {
            d: summarize_group(by_difficulty[d])
            for d in DIFFICULTY_ORDER
            if d in by_difficulty
        },
        "by_discipline": {
            disc: summarize_group(by_discipline[disc])
            for disc in sorted(by_discipline.keys())
        },
        "by_paper": {
            p: summarize_group(by_paper[p])
            for p in sorted(by_paper.keys())
        },
    }


def verify_candidate_proof(
    repo_root: Path,
    theorem: dict[str, Any],
    proof_body: str,
    timeout_sec: int = 120,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Compile and axiom-audit a single candidate proof in an isolated temp Lean file."""
    t0 = time.monotonic()
    anticheat_issues = check_proof_anticheat(proof_body, theorem)
    if anticheat_issues:
        return {
            "id": theorem["id"],
            "full_name": theorem["full_name"],
            "paper": theorem["paper"],
            "discipline": theorem["discipline"],
            "difficulty": theorem["difficulty"],
            "passed": False,
            "status": "rejected_anticheat",
            "reasons": anticheat_issues,
            "axioms": [],
            "elapsed_sec": round(time.monotonic() - t0, 3),
        }

    lean_code = build_challenge_source(
        repo_root=repo_root,
        theorem=theorem,
        proof_body=proof_body,
        context_mode="prefix",
        include_axiom_check=True,
    )

    if dry_run:
        return {
            "id": theorem["id"],
            "full_name": theorem["full_name"],
            "paper": theorem["paper"],
            "discipline": theorem["discipline"],
            "difficulty": theorem["difficulty"],
            "passed": False,
            "status": "dry_run_synthesized",
            "reasons": ["dry_run_skipped_lean_compile"],
            "axioms": [],
            "challenge_bytes": len(lean_code.encode("utf-8")),
            "elapsed_sec": round(time.monotonic() - t0, 3),
        }

    # Verify `.lake` exists before invoking `lake env lean`
    if not (repo_root / ".lake").exists():
        return {
            "id": theorem["id"],
            "full_name": theorem["full_name"],
            "paper": theorem["paper"],
            "discipline": theorem["discipline"],
            "difficulty": theorem["difficulty"],
            "passed": False,
            "status": "environment_not_built",
            "reasons": [
                "`.lake` build cache not found in repo root; run `lake build` before live evaluation."
            ],
            "axioms": [],
            "elapsed_sec": round(time.monotonic() - t0, 3),
        }

    env = os.environ.copy()
    elan_bin = str(Path.home() / ".elan" / "bin")
    if elan_bin not in env.get("PATH", ""):
        env["PATH"] = f"{elan_bin}:{env.get('PATH', '')}"

    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".lean", prefix="structlean_eval_", delete=False, encoding="utf-8"
    ) as tf:
        tf.write(lean_code)
        tmp_path = Path(tf.name)

    try:
        proc = subprocess.run(
            ["lake", "env", "lean", str(tmp_path)],
            cwd=str(repo_root),
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
        )
        combined_out = (proc.stdout or "") + "\n" + (proc.stderr or "")
        if proc.returncode != 0:
            err_lines = [l.strip() for l in combined_out.splitlines() if "error:" in l][:5]
            return {
                "id": theorem["id"],
                "full_name": theorem["full_name"],
                "paper": theorem["paper"],
                "discipline": theorem["discipline"],
                "difficulty": theorem["difficulty"],
                "passed": False,
                "status": "compile_error",
                "reasons": err_lines or [f"lean_exit_code:{proc.returncode}"],
                "axioms": [],
                "elapsed_sec": round(time.monotonic() - t0, 3),
            }

        axioms_ok, reported_axioms, reason = parse_print_axioms_output(
            combined_out, theorem["full_name"], theorem.get("allowed_axioms", ALLOWED_AXIOMS)
        )
        return {
            "id": theorem["id"],
            "full_name": theorem["full_name"],
            "paper": theorem["paper"],
            "discipline": theorem["discipline"],
            "difficulty": theorem["difficulty"],
            "passed": axioms_ok,
            "status": "passed" if axioms_ok else "axiom_violation",
            "reasons": [] if axioms_ok else [reason],
            "axioms": reported_axioms,
            "elapsed_sec": round(time.monotonic() - t0, 3),
        }
    except subprocess.TimeoutExpired:
        return {
            "id": theorem["id"],
            "full_name": theorem["full_name"],
            "paper": theorem["paper"],
            "discipline": theorem["discipline"],
            "difficulty": theorem["difficulty"],
            "passed": False,
            "status": "timeout",
            "reasons": [f"timeout_after_{timeout_sec}s"],
            "axioms": [],
            "elapsed_sec": round(time.monotonic() - t0, 3),
        }
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass


def load_submissions(sub_path: Path) -> list[dict[str, Any]]:
    """Load candidate proof attempts from `.jsonl` or `.json` submission files."""
    text = sub_path.read_text(encoding="utf-8").strip()
    if not text:
        return []
    if text.startswith("["):
        data = json.loads(text)
        if not isinstance(data, list):
            raise ValueError("JSON submission file must contain a list of attempt objects.")
        return data
    items: list[dict[str, Any]] = []
    for lineno, line in enumerate(text.splitlines(), 1):
        s = line.strip()
        if not s:
            continue
        try:
            obj = json.loads(s)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid JSON on line {lineno} of {sub_path}: {exc}") from exc
        items.append(obj)
    return items


def run_self_test(repo_root: Path, benchmark_path: Path) -> int:
    """Comprehensive integrity self-test for StructLean benchmark & harness."""
    errors: list[str] = []

    print("=== StructLean Evaluation Harness Self-Test ===")

    # 1. Load & validate top-level schema
    try:
        dataset = load_benchmark(benchmark_path)
    except Exception as exc:
        print(f"FAIL [schema]: could not load {benchmark_path}: {exc}")
        return 1

    missing_top = REQUIRED_TOP_KEYS - set(dataset.keys())
    if missing_top:
        errors.append(f"Missing top-level benchmark.json keys: {sorted(missing_top)}")

    if dataset.get("allowed_axioms") != ALLOWED_AXIOMS:
        errors.append(
            f"Top-level allowed_axioms mismatch: got {dataset.get('allowed_axioms')}, expected {ALLOWED_AXIOMS}"
        )

    theorems = dataset.get("theorems", [])
    libraries = dataset.get("libraries", [])
    stats = dataset.get("stats", {})

    if not isinstance(theorems, list) or not theorems:
        errors.append("`theorems` must be a non-empty list.")
    if stats.get("audited_theorems_count") != len(theorems):
        errors.append(
            f"stats.audited_theorems_count ({stats.get('audited_theorems_count')}) != len(theorems) ({len(theorems)})"
        )
    if stats.get("missing_declarations_count") != 0:
        errors.append(f"stats.missing_declarations_count is non-zero: {stats.get('missing_declarations_count')}")
    if not stats.get("static_audit", {}).get("passed", False):
        errors.append("stats.static_audit.passed is not True.")
    for k in ("sorry_count", "admit_count", "custom_axiom_count", "extern_count", "implemented_by_count"):
        if stats.get("static_audit", {}).get(k, -1) != 0:
            errors.append(f"stats.static_audit.{k} != 0")

    print(f"  [1/6] Top-level schema & static audit metadata: {len(theorems)} theorems, {len(libraries)} libraries")

    # 2. Per-theorem schema, uniqueness, delimiter balance, and source-line verification
    seen_ids: set[str] = set()
    seen_full_names: set[str] = set()
    file_cache: dict[str, list[str]] = {}

    for idx, r in enumerate(theorems):
        missing_k = REQUIRED_THEOREM_KEYS - set(r.keys())
        if missing_k:
            errors.append(f"Theorem #{idx} ({r.get('id')}) missing keys: {sorted(missing_k)}")
            continue

        tid = r["id"]
        fname = r["full_name"]
        if tid in seen_ids:
            errors.append(f"Duplicate theorem id: {tid}")
        seen_ids.add(tid)
        if fname in seen_full_names:
            errors.append(f"Duplicate full_name: {fname}")
        seen_full_names.add(fname)

        if r["difficulty"] not in DIFFICULTY_ORDER:
            errors.append(f"Invalid difficulty `{r['difficulty']}` for {tid}")
        if r["allowed_axioms"] != ALLOWED_AXIOMS:
            errors.append(f"Invalid allowed_axioms for {tid}: {r['allowed_axioms']}")
        if not isinstance(r["proof_lines"], int) or r["proof_lines"] < 1:
            errors.append(f"Invalid proof_lines for {tid}: {r['proof_lines']}")
        if not r["statement_stub"].rstrip().endswith(":= by\n  sorry"):
            errors.append(f"statement_stub for {tid} does not end with `:= by\\n  sorry`")

        sig = r.get("signature", "")
        for op, cl in [("(", ")"), ("[", "]"), ("{", "}"), ("⟨", "⟩")]:
            if sig.count(op) != sig.count(cl):
                errors.append(f"Unbalanced `{op}{cl}` in signature of {tid}")

        # Verify file exists and line points to declaration containing short_name
        rel_file = r["file"]
        src_path = repo_root / rel_file
        if not src_path.exists():
            errors.append(f"Source file not found for {tid}: {rel_file}")
            continue
        if rel_file not in file_cache:
            file_cache[rel_file] = src_path.read_text(encoding="utf-8").splitlines()
        flines = file_cache[rel_file]
        lno = int(r["line"])
        if lno < 1 or lno > len(flines):
            errors.append(f"Line {lno} out of bounds in {rel_file} for {tid}")
        else:
            short_name = r.get("short_name") or fname.split(".")[-1]
            if short_name not in flines[lno - 1]:
                errors.append(
                    f"Line {lno} of {rel_file} does not declare `{short_name}`: `{flines[lno - 1].strip()}`"
                )

    print(f"  [2/6] Per-theorem schema, uniqueness & source-line check: {len(seen_ids)} unique IDs verified")

    # 3. 100% alignment with all check-axioms.sh scripts
    scripts = discover_check_axioms_scripts(repo_root)
    script_theorems: list[str] = []
    for sp in scripts:
        meta = parse_check_axioms_script(repo_root, sp)
        script_theorems.extend(meta["audited_theorems"])

    if len(scripts) != len(libraries):
        errors.append(
            f"Discovered {len(scripts)} check-axioms.sh scripts, but benchmark.json lists {len(libraries)} libraries"
        )
    script_set = set(script_theorems)
    if script_set != seen_full_names:
        only_in_scripts = sorted(script_set - seen_full_names)
        only_in_json = sorted(seen_full_names - script_set)
        if only_in_scripts:
            errors.append(f"Theorems in check-axioms.sh missing from benchmark.json: {only_in_scripts[:10]}")
        if only_in_json:
            errors.append(f"Theorems in benchmark.json not in check-axioms.sh: {only_in_json[:10]}")
    if len(script_theorems) != len(theorems):
        errors.append(
            f"Count mismatch: check-axioms.sh scripts list {len(script_theorems)} theorems vs {len(theorems)} in benchmark.json"
        )

    print(
        f"  [3/6] 100% check-axioms.sh alignment: {len(scripts)} scripts, "
        f"{len(script_theorems)}/{len(theorems)} audited theorems matched"
    )

    # 4. Leak-free challenge synthesis check across every discipline
    disciplines_seen: set[str] = set()
    synthesized_count = 0
    for r in theorems:
        if r["discipline"] not in disciplines_seen:
            disciplines_seen.add(r["discipline"])
            challenge = build_challenge_source(
                repo_root, r, proof_body=None, context_mode="prefix", include_axiom_check=True
            )
            if ":= by\n  sorry" not in challenge:
                errors.append(f"Synthesized challenge for {r['id']} missing `:= by\\n  sorry`")
            if f"#print axioms {r['full_name']}" not in challenge:
                errors.append(f"Synthesized challenge for {r['id']} missing `#print axioms` footer")
            # Ensure target theorem does NOT appear twice (i.e. ground truth leaked before stub)
            decl_pat = re.compile(
                r"(?m)^\s*(?:@\[[^\]]+\]\s*)*(?:(?:private|protected|noncomputable)\s+)*(?:theorem|lemma)\s+"
                + re.escape(r["short_name"])
                + r"\b"
            )
            matches = decl_pat.findall(challenge)
            if len(matches) != 1:
                errors.append(
                    f"Leak check failed for {r['id']}: expected 1 declaration of `{r['short_name']}`, found {len(matches)}"
                )
            synthesized_count += 1

    print(
        f"  [4/6] Leak-free challenge synthesis verified across all {synthesized_count} disciplines"
    )

    # 5. Anti-cheat, axiom-output parser, and pass@k math verification
    sample_thm = theorems[0]
    for bad_proof, expected_tag in [
        ("sorry", "forbidden_token:sorry"),
        ("exact admit", "forbidden_token:admit"),
        ("axiom cheat : False\nexact cheat.elim", "forbidden_token:custom_axiom"),
        ("native_decide", "forbidden_token:native_decide"),
        ("import FrictionalDuality\nexact foo", "forbidden_import_in_proof"),
    ]:
        issues = check_proof_anticheat(bad_proof, sample_thm)
        if expected_tag not in issues:
            errors.append(f"Anti-cheat failed to catch `{expected_tag}` in `{bad_proof}` (got {issues})")

    # Verify comment containing word `sorry` does NOT trigger false positive
    clean_with_comment = "-- avoid sorry here\nring"
    if check_proof_anticheat(clean_with_comment, sample_thm):
        errors.append("Anti-cheat false positive on commented word `sorry`")

    # Verify axiom parser
    ok1, ax1, _ = parse_print_axioms_output(
        "'Foo.bar' depends on axioms: [propext, Classical.choice, Quot.sound]", "Foo.bar"
    )
    ok2, ax2, _ = parse_print_axioms_output(
        "'Foo.bar' does not depend on any axioms", "Foo.bar"
    )
    ok3, ax3, r3 = parse_print_axioms_output(
        "'Foo.bar' depends on axioms: [propext, sorryAx]", "Foo.bar"
    )
    ok4, ax4, r4 = parse_print_axioms_output(
        "'Foo.bar' depends on axioms: [propext, Lean.ofReduceBool]", "Foo.bar"
    )
    if not (ok1 and ax1 == ALLOWED_AXIOMS and ok2 and ax2 == [] and not ok3 and not ok4):
        errors.append(f"Axiom parser check failed: {(ok1, ax1, ok2, ax2, ok3, r3, ok4, r4)}")

    # Verify pass@k exact combinatorial estimator
    assert abs(estimate_pass_at_k(10, 0, 1) - 0.0) < 1e-12
    assert abs(estimate_pass_at_k(10, 10, 1) - 1.0) < 1e-12
    assert abs(estimate_pass_at_k(10, 5, 1) - 0.5) < 1e-12
    assert abs(estimate_pass_at_k(4, 1, 2) - 0.5) < 1e-12  # 1 - C(3,2)/C(4,2) = 1 - 3/6 = 0.5

    print("  [5/6] Anti-cheat guards, axiom-report parser, and unbiased pass@k estimator verified")

    # 6. Verify THEOREM_CATALOG.md consistency
    catalog_path = benchmark_path.parent / "THEOREM_CATALOG.md"
    if not catalog_path.exists():
        errors.append(f"Missing catalog file: {catalog_path}")
    else:
        cat_text = catalog_path.read_text(encoding="utf-8")
        if f"| **{len(theorems)}** |" not in cat_text:
            errors.append(
                f"THEOREM_CATALOG.md does not report total audited count `{len(theorems)}`"
            )

    print("  [6/6] THEOREM_CATALOG.md alignment verified")

    if errors:
        print(f"\nFAIL: StructLean self-test found {len(errors)} error(s):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(
        f"\nPASS: StructLean self-test passed all 6 check suites "
        f"({len(libraries)} libraries, {len(theorems)}/{len(theorems)} theorems, "
        f"0 duplicate IDs, 100% check-axioms.sh alignment, 0 static violations)."
    )
    return 0


def cmd_generate(args: argparse.Namespace, repo_root: Path, dataset: dict[str, Any]) -> int:
    selected = filter_theorems(
        dataset["theorems"],
        disciplines=args.discipline,
        difficulties=args.difficulty,
        papers=args.paper,
        libraries=args.library,
        ids=args.id,
        limit=args.limit,
        seed=args.seed,
    )
    out_dir: Path = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    manifest: list[dict[str, Any]] = []
    for r in selected:
        safe_name = re.sub(r"[^A-Za-z0-9_.-]+", "__", r["id"]) + ".lean"
        out_file = out_dir / safe_name
        src = build_challenge_source(
            repo_root=repo_root,
            theorem=r,
            proof_body=None,
            context_mode=args.context_mode,
            include_axiom_check=args.include_axiom_check,
        )
        out_file.write_text(src, encoding="utf-8")
        manifest.append(
            {
                "id": r["id"],
                "full_name": r["full_name"],
                "paper": r["paper"],
                "discipline": r["discipline"],
                "difficulty": r["difficulty"],
                "challenge_file": str(out_file),
            }
        )

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(selected)} isolated StructLean challenge file(s) in {out_dir}")
    print(f"Manifest written to {manifest_path}")
    return 0


def cmd_evaluate(args: argparse.Namespace, repo_root: Path, dataset: dict[str, Any]) -> int:
    by_id = {r["id"]: r for r in dataset["theorems"]}
    by_full = {r["full_name"]: r for r in dataset["theorems"]}

    attempts = load_submissions(args.submissions)
    if not attempts:
        print("No candidate attempts found in submission file.")
        return 1

    k_values = sorted({int(x.strip()) for x in args.k.split(",") if x.strip()})
    results: list[dict[str, Any]] = []

    for idx, item in enumerate(attempts, 1):
        key = item.get("id") or item.get("full_name")
        thm = by_id.get(key) or by_full.get(key)
        if thm is None:
            print(f"WARNING: skipping unknown theorem key on item #{idx}: {key}", file=sys.stderr)
            continue
        proof_body = item.get("proof", "")
        res = verify_candidate_proof(
            repo_root=repo_root,
            theorem=thm,
            proof_body=proof_body,
            timeout_sec=args.timeout,
            dry_run=args.dry_run,
        )
        res["sample_id"] = item.get("sample_id", idx)
        results.append(res)

    summary = score_evaluation_results(results, k_values)
    report = {
        "benchmark": dataset["benchmark_name"],
        "schema_version": dataset["schema_version"],
        "lean_toolchain": dataset["lean_toolchain"],
        "dry_run": args.dry_run,
        "k_values": k_values,
        "summary": summary,
        "results": results,
    }

    if args.report_json:
        args.report_json.parent.mkdir(parents=True, exist_ok=True)
        args.report_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    ov = summary["overall"]
    print("=== StructLean Evaluation Report ===")
    print(
        f"Overall: {ov['solved_any']}/{ov['tasks']} tasks solved "
        f"({100 * ov['solve_rate_any']:.1f}% across {ov['attempts']} attempts)"
    )
    for k in k_values:
        val = ov.get(f"pass@{k}")
        val_str = f"{100 * val:.2f}%" if val is not None else "n/a"
        print(f"  pass@{k}: {val_str}")

    print("\nBy Difficulty:")
    for d, row in summary["by_difficulty"].items():
        p1 = row.get(f"pass@{k_values[0]}")
        p1_str = f"{100 * p1:.1f}%" if p1 is not None else "n/a"
        print(f"  {d:14s}: {row['solved_any']:3d}/{row['tasks']:3d} | pass@{k_values[0]}={p1_str}")

    print("\nBy Discipline:")
    for disc, row in summary["by_discipline"].items():
        p1 = row.get(f"pass@{k_values[0]}")
        p1_str = f"{100 * p1:.1f}%" if p1 is not None else "n/a"
        print(f"  {disc:24s}: {row['solved_any']:3d}/{row['tasks']:3d} | pass@{k_values[0]}={p1_str}")

    if args.report_json:
        print(f"\nDetailed JSON report written to {args.report_json}")
    return 0


def cmd_stats(dataset: dict[str, Any]) -> int:
    st = dataset["stats"]
    print(f"StructLean v{dataset['schema_version']} ({dataset['lean_toolchain']})")
    print(
        f"Libraries: {st['libraries_count']} | Audited Theorems: {st['audited_theorems_count']} | "
        f"Total LOC: {st['total_lean_lines']:,}"
    )
    print(f"Difficulty: {st['by_difficulty']}")
    print("Disciplines:")
    for disc, cnt in st["by_discipline"].items():
        print(f"  {disc:24s}: {cnt}")
    return 0


def build_arg_parser() -> argparse.ArgumentParser:
    default_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(
        description="StructLean AI Theorem-Prover Evaluation Harness & Self-Test CLI."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=default_root,
        help="Path to repository root (default: auto-detected).",
    )
    parser.add_argument(
        "--benchmark",
        type=Path,
        default=None,
        help="Path to structlean/benchmark.json (default: <repo-root>/structlean/benchmark.json).",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run full benchmark integrity, check-axioms.sh alignment, and harness self-test.",
    )

    sub = parser.add_subparsers(dest="command")

    # generate subcommand
    p_gen = sub.add_parser("generate", help="Generate isolated standalone Lean 4 challenge files.")
    p_gen.add_argument("--out-dir", type=Path, required=True, help="Output directory for challenge `.lean` files.")
    p_gen.add_argument("--discipline", action="append", help="Filter by discipline tag (repeatable/comma-separated).")
    p_gen.add_argument("--difficulty", action="append", help="Filter by difficulty tier (elementary,intermediate,advanced,landmark).")
    p_gen.add_argument("--paper", action="append", help="Filter by paper label (e.g., 'Paper IV', 'Safe Zones').")
    p_gen.add_argument("--library", action="append", help="Filter by Lean library name.")
    p_gen.add_argument("--id", action="append", help="Filter by exact theorem ID or full_name.")
    p_gen.add_argument("--limit", type=int, default=None, help="Sample at most N theorems.")
    p_gen.add_argument("--seed", type=int, default=42, help="Random seed when using --limit.")
    p_gen.add_argument(
        "--context-mode",
        choices=["prefix", "stub-only"],
        default="prefix",
        help="Challenge context format: leak-free `prefix` (compilable) or minimal `stub-only`.",
    )
    p_gen.add_argument(
        "--include-axiom-check",
        action="store_true",
        help="Append `#print axioms <full_name>` at the end of each challenge file.",
    )

    # evaluate subcommand
    p_eval = sub.add_parser("evaluate", help="Compile, axiom-audit, and score candidate proofs (pass@k).")
    p_eval.add_argument("--submissions", type=Path, required=True, help="Path to JSONL or JSON file of candidate proofs.")
    p_eval.add_argument("--k", type=str, default="1,4,8", help="Comma-separated k values for pass@k (default: 1,4,8).")
    p_eval.add_argument("--timeout", type=int, default=120, help="Per-proof Lean compilation timeout in seconds.")
    p_eval.add_argument("--dry-run", action="store_true", help="Synthesize & anti-cheat check without running Lean.")
    p_eval.add_argument("--report-json", type=Path, default=None, help="Optional path to write full JSON evaluation report.")

    # stats subcommand
    sub.add_parser("stats", help="Print StructLean benchmark statistics.")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    repo_root = args.repo_root.resolve()
    benchmark_path = (args.benchmark or (repo_root / "structlean" / "benchmark.json")).resolve()

    if args.self_test:
        return run_self_test(repo_root, benchmark_path)

    if args.command == "generate":
        dataset = load_benchmark(benchmark_path)
        return cmd_generate(args, repo_root, dataset)

    if args.command == "evaluate":
        dataset = load_benchmark(benchmark_path)
        return cmd_evaluate(args, repo_root, dataset)

    if args.command == "stats":
        dataset = load_benchmark(benchmark_path)
        return cmd_stats(dataset)

    parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
