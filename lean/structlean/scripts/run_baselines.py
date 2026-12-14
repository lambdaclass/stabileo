#!/usr/bin/env python3
"""Run Empirical Automated-Tactic & Frontier-LLM Baselines on StructLean-Hard.

Positive Control (`ground_truth_replay`):
  Replays ALL 73 ground-truth proofs in `structlean/hard_benchmark.json` through
  `extract_lean_proof_body` + `eval_harness.verify_candidate_proof` (including
  multi-step proofs with nested `have ... := by` blocks) under the same timeout
  as the baselines, verifying 73/73 PASS with zero harness artifacts.

Baseline 1 (`tactics`):
  Evaluates standard Lean 4 / Mathlib one-shot tactics (`rfl`, `assumption`,
  `simp_all`, `ring`, `norm_num`, `omega`, `positivity`, `linarith`, `nlinarith`,
  `field_simp`, `aesop`) where EVERY tactic is guarded by `(...; done)` inside
  `all_goals first | ...` so partial progress never blocks later tactics, across
  all 73 `StructLean-Hard` theorems (120s timeout, recording per-row reasons).

Baseline 2 (`llm`):
  Evaluates an isolated zero-tool frontier LLM (`claude -p --tools ""`, `cwd=/tmp`,
  prompt containing ONLY the preceding Lean file prefix up to 600 lines and the
  target `sorry` stub, 180s timeout) on a stratified 16-theorem slice of
  `StructLean-Hard` (2 hard theorems from each of the 8 retained libraries),
  verified through `eval_harness.verify_candidate_proof` (`lake env lean` + `#print axioms`).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import re
import subprocess
import sys
import textwrap
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
STRUCTLEAN_DIR = REPO_ROOT / "structlean"
BASELINES_DIR = STRUCTLEAN_DIR / "baselines"
BASELINES_DIR.mkdir(parents=True, exist_ok=True)

if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from eval_harness import build_challenge_source, load_benchmark, verify_candidate_proof  # noqa: E402

# Every branch inside `first` is strictly guarded by `; done` so partial progress
# (e.g., `simp_all` simplifying a hypothesis without closing the goal) NEVER prevents
# subsequent tactics (`ring`, `linarith`, `nlinarith`, `aesop`, etc.) from firing.
TACTIC_NAMES = [
    "rfl",
    "assumption",
    "simp_all",
    "ring",
    "norm_num",
    "omega",
    "positivity",
    "linarith",
    "nlinarith",
    "field_simp",
    "aesop",
]

AUTO_COMBO_BODY = (
    "intros; all_goals first "
    "| (rfl; done) "
    "| (assumption; done) "
    "| (simp_all; done) "
    "| (ring; done) "
    "| (norm_num; done) "
    "| (omega; done) "
    "| (positivity; done) "
    "| (linarith; done) "
    "| (nlinarith; done) "
    "| (field_simp; done) "
    "| (aesop; done)"
)


def extract_lean_proof_body(raw_response: str) -> str:
    """Extract Lean tactic proof body (without leading `theorem ... := by` or `by`),
    preserving relative indentation and NEVER truncating inner `have ... := by` blocks!"""
    m = re.search(r"```(?:lean4?|)\s*\n(.*?)```", raw_response, flags=re.DOTALL)
    body = m.group(1).strip("\n") if m else raw_response.strip()

    # Only strip a declaration header if the snippet actually STARTS with `theorem`/`lemma`
    m_decl = re.match(
        r"^\s*(?:private\s+|protected\s+)?(?:theorem|lemma)\b.*?:=\s*by\b[ \t]*\n?",
        body,
        flags=re.DOTALL,
    )
    if m_decl:
        body = body[m_decl.end():]
    else:
        # Strip a single leading `:= by` or `by` token ONLY at the very start of the block
        body = re.sub(r"^\s*(?::=\s*)?by\b[ \t]*\n?", "", body, count=1)

    return textwrap.dedent(body).strip("\n")


def _extract_gt_proof(thm: dict[str, Any]) -> str:
    src_lines = (REPO_ROOT / thm["file"]).read_text(encoding="utf-8").splitlines()
    decl_txt = "\n".join(src_lines[thm["line"] - 1 : thm["end_line"]])
    # Route through extract_lean_proof_body so the extractor itself is positive-controlled
    # on real multi-step proofs containing nested `have ... := by`!
    return extract_lean_proof_body(f"```lean\n{decl_txt}\n```")


def _replay_one_gt(args: tuple[dict[str, Any], int]) -> dict[str, Any]:
    thm, timeout_s = args
    gt_body = _extract_gt_proof(thm)
    res = verify_candidate_proof(REPO_ROOT, thm, gt_body, timeout_sec=timeout_s)
    return {
        "id": thm["id"],
        "full_name": thm["full_name"],
        "passed": bool(res["passed"]),
        "status": res["status"],
        "reasons": res.get("reasons", [])[:2],
        "elapsed_sec": res.get("elapsed_sec", 0.0),
    }


def run_ground_truth_replay(hard_path: Path, workers: int = 4, timeout_s: int = 120) -> dict[str, Any]:
    """Positive control: replay ALL 73 ground-truth proofs through extract_lean_proof_body + eval_harness."""
    ds = load_benchmark(hard_path)
    thms = ds["theorems"]
    print(f"=== Positive Control: Ground-Truth Replay of all {len(thms)} StructLean-Hard theorems ({workers} workers, {timeout_s}s timeout) ===", flush=True)
    t0 = time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        rows = list(ex.map(_replay_one_gt, [(t, timeout_s) for t in thms]))
    passed = sum(1 for r in rows if r["passed"])
    failed = [r for r in rows if not r["passed"]]
    elapsed = round(time.monotonic() - t0, 1)
    print(f"Ground-truth positive control: {passed}/{len(thms)} PASS in {elapsed}s", flush=True)
    if failed:
        for f in failed[:5]:
            print(f"  GT FAIL: {f['full_name']} -> {f['status']} {f['reasons']}", flush=True)
        raise RuntimeError(f"Ground-truth positive control failed on {len(failed)}/{len(thms)} theorems!")
    return {"total": len(thms), "passed": passed, "elapsed_sec": elapsed}


def _eval_one_tactic_theorem(args: tuple[dict[str, Any], int]) -> dict[str, Any]:
    thm, timeout_s = args
    combo_res = verify_candidate_proof(
        REPO_ROOT,
        thm,
        AUTO_COMBO_BODY,
        timeout_sec=timeout_s,
    )
    return {
        "id": thm["id"],
        "full_name": thm["full_name"],
        "library": thm["library"],
        "discipline": thm["discipline"],
        "difficulty": thm["difficulty"],
        "proof_lines": thm["proof_lines"],
        "passed": bool(combo_res["passed"]),
        "status": combo_res["status"],
        "reasons": combo_res.get("reasons", [])[:2],
        "elapsed_sec": combo_res["elapsed_sec"],
    }


def run_tactic_baseline(
    hard_path: Path,
    workers: int = 4,
    timeout_s: int = 120,
    gt_summary: dict[str, Any] | None = None,
) -> dict[str, Any]:
    ds = load_benchmark(hard_path)
    thms = ds["theorems"]
    print(f"\n=== Baseline 1: Automated Lean 4 Tactic Suite (done-guarded) on {len(thms)} StructLean-Hard theorems ({workers} workers, {timeout_s}s timeout) ===", flush=True)
    t0 = time.monotonic()
    rows: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for idx, res in enumerate(ex.map(_eval_one_tactic_theorem, [(t, timeout_s) for t in thms]), 1):
            rows.append(res)
            tag = "PASS" if res["passed"] else res["status"].upper()
            print(f"  [{idx:2d}/{len(thms)}] {tag:13s} | {res['library']:19s} | {res['proof_lines']:3d}L | {res['elapsed_sec']:5.1f}s | {res['full_name']}", flush=True)

    passed = sum(1 for r in rows if r["passed"])
    by_lib: dict[str, dict[str, int]] = {}
    for r in rows:
        d = by_lib.setdefault(r["library"], {"total": 0, "passed": 0})
        d["total"] += 1
        if r["passed"]:
            d["passed"] += 1

    out = {
        "baseline": "lean4_automated_tactic_combo_done_guarded",
        "benchmark": "StructLean-Hard",
        "lean_toolchain": ds["lean_toolchain"],
        "context_mode": "prefix",
        "timeout_sec": timeout_s,
        "tactics_tested": TACTIC_NAMES,
        "tactic_expression": AUTO_COMBO_BODY,
        "ground_truth_positive_control": gt_summary or {},
        "total_theorems": len(thms),
        "passed_count": passed,
        "pass_at_1_pct": round(100.0 * passed / max(1, len(thms)), 2),
        "total_elapsed_sec": round(time.monotonic() - t0, 1),
        "by_library": dict(sorted(by_lib.items())),
        "results": rows,
    }
    out_path = BASELINES_DIR / f"tactic_baseline_hard{len(thms)}.json"
    out_path.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"Tactic baseline complete: {passed}/{len(thms)} ({out['pass_at_1_pct']}%) in {out['total_elapsed_sec']}s -> {out_path}", flush=True)
    return out


def select_stratified_slice(thms: list[dict[str, Any]], per_lib: int = 2) -> list[dict[str, Any]]:
    """Deterministic stratified slice: pick `per_lib` theorems per library (1 shortest-hard + 1 median-hard)."""
    by_lib: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for t in thms:
        by_lib[t["library"]].append(t)
    selected: list[dict[str, Any]] = []
    for lib in sorted(by_lib):
        items = sorted(by_lib[lib], key=lambda x: (x["proof_lines"], x["id"]))
        if len(items) <= per_lib:
            selected.extend(items)
        else:
            picks = [items[0], items[len(items) // 2]]
            selected.extend(picks[:per_lib])
    return selected


def _build_bounded_prompt_context(challenge: str, max_lines: int = 600) -> str:
    """Include full prefix when <= max_lines; otherwise retain all imports, structures,
    defs, and signatures from earlier lines plus the full trailing 350 lines."""
    lines = challenge.splitlines()
    if len(lines) <= max_lines:
        return challenge
    head_keep: list[str] = []
    tail_start = len(lines) - 350
    for ln in lines[:tail_start]:
        s = ln.lstrip()
        if s.startswith(("import ", "open ", "namespace ", "noncomputable", "section", "end", "structure ", "inductive ", "abbrev ", "def ", "theorem ", "lemma ")):
            head_keep.append(ln)
    return (
        "\n".join(head_keep)
        + "\n-- [... proof bodies of earlier lemmas omitted for prompt length; all preceding signatures shown above ...]\n"
        + "\n".join(lines[tail_start:])
    )


def _eval_one_llm_theorem(args: tuple[int, int, dict[str, Any], int, int]) -> dict[str, Any]:
    idx, total, thm, llm_timeout_s, lean_timeout_s = args
    challenge = build_challenge_source(REPO_ROOT, thm, proof_body=None, context_mode="prefix")
    context_snippet = _build_bounded_prompt_context(challenge, max_lines=600)

    prompt = (
        "You are solving a standalone Lean 4 (v4.34.1 + Mathlib) theorem proving challenge from StructLean-Hard.\n"
        "Rules:\n"
        "- Output ONLY a single fenced ```lean block containing ONLY the tactic proof body (the lines replacing `sorry` inside `:= by`).\n"
        "- Do NOT restate the theorem signature, imports, or `:= by`.\n"
        "- Do NOT use `sorry`, `admit`, `axiom`, `native_decide`, `unsafe`, or meta commands.\n\n"
        f"Target theorem: `{thm['full_name']}` ({thm['library']})\n\n"
        "```lean\n"
        f"{context_snippet}\n"
        "```\n"
    )

    ts = time.monotonic()
    try:
        proc = subprocess.run(
            ["claude", "-p", "--tools", "", "--no-session-persistence", "--", prompt],
            capture_output=True,
            text=True,
            timeout=llm_timeout_s,
            cwd="/tmp",  # Strictly outside repository!
        )
        llm_sec = round(time.monotonic() - ts, 2)
        raw = proc.stdout.strip()
        if proc.returncode != 0 or not raw:
            proof_body = "sorry"
            eval_res = {
                "passed": False,
                "status": "llm_error",
                "reasons": [f"claude_exit_{proc.returncode}: {proc.stderr[:200]}"],
                "axioms": [],
                "elapsed_sec": 0.0,
            }
        else:
            proof_body = extract_lean_proof_body(raw)
            eval_res = verify_candidate_proof(
                REPO_ROOT,
                thm,
                proof_body,
                timeout_sec=lean_timeout_s,
            )
    except subprocess.TimeoutExpired:
        llm_sec = float(llm_timeout_s)
        proof_body = ""
        eval_res = {
            "passed": False,
            "status": "llm_timeout",
            "reasons": [f"claude_timeout_{llm_timeout_s}s"],
            "axioms": [],
            "elapsed_sec": 0.0,
        }

    row = {
        "id": thm["id"],
        "full_name": thm["full_name"],
        "library": thm["library"],
        "discipline": thm["discipline"],
        "difficulty": thm["difficulty"],
        "ground_truth_proof_lines": thm["proof_lines"],
        "candidate_proof_lines": len(proof_body.splitlines()),
        "passed": bool(eval_res["passed"]),
        "status": eval_res["status"],
        "reasons": eval_res.get("reasons", [])[:2],
        "axioms": eval_res.get("axioms", []),
        "llm_sec": llm_sec,
        "lean_sec": eval_res.get("elapsed_sec", 0.0),
    }
    tag = "PASS" if row["passed"] else row["status"].upper()
    print(f"  [{idx:2d}/{total}] {tag:14s} | {thm['library']:19s} | gt={thm['proof_lines']:3d}L | "
          f"llm={llm_sec:5.1f}s lean={row['lean_sec']:4.1f}s | {thm['full_name']}", flush=True)
    return row


def run_llm_baseline(
    hard_path: Path,
    per_lib: int = 2,
    llm_timeout_s: int = 180,
    lean_timeout_s: int = 120,
    workers: int = 4,
) -> dict[str, Any]:
    ds = load_benchmark(hard_path)
    slice_thms = select_stratified_slice(ds["theorems"], per_lib=per_lib)
    print(f"\n=== Baseline 2: Frontier LLM pass@1 (claude -p, isolated zero-tool, {workers} workers, {llm_timeout_s}s timeout) on {len(slice_thms)} stratified StructLean-Hard theorems ===", flush=True)

    ver_proc = subprocess.run(["claude", "--version"], capture_output=True, text=True)
    claude_ver = ver_proc.stdout.strip() or "unknown"

    t0 = time.monotonic()
    tasks = [(idx, len(slice_thms), thm, llm_timeout_s, lean_timeout_s) for idx, thm in enumerate(slice_thms, 1)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        rows = list(ex.map(_eval_one_llm_theorem, tasks))

    passed = sum(1 for r in rows if r["passed"])
    completed = sum(1 for r in rows if r["status"] != "llm_timeout")
    timeouts = sum(1 for r in rows if r["status"] == "llm_timeout")
    by_lib: dict[str, dict[str, int]] = {}
    for r in rows:
        d = by_lib.setdefault(r["library"], {"total": 0, "passed": 0, "completed": 0})
        d["total"] += 1
        if r["passed"]:
            d["passed"] += 1
        if r["status"] != "llm_timeout":
            d["completed"] += 1

    out = {
        "baseline": "claude_cli_isolated_pass_at_1",
        "model_cli": claude_ver,
        "isolation": "zero_tools_cwd_tmp_prefix_600L",
        "llm_timeout_sec": llm_timeout_s,
        "lean_timeout_sec": lean_timeout_s,
        "benchmark": "StructLean-Hard (stratified 16-theorem slice, 2 per library)",
        "lean_toolchain": ds["lean_toolchain"],
        "total_theorems": len(slice_thms),
        "completed_attempts": completed,
        "timeout_count": timeouts,
        "passed_count": passed,
        "pass_at_1_pct": round(100.0 * passed / max(1, len(slice_thms)), 2),
        "pass_at_1_completed_pct": round(100.0 * passed / max(1, completed), 2),
        "total_elapsed_sec": round(time.monotonic() - t0, 1),
        "by_library": dict(sorted(by_lib.items())),
        "results": rows,
    }
    out_path = BASELINES_DIR / "llm_claude_pass1_slice16.json"
    out_path.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"LLM pass@1 baseline complete: {passed}/{len(slice_thms)} ({out['pass_at_1_pct']}%; {passed}/{completed} completed, {timeouts} timeouts) in {out['total_elapsed_sec']}s -> {out_path}", flush=True)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Run positive-controlled empirical baselines on StructLean-Hard.")
    parser.add_argument("--mode", choices=["all", "gt", "tactics", "llm"], default="all")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--llm-timeout", type=int, default=180)
    args = parser.parse_args()
    hard_path = STRUCTLEAN_DIR / "hard_benchmark.json"
    gt_summary: dict[str, Any] | None = None
    if args.mode in ("all", "gt", "tactics"):
        gt_summary = run_ground_truth_replay(hard_path, workers=args.workers, timeout_s=120)
    if args.mode in ("all", "tactics"):
        run_tactic_baseline(hard_path, workers=args.workers, timeout_s=120, gt_summary=gt_summary)
    if args.mode in ("all", "llm"):
        run_llm_baseline(hard_path, per_lib=2, llm_timeout_s=args.llm_timeout, lean_timeout_s=120, workers=args.workers)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
