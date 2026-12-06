"""Compiler-in-the-loop Autoresearch runner with live kill-switch and budget enforcement."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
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
    "1. Preserve every definition and the target theorem statement verbatim.\n"
    "2. Replace only `sorry` with a complete proof (helper lemmas above the target theorem are allowed).\n"
    "3. Never use `sorry`, `admit`, `axiom`, `native_decide`, `unsafe`, or `implemented_by`.\n"
    "4. Return a single ```lean ... ``` code block containing the full self-contained proof."
)


@dataclass
class RunOutcome:
    run_id: str
    problem_id: str
    proved: bool
    attempts: int
    stop_reason: str
    output_file: Path | None = None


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
        "Fix every error while keeping the exact theorem statement verbatim, with zero `sorry` "
        "and only standard axioms `[propext, Classical.choice, Quot.sound]`. "
        "Return one complete ```lean ... ``` code block."
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


VerifyFn = Callable[[Path, OpenProblem, str, int], VerifyResult]


def _default_verify(lean_root: Path, problem: OpenProblem, candidate: str, timeout_s: int) -> VerifyResult:
    return verify_lean_candidate(lean_root, problem, candidate, timeout_s=timeout_s)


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
    run_id = f"run-{uuid.uuid4().hex[:10]}"
    allowed, reason = store.check_budget(cfg.budget, run_id)
    if not allowed:
        return RunOutcome(run_id=run_id, problem_id=problem.problem_id, proved=False, attempts=0, stop_reason=reason)

    if cfg.dry_run:
        return RunOutcome(
            run_id=run_id,
            problem_id=problem.problem_id,
            proved=False,
            attempts=0,
            stop_reason=(
                f"dry_run ok: preset={cfg.preset.name} provider={cfg.preset.provider} "
                f"model={cfg.effective_model} problem={problem.problem_id}"
            ),
        )

    def _run_with_client(
        client: OpenAICompatClient,
        gpu_instance: VastInstance | None = None,
    ) -> RunOutcome:
        attempts = 0
        last_code = ""
        last_diag = ""
        last_gpu_mark = gpu_instance.started_monotonic if gpu_instance else 0.0

        def _bill_gpu_slice(status: str, note: str = "") -> None:
            nonlocal last_gpu_mark
            if not gpu_instance:
                return
            now_m = monotonic_fn()
            elapsed = max(0.0, now_m - last_gpu_mark)
            last_gpu_mark = now_m
            if elapsed <= 0.0:
                return
            store.append_event(
                ConsumptionEvent(
                    timestamp=utc_now(),
                    run_id=run_id,
                    problem_id=problem.problem_id,
                    provider="vast",
                    model=cfg.effective_model,
                    gpu_name=gpu_instance.gpu_name,
                    gpu_seconds=round(elapsed, 2),
                    gpu_usd=round(elapsed * gpu_instance.dph_total / 3600.0, 6),
                    status=status,
                    note=note,
                )
            )

        try:
            for round_idx in range(cfg.rounds):
                for sample_idx in range(cfg.samples_per_round):
                    _bill_gpu_slice("gpu_tick", f"before r{round_idx + 1}.s{sample_idx + 1}")
                    ok_budget, stop_reason = store.check_budget(cfg.budget, run_id)
                    if not ok_budget:
                        return RunOutcome(
                            run_id=run_id,
                            problem_id=problem.problem_id,
                            proved=False,
                            attempts=attempts,
                            stop_reason=stop_reason,
                        )
                    if attempts >= cfg.budget.max_attempts_per_problem:
                        return RunOutcome(
                            run_id=run_id,
                            problem_id=problem.problem_id,
                            proved=False,
                            attempts=attempts,
                            stop_reason=f"max attempts reached ({cfg.budget.max_attempts_per_problem})",
                        )

                    messages = (
                        build_initial_messages(problem)
                        if round_idx == 0 or not last_diag
                        else build_repair_messages(problem, last_code, last_diag)
                    )
                    comp: CompletionResult = client.chat(
                        messages,
                        temperature=cfg.preset.temperature,
                        max_tokens=cfg.preset.max_tokens,
                    )
                    attempts += 1
                    candidate = extract_lean_candidate(comp.content)
                    vr = verify_fn(lean_root, problem, candidate, cfg.lean_timeout_s)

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
                        out_dir = lean_root / "AutoresearchOut"
                        out_dir.mkdir(parents=True, exist_ok=True)
                        out_file = out_dir / f"{problem.problem_id.replace('-', '_')}_{run_id}.lean"
                        header = "" if "import Mathlib" in candidate else "import Mathlib\n\n"
                        out_file.write_text(header + candidate + "\n", encoding="utf-8")
                        return RunOutcome(
                            run_id=run_id,
                            problem_id=problem.problem_id,
                            proved=True,
                            attempts=attempts,
                            stop_reason="proved",
                            output_file=out_file,
                        )
                    last_code = candidate
                    last_diag = vr.diagnostics

            return RunOutcome(
                run_id=run_id,
                problem_id=problem.problem_id,
                proved=False,
                attempts=attempts,
                stop_reason=f"exhausted {cfg.rounds} rounds x {cfg.samples_per_round} samples",
            )
        finally:
            _bill_gpu_slice("gpu_teardown", "instance shutdown")

    if client_factory is not None:
        return _run_with_client(client_factory())

    if cfg.preset.provider == "openrouter":
        client = make_openrouter_client(cfg.preset, cfg.effective_model)
        return _run_with_client(client)

    if cfg.preset.provider == "openai_compat":
        client = OpenAICompatClient(
            base_url=cfg.effective_base_url,
            model=cfg.effective_model,
            input_usd_per_mtok=cfg.preset.input_usd_per_mtok,
            output_usd_per_mtok=cfg.preset.output_usd_per_mtok,
        )
        return _run_with_client(client)

    if cfg.preset.provider == "vast":
        if vast_manager is None:
            import os

            vast_manager = VastGPUManager(os.environ.get("VAST_API_KEY", ""), store)
        with vast_manager.ephemeral_gpu(cfg.preset, ready_timeout_s=cfg.vast_ready_timeout_s) as gpu:
            client = OpenAICompatClient(base_url=gpu.base_url, model=cfg.effective_model)
            return _run_with_client(client, gpu_instance=gpu)

    raise ProviderError(f"Unsupported provider: {cfg.preset.provider}")
