"""Compiler-in-the-loop Autoresearch runner with live kill-switch, locking, and shared-run budget enforcement."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
import os
from pathlib import Path
import threading
import time
from typing import Callable
import uuid

from .config import RunConfig
from .ledger import ConsumptionEvent, StateStore, utc_now
from .providers import (
    AnthropicClient,
    CompletionResult,
    OpenAICompatClient,
    ProviderError,
    ToolLoopTurn,
    VastGPUManager,
    VastInstance,
    make_anthropic_client,
    make_openrouter_client,
)
from .verifier import OpenProblem, VerifyResult, extract_lean_candidate, verify_lean_candidate

SYSTEM_PROMPT = (
    "You are an expert Lean 4 (v4.34.1 + Mathlib) theorem prover for structural mechanics.\n"
    "Rules:\n"
    "1. Preserve every definition, structure, and the target theorem statement verbatim.\n"
    "2. Replace only `sorry` with a complete proof (helper lemmas above the target theorem are allowed).\n"
    "3. Never use `sorry`, `admit`, `axiom`, `constant`, `opaque`, `native_decide`, `unsafe`, "
    "`implemented_by`, `#eval`, `#print`, `macro`, `elab`, `notation`, `namespace`, `section`, or `variable`.\n"
    "4. Return a single ```lean ... ``` code block containing the full self-contained proof.\n"
    "5. No shell or external tools are available; keep thinking concise and write the complete ```lean ... ``` proof directly."
)

ANTHROPIC_TOOL_SYSTEM_PROMPT = (
    "You are an expert Lean 4 (v4.34.1 + Mathlib) theorem prover for structural mechanics.\n"
    "Use the `check_lean` tool iteratively until it returns PASS.\n"
    "Rules:\n"
    "1. Pass a complete self-contained Lean 4 source file (starting with `import Mathlib`) to `check_lean`.\n"
    "2. Preserve every helper definition/structure and the target theorem signature verbatim.\n"
    "3. Private helper lemmas above the target theorem are allowed.\n"
    "4. Never use `sorry`, `admit`, `axiom`, `constant`, `opaque`, `native_decide`, `unsafe`, "
    "`implemented_by`, `extern`, `#eval`, `#print`, `macro`, `elab`, `notation`, `namespace`, "
    "`section`, `variable`, `local`, or `scoped`.\n"
    "5. Only standard Lean axioms `{propext, Classical.choice, Quot.sound}` are allowed."
)


@dataclass
class RunOutcome:
    run_id: str
    problem_id: str
    proved: bool
    attempts: int
    stop_reason: str
    output_file: Path | None = None
    axioms: list[str] | None = None


def build_initial_messages(problem: OpenProblem) -> list[dict[str, str]]:
    user_prompt = (
        f"Prove {problem.problem_id}: {problem.title}\n"
        f"Difficulty: {problem.difficulty}\n\n"
        f"Target Lean 4 statement:\n```lean\n{problem.lean_block}\n```\n\n"
        "Return a complete ```lean ... ``` proof with zero `sorry`."
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


def build_repair_messages(
    problem: OpenProblem,
    previous_code: str,
    diagnostics: str,
    previous_status: str = "",
) -> list[dict[str, str]]:
    extra = ""
    if previous_status == "signature_rejected":
        extra = (
            "\nIMPORTANT: Your previous attempt modified the theorem signature or helper definitions. "
            f"Copy this exact Lean 4 block verbatim and replace ONLY `sorry`:\n```lean\n{problem.lean_block}\n```\n"
        )
    user_prompt = (
        f"Your previous Lean 4 proof attempt for {problem.problem_id} ({problem.theorem_name}) failed.\n\n"
        f"Previous attempt:\n```lean\n{previous_code}\n```\n\n"
        f"Lean 4 verifier diagnostics:\n```\n{diagnostics}\n```\n"
        f"{extra}\n"
        "Fix every error while keeping every helper definition and the exact theorem statement verbatim, "
        "with zero `sorry` and only standard axioms `[propext, Classical.choice, Quot.sound]`. "
        "Return one complete ```lean ... ``` code block."
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


_STATUS_REPAIR_RANK = {
    "lean_error": 0,
    "sorry_rejected": 1,
    "axiom_rejected": 2,
    "signature_rejected": 3,
}


def _diag_sort_key(status: str, diag: str) -> tuple[int, int]:
    return (_STATUS_REPAIR_RANK.get(status, 9), len(diag) if diag else 10**9)


def _write_proof_exclusive(out_dir: Path, base_stem: str, content: str) -> Path:
    """Create a verified Lean proof file without following symlinks or overwriting existing files."""
    if out_dir.is_symlink():
        raise OSError(f"Refusing to write proof into symlinked output directory: {out_dir}")
    out_dir.mkdir(parents=True, exist_ok=True)
    if out_dir.is_symlink():
        raise OSError(f"Refusing to write proof into symlinked output directory: {out_dir}")
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    for attempt in range(8):
        name = f"{base_stem}.lean" if attempt == 0 else f"{base_stem}_{uuid.uuid4().hex[:6]}.lean"
        target = out_dir / name
        try:
            fd = os.open(target, flags, 0o644)
        except FileExistsError:
            continue
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
        return target
    raise OSError(f"Unable to allocate unique proof output path in {out_dir}")


VerifyFn = Callable[[Path, OpenProblem, str, int], VerifyResult]


def _default_verify(lean_root: Path, problem: OpenProblem, candidate: str, timeout_s: int) -> VerifyResult:
    return verify_lean_candidate(lean_root, problem, candidate, timeout_s=timeout_s)


def _solve_one_problem(
    *,
    run_id: str,
    lean_root: Path,
    store: StateStore,
    problem: OpenProblem,
    cfg: RunConfig,
    client: OpenAICompatClient | AnthropicClient,
    gpu_instance: VastInstance | None,
    verify_fn: VerifyFn,
    monotonic_fn: Callable[[], float],
    provider_error_streak: list[int] | None = None,
    run_deadline_m: float | None = None,
) -> RunOutcome:
    attempts = 0
    attempts_lock = threading.Lock()
    proof_written = False
    streak = provider_error_streak if provider_error_streak is not None else [0]
    max_consecutive_provider_errors = max(8, cfg.samples_per_round * 2)
    prev_round_code = ""
    prev_round_diag = ""
    prev_round_status = ""

    def _run_one_sample(
        round_idx: int,
        sample_idx: int,
        seed_code: str,
        seed_diag: str,
        seed_status: str,
        round_stop: threading.Event,
    ) -> tuple[str, str, str, Path | None, list[str] | None]:
        nonlocal attempts, proof_written
        if round_stop.is_set():
            return ("skipped", "", "", None, None)

        with attempts_lock:
            if round_stop.is_set():
                return ("skipped", "", "", None, None)
            if gpu_instance is not None:
                gpu_instance.bill_elapsed(
                    store,
                    run_id=run_id,
                    problem_id=problem.problem_id,
                    model=cfg.effective_model,
                    status="gpu_tick",
                    note=f"before r{round_idx + 1}.s{sample_idx + 1}",
                    monotonic_fn=monotonic_fn,
                )
            ok_budget, stop_reason = store.check_budget(cfg.budget, run_id)
            if not ok_budget:
                round_stop.set()
                return ("budget_stop", "", stop_reason, None, None)
            if run_deadline_m is not None and monotonic_fn() >= run_deadline_m:
                round_stop.set()
                return (
                    "budget_stop",
                    "",
                    f"per-run GPU time cap reached (>= {cfg.budget.max_gpu_minutes_per_run:.1f}m)",
                    None,
                    None,
                )
            if attempts >= cfg.budget.max_attempts_per_problem:
                round_stop.set()
                return (
                    "max_attempts",
                    "",
                    f"max attempts reached ({cfg.budget.max_attempts_per_problem})",
                    None,
                    None,
                )
            attempts += 1

        t0 = monotonic_fn()
        if isinstance(client, AnthropicClient):
            prompt_msgs = (
                build_initial_messages(problem)
                if round_idx == 0 or not seed_diag
                else build_repair_messages(problem, seed_code, seed_diag, previous_status=seed_status)
            )
            user_prompt = (
                prompt_msgs[-1]["content"]
                + "\n\nVerify your proof by calling `check_lean` with the complete Lean 4 file."
            )
            print(
                f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} starting tool-loop proof with {cfg.effective_model} ...",
                flush=True,
            )
            proved_payload: list[tuple[str, str, Path | None, list[str] | None]] = []
            stop_override: list[tuple[str, str]] = []
            best_turn: list[tuple[tuple[int, int], str, str, str]] = []

            def _on_turn(turn: ToolLoopTurn) -> bool:
                nonlocal attempts, proof_written
                with attempts_lock:
                    streak[0] = 0
                store.append_event(
                    ConsumptionEvent(
                        timestamp=utc_now(),
                        run_id=run_id,
                        problem_id=problem.problem_id,
                        provider=cfg.preset.provider,
                        model=cfg.effective_model,
                        prompt_tokens=turn.prompt_tokens,
                        completion_tokens=turn.completion_tokens,
                        api_usd=round(turn.api_usd, 6),
                        status=turn.verify_status,
                        note=f"r{round_idx + 1}.s{sample_idx + 1}.t{turn.turn_index}",
                    )
                )
                dt_turn = monotonic_fn() - t0
                print(
                    f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1}.t{turn.turn_index} -> {turn.verify_status} "
                    f"(in={turn.prompt_tokens}, out={turn.completion_tokens}, usd=${turn.api_usd:.4f}, {dt_turn:.1f}s)",
                    flush=True,
                )
                if turn.verify_ok:
                    out_file: Path | None = None
                    with attempts_lock:
                        round_stop.set()
                        if not proof_written:
                            proof_written = True
                            out_dir = cfg.output_dir if cfg.output_dir is not None else (lean_root / "AutoresearchOut")
                            header = "" if "import Mathlib" in turn.candidate else "import Mathlib\n\n"
                            out_file = _write_proof_exclusive(
                                out_dir,
                                f"{problem.problem_id.replace('-', '_')}_{run_id}",
                                header + turn.candidate + "\n",
                            )
                    axioms = list(turn.axioms) if turn.axioms is not None else None
                    proved_payload.append((turn.candidate, turn.verify_diagnostics, out_file, axioms))
                    return False

                if turn.verify_diagnostics:
                    preview = " | ".join(line.strip() for line in turn.verify_diagnostics.splitlines()[:4] if line.strip())
                    print(f"[{problem.problem_id}]   diag: {preview[:260]}", flush=True)
                    rank = _diag_sort_key(turn.verify_status, turn.verify_diagnostics)
                    if not best_turn or rank < best_turn[0][0]:
                        best_turn[:] = [(rank, turn.verify_status, turn.candidate, turn.verify_diagnostics)]

                with attempts_lock:
                    if round_stop.is_set():
                        return False
                    ok_b, b_reason = store.check_budget(cfg.budget, run_id)
                    if not ok_b:
                        round_stop.set()
                        stop_override.append(("budget_stop", b_reason))
                        return False
                    if attempts >= cfg.budget.max_attempts_per_problem:
                        round_stop.set()
                        stop_override.append(
                            ("max_attempts", f"max attempts reached ({cfg.budget.max_attempts_per_problem})")
                        )
                        return False
                    attempts += 1
                return True

            try:
                client.prove_with_tool_loop(
                    system_prompt=ANTHROPIC_TOOL_SYSTEM_PROMPT,
                    user_prompt=user_prompt,
                    verify_candidate_fn=lambda cand: verify_fn(lean_root, problem, cand, cfg.lean_timeout_s),
                    extract_candidate_fn=extract_lean_candidate,
                    on_turn_fn=_on_turn,
                    max_turns=max(1, int(getattr(cfg.preset, "max_tool_turns", 12) or 12)),
                    max_tokens=cfg.preset.max_tokens,
                )
            except ProviderError as exc:
                dt = monotonic_fn() - t0
                with attempts_lock:
                    store.append_event(
                        ConsumptionEvent(
                            timestamp=utc_now(),
                            run_id=run_id,
                            problem_id=problem.problem_id,
                            provider=cfg.preset.provider,
                            model=cfg.effective_model,
                            status="provider_error",
                            note=f"r{round_idx + 1}.s{sample_idx + 1}: {str(exc)[:160]}",
                        )
                    )
                    streak[0] += 1
                    if streak[0] >= max_consecutive_provider_errors:
                        round_stop.set()
                print(
                    f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} -> provider_error ({dt:.1f}s): {exc}",
                    flush=True,
                )
                return ("provider_error", "", str(exc), None, None)

            if proved_payload:
                cand, diag, out_file, axioms = proved_payload[0]
                return ("proved", cand, diag, out_file, axioms)
            if stop_override:
                st, reason = stop_override[0]
                return (st, "", reason, None, None)
            if best_turn:
                _, st, cand, diag = best_turn[0]
                return (st, cand, diag, None, None)
            return ("lean_error", "", "no valid Lean candidate produced in tool loop", None, None)

        messages = (
            build_initial_messages(problem)
            if round_idx == 0 or not seed_diag
            else build_repair_messages(problem, seed_code, seed_diag, previous_status=seed_status)
        )
        print(
            f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} requesting proof from {cfg.effective_model} ...",
            flush=True,
        )
        try:
            comp: CompletionResult = client.chat(
                messages,
                temperature=cfg.preset.temperature,
                top_p=cfg.preset.top_p,
                max_tokens=cfg.preset.max_tokens,
            )
        except ProviderError as exc:
            dt = monotonic_fn() - t0
            with attempts_lock:
                if gpu_instance is not None:
                    gpu_instance.bill_elapsed(
                        store,
                        run_id=run_id,
                        problem_id=problem.problem_id,
                        model=cfg.effective_model,
                        status="provider_error",
                        note=f"r{round_idx + 1}.s{sample_idx + 1}: {str(exc)[:160]}",
                        monotonic_fn=monotonic_fn,
                    )
                else:
                    store.append_event(
                        ConsumptionEvent(
                            timestamp=utc_now(),
                            run_id=run_id,
                            problem_id=problem.problem_id,
                            provider=cfg.preset.provider,
                            model=cfg.effective_model,
                            status="provider_error",
                            note=f"r{round_idx + 1}.s{sample_idx + 1}: {str(exc)[:160]}",
                        )
                    )
                streak[0] += 1
                if streak[0] >= max_consecutive_provider_errors:
                    round_stop.set()
            print(
                f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} -> provider_error ({dt:.1f}s): {exc}",
                flush=True,
            )
            return ("provider_error", "", str(exc), None, None)

        with attempts_lock:
            streak[0] = 0

        candidate = extract_lean_candidate(comp.content)
        vr = verify_fn(lean_root, problem, candidate, cfg.lean_timeout_s)
        dt = monotonic_fn() - t0
        print(
            f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} -> {vr.status} "
            f"(in={comp.prompt_tokens}, out={comp.completion_tokens}, reasoning={comp.reasoning_chars}ch, {dt:.1f}s)",
            flush=True,
        )
        if not vr.ok and vr.diagnostics:
            preview = " | ".join(line.strip() for line in vr.diagnostics.splitlines()[:4] if line.strip())
            print(f"[{problem.problem_id}]   diag: {preview[:260]}", flush=True)

        store.append_event(
            ConsumptionEvent(
                timestamp=utc_now(),
                run_id=run_id,
                problem_id=problem.problem_id,
                provider=cfg.preset.provider,
                model=cfg.effective_model,
                prompt_tokens=comp.prompt_tokens,
                completion_tokens=comp.completion_tokens,
                api_usd=round(comp.api_usd, 6),
                status=vr.status,
                note=f"r{round_idx + 1}.s{sample_idx + 1}",
            )
        )

        if vr.ok:
            out_file: Path | None = None
            with attempts_lock:
                round_stop.set()
                if not proof_written:
                    proof_written = True
                    out_dir = cfg.output_dir if cfg.output_dir is not None else (lean_root / "AutoresearchOut")
                    header = "" if "import Mathlib" in candidate else "import Mathlib\n\n"
                    out_file = _write_proof_exclusive(
                        out_dir,
                        f"{problem.problem_id.replace('-', '_')}_{run_id}",
                        header + candidate + "\n",
                    )
            axioms = list(vr.axioms) if vr.axioms is not None else None
            return ("proved", candidate, vr.diagnostics, out_file, axioms)
        return (vr.status, candidate, vr.diagnostics, None, None)

    for round_idx in range(cfg.rounds):
        # Snapshot round r-1 feedback so every sample in round r independently repairs round r-1.
        seed_code = prev_round_code
        seed_diag = prev_round_diag
        seed_status = prev_round_status
        best_rank: tuple[int, int] | None = None
        best_code = ""
        best_diag = ""
        best_status = ""
        early_stop_reason = ""
        round_stop = threading.Event()
        effective_workers = max(1, min(int(getattr(cfg, "workers", 1) or 1), cfg.samples_per_round))

        if effective_workers == 1:
            results = []
            for sample_idx in range(cfg.samples_per_round):
                res = _run_one_sample(round_idx, sample_idx, seed_code, seed_diag, seed_status, round_stop)
                results.append(res)
                if res[0] in ("proved", "budget_stop", "max_attempts") or round_stop.is_set():
                    break
        else:
            results = []
            with ThreadPoolExecutor(max_workers=effective_workers) as pool:
                futs = [
                    pool.submit(
                        _run_one_sample,
                        round_idx,
                        sample_idx,
                        seed_code,
                        seed_diag,
                        seed_status,
                        round_stop,
                    )
                    for sample_idx in range(cfg.samples_per_round)
                ]
                for fut in as_completed(futs):
                    results.append(fut.result())

        for status, cand, diag, out_file, axioms in results:
            if status == "proved" and out_file is not None:
                return RunOutcome(
                    run_id=run_id,
                    problem_id=problem.problem_id,
                    proved=True,
                    attempts=attempts,
                    stop_reason="proved",
                    output_file=out_file,
                    axioms=axioms,
                )
            if status in ("budget_stop", "max_attempts") and not early_stop_reason:
                early_stop_reason = diag
            elif status not in ("skipped", "provider_error", "proved") and diag:
                rank = _diag_sort_key(status, diag)
                if best_rank is None or rank < best_rank:
                    best_rank = rank
                    best_code = cand
                    best_diag = diag
                    best_status = status

        if not early_stop_reason and streak[0] >= max_consecutive_provider_errors:
            early_stop_reason = f"provider_unreachable ({streak[0]} consecutive provider errors)"

        if early_stop_reason:
            return RunOutcome(
                run_id=run_id,
                problem_id=problem.problem_id,
                proved=False,
                attempts=attempts,
                stop_reason=early_stop_reason,
            )

        if best_diag:
            prev_round_code = best_code
            prev_round_diag = best_diag
            prev_round_status = best_status

    return RunOutcome(
        run_id=run_id,
        problem_id=problem.problem_id,
        proved=False,
        attempts=attempts,
        stop_reason=f"exhausted {cfg.rounds} rounds x {cfg.samples_per_round} samples",
    )


def run_problems_loop(
    *,
    lean_root: Path,
    store: StateStore,
    problems: list[OpenProblem],
    cfg: RunConfig,
    client_factory: Callable[[], OpenAICompatClient | AnthropicClient] | None = None,
    vast_manager: VastGPUManager | None = None,
    verify_fn: VerifyFn = _default_verify,
    monotonic_fn: Callable[[], float] = time.monotonic,
) -> list[RunOutcome]:
    """Run one or more problems under a single shared `run_id`, budget cap, lock, and Vast GPU session."""
    run_id = f"run-{uuid.uuid4().hex[:10]}"
    if not problems:
        return []

    with store.acquire_run_lock():
        allowed, reason = store.check_budget(cfg.budget, run_id)
        if not allowed:
            return [
                RunOutcome(run_id=run_id, problem_id=problems[0].problem_id, proved=False, attempts=0, stop_reason=reason)
            ]

        if cfg.dry_run:
            return [
                RunOutcome(
                    run_id=run_id,
                    problem_id=prob.problem_id,
                    proved=False,
                    attempts=0,
                    stop_reason=(
                        f"dry_run ok: preset={cfg.preset.name} provider={cfg.preset.provider} "
                        f"model={cfg.effective_model} problem={prob.problem_id}"
                    ),
                )
                for prob in problems
            ]

        def _execute_all(
            client: OpenAICompatClient | AnthropicClient,
            gpu_instance: VastInstance | None = None,
        ) -> list[RunOutcome]:
            outcomes: list[RunOutcome] = []
            proved_ids: set[str] = set()
            provider_error_streak = [0]
            run_start_m = monotonic_fn()
            run_deadline_m = (
                run_start_m + cfg.budget.max_gpu_minutes_per_run * 60.0
                if cfg.budget.max_gpu_minutes_per_run > 0
                else None
            )
            pass_num = 0
            while True:
                pass_num += 1
                remaining = [p for p in problems if p.problem_id not in proved_ids]
                if not remaining:
                    break
                if pass_num > 1:
                    print(
                        f"[pass {pass_num}] cycling over {len(remaining)} remaining problem(s): "
                        f"{','.join(p.problem_id for p in remaining)}",
                        flush=True,
                    )
                budget_hit = False
                pass_attempts = 0
                for prob in remaining:
                    if (
                        cfg.budget.max_gpu_minutes_per_run > 0
                        and (monotonic_fn() - run_start_m) >= cfg.budget.max_gpu_minutes_per_run * 60.0
                    ):
                        elapsed_m = (monotonic_fn() - run_start_m) / 60.0
                        outcomes.append(
                            RunOutcome(
                                run_id=run_id,
                                problem_id=prob.problem_id,
                                proved=False,
                                attempts=0,
                                stop_reason=(
                                    f"per-run GPU time cap reached ({elapsed_m:.1f}m >= "
                                    f"{cfg.budget.max_gpu_minutes_per_run:.1f}m)"
                                ),
                            )
                        )
                        budget_hit = True
                        break
                    ok_budget, stop_reason = store.check_budget(cfg.budget, run_id)
                    if not ok_budget:
                        outcomes.append(
                            RunOutcome(
                                run_id=run_id,
                                problem_id=prob.problem_id,
                                proved=False,
                                attempts=0,
                                stop_reason=stop_reason,
                            )
                        )
                        budget_hit = True
                        break
                    outcome = _solve_one_problem(
                        run_id=run_id,
                        lean_root=lean_root,
                        store=store,
                        problem=prob,
                        cfg=cfg,
                        client=client,
                        gpu_instance=gpu_instance,
                        verify_fn=verify_fn,
                        monotonic_fn=monotonic_fn,
                        provider_error_streak=provider_error_streak,
                        run_deadline_m=run_deadline_m,
                    )
                    outcomes.append(outcome)
                    pass_attempts += outcome.attempts
                    if outcome.proved:
                        proved_ids.add(prob.problem_id)
                    stats = store.summary(run_id=run_id)
                    rate = (
                        stats["attempts_total"] / (stats["gpu_minutes_run"] / 60.0)
                        if stats["gpu_minutes_run"] > 0.5
                        else 0.0
                    )
                    print(
                        f"[summary] run={run_id} pass={pass_num} last={prob.problem_id}({outcome.stop_reason}) "
                        f"usd_run=${stats['usd_run']:.4f} gpu_run={stats['gpu_minutes_run']:.1f}m "
                        f"attempts={stats['attempts_total']} proved={len(stats['proved_problems'])} "
                        f"rate={rate:.1f}/hr",
                        flush=True,
                    )
                    if not store.is_enabled() or outcome.stop_reason.startswith("provider_unreachable"):
                        budget_hit = True
                        break
                if (
                    budget_hit
                    or not cfg.loop_until_budget
                    or pass_attempts == 0
                    or not store.check_budget(cfg.budget, run_id)[0]
                ):
                    break
                if (
                    cfg.budget.max_gpu_minutes_per_run > 0
                    and (monotonic_fn() - run_start_m) >= cfg.budget.max_gpu_minutes_per_run * 60.0
                ):
                    break
            return outcomes

        if client_factory is not None:
            return _execute_all(client_factory())

        if cfg.preset.provider == "anthropic":
            client = make_anthropic_client(
                cfg.preset,
                cfg.effective_model,
                should_continue=lambda: store.is_enabled() and store.check_budget(cfg.budget, run_id)[0],
            )
            return _execute_all(client)

        if cfg.preset.provider == "openrouter":
            client = make_openrouter_client(cfg.preset, cfg.effective_model)
            return _execute_all(client)

        if cfg.preset.provider == "openai_compat":
            client = OpenAICompatClient(
                base_url=cfg.effective_base_url,
                model=cfg.effective_model,
                api_key=os.environ.get("OPENAI_API_KEY", "").strip(),
                input_usd_per_mtok=cfg.preset.input_usd_per_mtok,
                output_usd_per_mtok=cfg.preset.output_usd_per_mtok,
                enable_forced_close=True,
                should_continue=store.is_enabled,
            )
            return _execute_all(client)

        if cfg.preset.provider == "vast":
            if vast_manager is None:
                vast_manager = VastGPUManager(os.environ.get("VAST_API_KEY", ""), store)
            label = problems[0].problem_id if len(problems) == 1 else "ALL"
            summary = store.summary(run_id=run_id)
            rem_gpu_s = (cfg.budget.max_gpu_minutes_per_day - summary["gpu_minutes_today"]) * 60.0
            if cfg.budget.max_gpu_minutes_per_run > 0:
                rem_gpu_s = min(rem_gpu_s, (cfg.budget.max_gpu_minutes_per_run - summary["gpu_minutes_run"]) * 60.0)
            eff_max_dph = cfg.vast_max_dph_override if cfg.vast_max_dph_override is not None else cfg.preset.vast_max_dph_usd
            rem_usd = min(
                cfg.budget.max_usd_per_run - summary["usd_run"],
                cfg.budget.max_usd_per_day - summary["usd_today"],
            )
            rem_usd_s = (rem_usd / eff_max_dph) * 3600.0 if eff_max_dph > 0 else 0.0
            bounded_ready_timeout_s = min(float(cfg.vast_ready_timeout_s), rem_gpu_s, rem_usd_s)
            if bounded_ready_timeout_s <= 0.0:
                return [
                    RunOutcome(
                        run_id=run_id,
                        problem_id=problems[0].problem_id,
                        proved=False,
                        attempts=0,
                        stop_reason="remaining GPU/USD budget too low to boot Vast.ai instance",
                    )
                ]
            with vast_manager.ephemeral_gpu(
                cfg.preset,
                run_id=run_id,
                problem_id=label,
                model_override=cfg.model_override,
                max_dph_override=cfg.vast_max_dph_override,
                min_vram_override_mb=cfg.vast_min_vram_override_mb,
                ready_timeout_s=bounded_ready_timeout_s,
                forward_hf_token=cfg.forward_hf_token,
            ) as gpu:
                client = OpenAICompatClient(
                    base_url=gpu.base_url,
                    model=cfg.effective_model,
                    api_key=gpu.vllm_api_key,
                    enable_forced_close=True,
                    should_continue=lambda: store.is_enabled() and store.check_budget(cfg.budget, run_id)[0],
                )
                return _execute_all(client, gpu_instance=gpu)

        raise ProviderError(f"Unsupported provider: {cfg.preset.provider}")


def run_problem_loop(
    *,
    lean_root: Path,
    store: StateStore,
    problem: OpenProblem,
    cfg: RunConfig,
    client_factory: Callable[[], OpenAICompatClient | AnthropicClient] | None = None,
    vast_manager: VastGPUManager | None = None,
    verify_fn: VerifyFn = _default_verify,
    monotonic_fn: Callable[[], float] = time.monotonic,
) -> RunOutcome:
    return run_problems_loop(
        lean_root=lean_root,
        store=store,
        problems=[problem],
        cfg=cfg,
        client_factory=client_factory,
        vast_manager=vast_manager,
        verify_fn=verify_fn,
        monotonic_fn=monotonic_fn,
    )[0]
