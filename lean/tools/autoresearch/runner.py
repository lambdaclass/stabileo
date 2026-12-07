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
    CompletionResult,
    OpenAICompatClient,
    ProviderError,
    VastGPUManager,
    VastInstance,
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
) -> list[dict[str, str]]:
    user_prompt = (
        f"Your previous Lean 4 proof attempt for {problem.problem_id} ({problem.theorem_name}) failed.\n\n"
        f"Previous attempt:\n```lean\n{previous_code}\n```\n\n"
        f"Lean 4 verifier diagnostics:\n```\n{diagnostics}\n```\n\n"
        "Fix every error while keeping every helper definition and the exact theorem statement verbatim, "
        "with zero `sorry` and only standard axioms `[propext, Classical.choice, Quot.sound]`. "
        "Return one complete ```lean ... ``` code block."
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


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
    client: OpenAICompatClient,
    gpu_instance: VastInstance | None,
    verify_fn: VerifyFn,
    monotonic_fn: Callable[[], float],
) -> RunOutcome:
    attempts = 0
    attempts_lock = threading.Lock()
    prev_round_code = ""
    prev_round_diag = ""

    def _run_one_sample(
        round_idx: int,
        sample_idx: int,
        seed_code: str,
        seed_diag: str,
        round_stop: threading.Event,
    ) -> tuple[str, str, str, Path | None, list[str] | None]:
        nonlocal attempts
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

        messages = (
            build_initial_messages(problem)
            if round_idx == 0 or not seed_diag
            else build_repair_messages(problem, seed_code, seed_diag)
        )
        t0 = monotonic_fn()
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
            print(
                f"[{problem.problem_id}] r{round_idx + 1}.s{sample_idx + 1} -> provider_error ({dt:.1f}s): {exc}",
                flush=True,
            )
            return ("provider_error", "", "", None, None)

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
                if not round_stop.is_set():
                    round_stop.set()
                    out_dir = lean_root / "AutoresearchOut"
                    out_dir.mkdir(parents=True, exist_ok=True)
                    out_file = out_dir / f"{problem.problem_id.replace('-', '_')}_{run_id}.lean"
                    header = "" if "import Mathlib" in candidate else "import Mathlib\n\n"
                    out_file.write_text(header + candidate + "\n", encoding="utf-8")
            axioms = list(vr.axioms) if vr.axioms is not None else None
            return ("proved", candidate, vr.diagnostics, out_file, axioms)
        return (vr.status, candidate, vr.diagnostics, None, None)

    for round_idx in range(cfg.rounds):
        # Snapshot round r-1 feedback so every sample in round r independently repairs round r-1.
        seed_code = prev_round_code
        seed_diag = prev_round_diag
        round_last_code = ""
        round_last_diag = ""
        early_stop_reason = ""
        round_stop = threading.Event()
        effective_workers = max(1, min(int(getattr(cfg, "workers", 1) or 1), cfg.samples_per_round))

        if effective_workers == 1:
            results = []
            for sample_idx in range(cfg.samples_per_round):
                res = _run_one_sample(round_idx, sample_idx, seed_code, seed_diag, round_stop)
                results.append(res)
                if res[0] in ("proved", "budget_stop", "max_attempts"):
                    break
        else:
            results = []
            with ThreadPoolExecutor(max_workers=effective_workers) as pool:
                futs = [
                    pool.submit(_run_one_sample, round_idx, sample_idx, seed_code, seed_diag, round_stop)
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
                round_last_code = cand
                round_last_diag = diag

        if early_stop_reason:
            return RunOutcome(
                run_id=run_id,
                problem_id=problem.problem_id,
                proved=False,
                attempts=attempts,
                stop_reason=early_stop_reason,
            )

        if round_last_diag:
            prev_round_code = round_last_code
            prev_round_diag = round_last_diag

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
    client_factory: Callable[[], OpenAICompatClient] | None = None,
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

        def _execute_all(client: OpenAICompatClient, gpu_instance: VastInstance | None = None) -> list[RunOutcome]:
            outcomes: list[RunOutcome] = []
            for prob in problems:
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
                )
                outcomes.append(outcome)
                if not store.is_enabled():
                    break
            return outcomes

        if client_factory is not None:
            return _execute_all(client_factory())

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
    client_factory: Callable[[], OpenAICompatClient] | None = None,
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
