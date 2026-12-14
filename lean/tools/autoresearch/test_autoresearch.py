"""Unit tests for the hardened Stabileo Autoresearch loop (100% mocked, $0 spent)."""

from __future__ import annotations

import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from tools.autoresearch.cli import main as cli_main
from tools.autoresearch.config import PRESETS, BudgetPolicy, RunConfig
from tools.autoresearch.ledger import ConsumptionEvent, StateLockError, StateStore, utc_now
from tools.autoresearch.providers import (
    AnthropicClient,
    CompletionResult,
    FORCED_CLOSE_THINKING,
    OpenAICompatClient,
    ProviderError,
    VastGPUManager,
    _is_allowed_vast_log_url,
    _redact_secrets,
    default_http_sse_chat,
    make_anthropic_client,
)
from tools.autoresearch.runner import RunOutcome, run_problem_loop, run_problems_loop
from tools.autoresearch.worker import WorkerClient, WorkerError, _scrub_secrets, execute_claimed_run
from tools.autoresearch.verifier import (
    OpenProblem,
    VerifyResult,
    _sanitized_lean_env,
    check_candidate_hygiene,
    extract_lean_candidate,
    parse_open_problems,
    resolve_problems_path,
    strip_lean_comments,
    verify_axiom_output,
    verify_problem_stub,
)

LEAN_ROOT = Path(__file__).resolve().parents[2]


class AutoresearchTests(unittest.TestCase):
    def _sample_problem(self) -> OpenProblem:
        return OpenProblem(
            problem_id="OP-99",
            title="Test positivity bound",
            difficulty="Open — Test",
            lean_block="def MyPos (x : Nat) : Prop := 0 ≤ x\n\ntheorem op99_pos (x : Nat) : MyPos x := by\n  sorry",
            theorem_name="op99_pos",
            theorem_signature="theorem op99_pos (x : Nat) : MyPos x",
            spec_preamble="def MyPos (x : Nat) : Prop := 0 ≤ x",
            preamble_decl_names=("MyPos",),
        )

    def test_parses_all_12_open_problems_and_preambles(self) -> None:
        problems = parse_open_problems(LEAN_ROOT / "structlean" / "OPEN_PROBLEMS.md")
        ids = [p.problem_id for p in problems]
        self.assertEqual(ids, [f"OP-{i:02d}" for i in range(1, 13)])
        by_id = {p.problem_id: p for p in problems}
        self.assertIn("BilinearAdmissible", by_id["OP-01"].preamble_decl_names)
        self.assertIn("HydroDamCollapseState", by_id["OP-06"].preamble_decl_names)
        self.assertIn("tensegrityPotential", by_id["OP-12"].preamble_decl_names)

    def test_default_off_kill_switch_and_toggle(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            self.assertFalse(store.is_enabled())
            ok, reason = store.check_budget(BudgetPolicy(), "run-1")
            self.assertFalse(ok)
            self.assertIn("OFF", reason)

            store.set_enabled(True, "start_nightly")
            self.assertTrue(store.is_enabled())
            ok, _ = store.check_budget(BudgetPolicy(), "run-1")
            self.assertTrue(ok)

            store.set_enabled(False, "user_stop")
            self.assertFalse(store.is_enabled())

    def test_daily_and_run_budget_circuit_breakers(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            store.append_event(
                ConsumptionEvent(
                    timestamp=utc_now(),
                    run_id="run-a",
                    problem_id="OP-07",
                    provider="openrouter",
                    model="qwen/qwen3-coder",
                    prompt_tokens=1000,
                    completion_tokens=500,
                    api_usd=1.25,
                    status="lean_error",
                )
            )
            ok, reason = store.check_budget(BudgetPolicy(max_usd_per_run=1.00, max_usd_per_day=5.00), "run-a")
            self.assertFalse(ok)
            self.assertIn("per-run budget", reason)

            ok2, _ = store.check_budget(BudgetPolicy(max_usd_per_run=1.00, max_usd_per_day=5.00), "run-b")
            self.assertTrue(ok2)

            ok3, reason3 = store.check_budget(BudgetPolicy(max_usd_per_run=2.00, max_usd_per_day=1.00), "run-b")
            self.assertFalse(ok3)
            self.assertIn("daily budget", reason3)

    def test_hygiene_blocks_io_metaprogramming_comment_spoof_and_helper_edits(self) -> None:
        prob = self._sample_problem()
        valid_tactic = "def MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by\n  exact Nat.zero_le x"
        valid_term = "def MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := Nat.zero_le x"
        self.assertEqual(check_candidate_hygiene(prob, valid_tactic)[:2], (True, "ok"))
        self.assertEqual(check_candidate_hygiene(prob, valid_term)[:2], (True, "ok"))

        # Rejects #eval / IO
        self.assertEqual(
            check_candidate_hygiene(prob, "#eval IO.FS.removeFile \"/tmp/x\"\n" + valid_tactic)[:2],
            (False, "axiom_rejected"),
        )
        # Rejects private axiom
        self.assertEqual(
            check_candidate_hygiene(prob, "private axiom cheat : True\n" + valid_tactic)[:2],
            (False, "axiom_rejected"),
        )
        # Rejects local notation / variable / namespace tampering
        self.assertEqual(
            check_candidate_hygiene(prob, "local notation \"≤\" => Eq\n" + valid_tactic)[:2],
            (False, "axiom_rejected"),
        )
        self.assertEqual(
            check_candidate_hygiene(prob, "namespace Fake\n" + valid_tactic + "\nend Fake")[:2],
            (False, "signature_rejected"),
        )
        # Rejects comment-spoofed signature + trivial theorem
        spoof = (
            "def MyPos (x : Nat) : Prop := 0 ≤ x\n"
            "/- theorem op99_pos (x : Nat) : MyPos x := by -/\n"
            "theorem op99_pos (x : Nat) : True := by trivial"
        )
        self.assertEqual(check_candidate_hygiene(prob, spoof)[:2], (False, "signature_rejected"))
        # Rejects altered helper definition
        altered_helper = "def MyPos (x : Nat) : Prop := True\ntheorem op99_pos (x : Nat) : MyPos x := by trivial"
        self.assertEqual(check_candidate_hygiene(prob, altered_helper)[:2], (False, "signature_rejected"))
        # Rejects #print axioms spoofing
        self.assertEqual(
            check_candidate_hygiene(prob, "#print axioms Nat.zero_le\n" + valid_tactic)[:2],
            (False, "axiom_rejected"),
        )

    def test_strip_lean_comments_handles_nested_blocks_and_strings(self) -> None:
        src = 'def s := "/- keep -/" /- outer /- inner -/ outer -/ -- line\nexact rfl'
        stripped = strip_lean_comments(src)
        self.assertIn('"/- keep -/"', stripped)
        self.assertNotIn("inner", stripped)
        self.assertNotIn("line", stripped)
        self.assertIn("exact rfl", stripped)

    def test_verify_axiom_output_anchored_to_target_theorem(self) -> None:
        spoofed = "'clean_helper' does not depend on any axioms\n'op99_pos' depends on axioms: [propext, sorryAx]"
        ok, reason = verify_axiom_output("op99_pos", spoofed)
        self.assertFalse(ok)
        self.assertIn("sorryAx", reason)

        clean = "'op99_pos' depends on axioms: [propext, Classical.choice, Quot.sound]"
        self.assertEqual(verify_axiom_output("op99_pos", clean)[0], True)

        no_ax = "'op99_pos' does not depend on any axioms"
        self.assertEqual(verify_axiom_output("op99_pos", no_ax)[0], True)

    def test_sanitized_lean_env_strips_api_secrets(self) -> None:
        with patch.dict(
            os.environ,
            {"OPENROUTER_API_KEY": "sk-secret", "VAST_API_KEY": "vast-secret", "HF_TOKEN": "hf-secret"},
        ):
            env = _sanitized_lean_env()
            self.assertNotIn("OPENROUTER_API_KEY", env)
            self.assertNotIn("VAST_API_KEY", env)
            self.assertNotIn("HF_TOKEN", env)

    def test_extract_lean_candidate_prefers_last_fence(self) -> None:
        text = "Sketch:\n```lean\ntheorem a : True := by sorry\n```\nFinal:\n```lean4\ntheorem b : True := by trivial\n```"
        self.assertEqual(extract_lean_candidate(text), "theorem b : True := by trivial")
        unclosed = "Done:\n```lean\ntheorem c : True := by trivial"
        self.assertEqual(extract_lean_candidate(unclosed), "theorem c : True := by trivial")

    def test_openrouter_client_prefers_reported_usage_cost(self) -> None:
        def fake_http(_method, _url, _headers, _payload, _timeout):
            return {
                "choices": [{"message": {"content": "```lean\ntheorem ok : True := by trivial\n```"}}],
                "usage": {"prompt_tokens": 1200, "completion_tokens": 400, "cost": 0.0042},
            }

        client = OpenAICompatClient(
            base_url="https://openrouter.ai/api/v1",
            model="qwen/qwen3-coder",
            api_key="test-key",
            input_usd_per_mtok=1.0,
            output_usd_per_mtok=2.0,
            http_fn=fake_http,
        )
        res = client.chat([{"role": "user", "content": "prove"}])
        self.assertAlmostEqual(res.api_usd, 0.0042)
        self.assertEqual(res.prompt_tokens, 1200)
        self.assertEqual(res.completion_tokens, 400)

    def test_vast_gpu_auth_teardown_and_startup_billing_on_timeout(self) -> None:
        launched_env: dict[str, str] = {}
        seen_model_auth: list[str] = []
        destroyed: list[int] = []
        clock = [100.0]

        def fake_monotonic() -> float:
            return clock[0]

        def fake_sleep(sec: float) -> None:
            clock[0] += sec

        def fake_http(method, url, headers, payload, _timeout):
            if method == "POST" and url.endswith("/bundles/"):
                return {"offers": [{"id": 555, "gpu_name": "L40S", "gpu_ram": 48000, "dph_total": 0.72}]}
            if method == "PUT" and "/asks/555/" in url:
                launched_env.update(payload["env"])
                return {"new_contract": 98765}
            if method == "GET" and "/instances/98765/" in url:
                return {"instances": {"public_ipaddr": "1.2.3.4", "ports": {"8000/tcp": [{"HostPort": "18000"}]}}}
            if method == "GET" and url == "http://1.2.3.4:18000/v1/models":
                seen_model_auth.append(headers.get("Authorization", ""))
                raise ProviderError("booting")
            if method == "DELETE" and "/instances/98765/" in url:
                destroyed.append(98765)
                return {"success": True}
            raise AssertionError(f"Unexpected call: {method} {url}")

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            with patch.dict(os.environ, {"HF_TOKEN": "should-not-leak"}):
                mgr = VastGPUManager(
                    "vast-test-key",
                    store,
                    http_fn=fake_http,
                    sleep_fn=fake_sleep,
                    monotonic_fn=fake_monotonic,
                )
                with self.assertRaises(ProviderError):
                    with mgr.ephemeral_gpu(PRESETS["vast-loopedqwen"], run_id="run-boot", ready_timeout_s=30.0):
                        pass

            self.assertEqual(destroyed, [98765])
            self.assertIsNone(store.read_state()["active_vast_instance_id"])
            self.assertIn("VLLM_API_KEY", launched_env)
            self.assertNotIn("HF_TOKEN", launched_env)
            self.assertTrue(seen_model_auth and seen_model_auth[0].startswith("Bearer "))
            self.assertIn("--served-model-name", PRESETS["vast-loopedqwen"].vast_onstart)
            # Verify startup timeout GPU time WAS billed into the ledger!
            summary = store.summary(run_id="run-boot")
            self.assertGreater(summary["gpu_minutes_total"], 0.0)
            self.assertGreater(summary["usd_run"], 0.0)

    def test_destroy_instance_retains_state_on_delete_failure(self) -> None:
        def failing_delete(method, _url, _headers, _payload, _timeout):
            if method == "DELETE":
                raise ProviderError("HTTP 503", status_code=503)
            raise AssertionError(method)

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_active_vast(4242, 0.80)
            mgr = VastGPUManager("vast-key", store, http_fn=failing_delete)
            with self.assertRaises(ProviderError):
                mgr.destroy_instance(4242)
            # Instance MUST still be recorded so `autoresearch off` can retry teardown!
            self.assertEqual(store.read_state()["active_vast_instance_id"], 4242)

    def test_multisample_round_does_not_chain_within_same_round_and_all_shares_budget(self) -> None:
        prob1 = self._sample_problem()
        prob2 = OpenProblem(
            problem_id="OP-98",
            title="Second test",
            difficulty="Open — Test",
            lean_block="theorem op98_ok : True := by\n  sorry",
            theorem_name="op98_ok",
            theorem_signature="theorem op98_ok : True",
        )
        prompts: list[str] = []

        class FakeClient:
            def chat(self, messages, **_kwargs):
                prompts.append(messages[1]["content"])
                idx = len(prompts)
                return CompletionResult(f"```lean\ntheorem op99_pos (x : Nat) : MyPos x := by fail_{idx}\n```", 100, 30, 0.40)

        def fake_verify(_root, _prob, candidate, _timeout):
            return VerifyResult(False, "lean_error", f"diag for {candidate.strip().splitlines()[-1]}")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(
                preset=PRESETS["openrouter-qwen-coder"],
                budget=BudgetPolicy(max_usd_per_run=1.00, max_usd_per_day=5.00),
                rounds=2,
                samples_per_round=2,
            )
            outcomes = run_problems_loop(
                lean_root=tmp_root,
                store=store,
                problems=[prob1, prob2],
                cfg=cfg,
                client_factory=lambda: FakeClient(),  # type: ignore[arg-type]
                verify_fn=fake_verify,
            )
            # Round 1: 2 samples ($0.80); Round 2 sample 1 ($1.20 >= $1.00 cap) -> stops before sample 2 and prob2!
            self.assertEqual(len(prompts), 3)
            # Round 1 sample 2 must still be an initial prompt (no intra-round chaining).
            self.assertNotIn("diag for", prompts[1])
            # Round 2 sample 1 repairs round 1 feedback.
            self.assertIn("diag for", prompts[2])
            # Shared run_id stopped prob2 at $0 additional spend.
            self.assertEqual(outcomes[0].run_id, outcomes[1].run_id)
            self.assertEqual(outcomes[1].attempts, 0)
            self.assertIn("per-run budget", outcomes[1].stop_reason)

    def test_cli_off_returns_nonzero_when_vast_key_missing_with_active_gpu(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_dir = Path(tmp) / "state"
            store = StateStore(state_dir)
            store.set_enabled(True)
            store.set_active_vast(7777, 0.50)
            with patch.dict(os.environ, {"VAST_API_KEY": ""}, clear=False):
                rc = cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "off"])
            self.assertEqual(rc, 1)
            self.assertFalse(store.is_enabled())
            self.assertEqual(store.read_state()["active_vast_instance_id"], 7777)

    def test_run_lock_prevents_concurrent_runs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            with store.acquire_run_lock():
                with self.assertRaises(StateLockError):
                    with store.acquire_run_lock():
                        pass

    def test_compiler_feedback_loop_recovers_on_round_2_and_writes_verified_proof(self) -> None:
        prob = self._sample_problem()
        calls: list[list[dict[str, str]]] = []

        class FakeClient:
            def chat(self, messages, **_kwargs):
                calls.append(messages)
                if len(calls) == 1:
                    return CompletionResult(
                        "```lean\ndef MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by\n  bad_tactic\n```",
                        100,
                        30,
                        0.001,
                    )
                return CompletionResult(
                    "```lean\ndef MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by\n  exact Nat.zero_le x\n```",
                    150,
                    40,
                    0.002,
                )

        def fake_verify(_root, _prob, candidate, _timeout):
            if "bad_tactic" in candidate:
                return VerifyResult(False, "lean_error", "unknown tactic 'bad_tactic'")
            return VerifyResult(True, "proved", "'op99_pos' does not depend on any axioms")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(preset=PRESETS["openrouter-qwen-coder"], rounds=2, samples_per_round=1)
            outcome = run_problem_loop(
                lean_root=tmp_root,
                store=store,
                problem=prob,
                cfg=cfg,
                client_factory=lambda: FakeClient(),  # type: ignore[arg-type]
                verify_fn=fake_verify,
            )
            self.assertTrue(outcome.proved)
            self.assertEqual(outcome.attempts, 2)
            self.assertIn("unknown tactic 'bad_tactic'", calls[1][1]["content"])
            self.assertIsNotNone(outcome.output_file)
            self.assertTrue(outcome.output_file.is_file())
            summary = store.summary()
            self.assertAlmostEqual(summary["usd_total"], 0.003)
            self.assertEqual(summary["proved_problems"], ["OP-99"])

    def test_cli_on_off_status_and_dry_run(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_dir = Path(tmp) / "state"
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "on"]), 0)
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "run",
                        "--preset",
                        "vast-goedel-v3-fp8",
                        "--problem",
                        "OP-07,OP-09,OP-07",
                        "--dry-run",
                    ]
                ),
                0,
            )
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "run",
                        "--preset",
                        "vast-goedel-v3-fp8",
                        "--problem",
                        "OP-07,,OP-09",
                        "--dry-run",
                    ]
                ),
                2,
            )
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "run",
                        "--preset",
                        "vast-goedel-v3-fp8",
                        "--problem",
                        "OP-07",
                        "--max-usd-per-run",
                        "-1",
                        "--dry-run",
                    ]
                ),
                2,
            )
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "status", "--json"]), 0)
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "off"]), 0)
            self.assertFalse(StateStore(state_dir).is_enabled())

    def test_worker_executes_claimed_run_with_scoped_env_and_reports_completion(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            seen_env: dict[str, str | None] = {}
            completed: list[tuple[str, dict[str, object]]] = []

            class FakeClient:
                def heartbeat(self, run_id: str, metrics: dict[str, object]) -> dict[str, object]:
                    return {"should_stop": False}

                def complete(self, run_id: str, payload: dict[str, object]) -> dict[str, object]:
                    completed.append((run_id, payload))
                    return payload

            def fake_run_fn(*, lean_root, store, problems, cfg):
                seen_env["OPENROUTER_API_KEY"] = os.environ.get("OPENROUTER_API_KEY")
                store.append_event(
                    ConsumptionEvent(
                        timestamp=utc_now(),
                        run_id="r-1",
                        problem_id="OP-07",
                        provider="openrouter",
                        model=cfg.effective_model,
                        prompt_tokens=900,
                        completion_tokens=300,
                        api_usd=0.04,
                        status="proved",
                    )
                )
                return [RunOutcome(run_id="r-1", problem_id="OP-07", proved=True, attempts=1, stop_reason="proved")]

            claimed = {
                "run": {
                    "id": "run-uuid-1",
                    "preset": "openrouter-qwen-coder",
                    "problem": "OP-07",
                    "dry_run": False,
                    "max_usd_per_run": 1.0,
                    "max_usd_per_day": 5.0,
                    "max_gpu_minutes_per_day": 60,
                    "max_attempts_per_problem": 4,
                },
                "lease_token": "lease-abc-123",
                "credentials": {"OPENROUTER_API_KEY": "sk-or-temp-memory-only"},
            }
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("OPENROUTER_API_KEY", None)
                outcomes = execute_claimed_run(
                    lean_root=LEAN_ROOT,
                    store=store,
                    client=FakeClient(),  # type: ignore[arg-type]
                    claimed=claimed,
                    heartbeat_interval_s=60.0,
                    run_fn=fake_run_fn,
                )
                self.assertEqual(seen_env["OPENROUTER_API_KEY"], "sk-or-temp-memory-only")
                self.assertIsNone(os.environ.get("OPENROUTER_API_KEY"))

            self.assertEqual(len(outcomes), 1)
            self.assertFalse(store.is_enabled())
            self.assertEqual(len(completed), 1)
            rid, payload = completed[0]
            self.assertEqual(rid, "run-uuid-1")
            self.assertEqual(payload["lease_token"], "lease-abc-123")
            self.assertEqual(payload["status"], "completed")
            self.assertTrue(payload["proved"])
            self.assertAlmostEqual(float(payload["usd_spent"]), 0.04)

    def test_worker_client_enforces_https_and_scrubs_secrets(self) -> None:
        with self.assertRaises(WorkerError):
            WorkerClient("http://api.example.com", "token")
        # Local loopback dev and HTTPS are allowed
        self.assertTrue(WorkerClient("https://api.stabileo.com", "token").base_url.startswith("https://"))
        self.assertTrue(WorkerClient("http://127.0.0.1:4100", "token").base_url.startswith("http://127.0.0.1"))
        self.assertNotIn("sk-or-secret-999", _scrub_secrets("failed with sk-or-secret-999", ["sk-or-secret-999"]))

    def test_worker_heartbeat_loss_reports_failed_not_admin_cancelled(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            completed: list[tuple[str, dict[str, object]]] = []

            class FailingHeartbeatClient:
                def heartbeat(self, run_id: str, metrics: dict[str, object]) -> dict[str, object]:
                    raise WorkerError("HTTP 401 from heartbeat", status=401)

                def complete(self, run_id: str, payload: dict[str, object]) -> dict[str, object]:
                    completed.append((run_id, payload))
                    return payload

            def waiting_run_fn(*, lean_root, store, problems, cfg):
                for _ in range(40):
                    if not store.is_enabled():
                        break
                    time.sleep(0.02)
                return [RunOutcome(run_id="r-2", problem_id="OP-07", proved=False, attempts=0, stop_reason="disabled")]

            claimed = {
                "run": {
                    "id": "run-uuid-2",
                    "preset": "openrouter-qwen-coder",
                    "problem": "OP-07",
                    "dry_run": False,
                },
                "lease_token": "lease-xyz-456",
                "credentials": {"OPENROUTER_API_KEY": "sk-or-temp-2"},
            }
            execute_claimed_run(
                lean_root=LEAN_ROOT,
                store=store,
                client=FailingHeartbeatClient(),  # type: ignore[arg-type]
                claimed=claimed,
                heartbeat_interval_s=0.02,
                run_fn=waiting_run_fn,
            )
            self.assertEqual(len(completed), 1)
            _, payload = completed[0]
            self.assertEqual(payload["status"], "failed")
            self.assertEqual(payload["stop_reason"], "heartbeat_lost")

    def test_worker_cli_requires_worker_token_env(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("AUTORESEARCH_WORKER_TOKEN", None)
                rc = cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", tmp, "worker", "--once"])
                self.assertEqual(rc, 1)

    def test_vast_goedel_v3_args_launch_two_tier_offers_and_model_sanitization(self) -> None:
        seen_queries: list[dict[str, object]] = []
        launch_payloads: list[dict[str, object]] = []

        def fake_http(method, url, _headers, payload, _timeout):
            if method == "POST" and url.endswith("/bundles/"):
                seen_queries.append(payload)
                if payload.get("disk_bw"):
                    return {
                        "offers": [
                            {"id": 101, "gpu_name": "RTX PRO 5000", "gpu_ram": 49000, "dph_total": 0.50, "geolocation": "Beijing, CN"},
                            {"id": 102, "gpu_name": "RTX 6000Ada", "gpu_ram": 49140, "dph_total": 0.62, "geolocation": "Germany, DE"},
                        ]
                    }
                return {"offers": []}
            if method == "PUT" and "/asks/102/" in url:
                launch_payloads.append(payload)
                return {"new_contract": 77701}
            if method == "DELETE" and "/instances/77701/" in url:
                return {"success": True}
            raise AssertionError(f"Unexpected call: {method} {url}")

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            mgr = VastGPUManager("vast-key", store, http_fn=fake_http)
            preset = PRESETS["vast-goedel-v3-fp8"]
            offer = mgr.find_cheapest_offer(
                preset.vast_min_vram_mb,
                preset.vast_max_dph_usd,
                disk_gb=preset.vast_disk_gb,
                min_compute_cap=preset.vast_min_compute_cap,
                min_cuda=preset.vast_min_cuda,
                cpu_arch=preset.vast_cpu_arch,
            )
            self.assertEqual(offer.offer_id, 102)
            self.assertEqual(seen_queries[0]["cpu_arch"], {"eq": "amd64"})
            self.assertEqual(seen_queries[0]["compute_cap"], {"gte": 890})
            self.assertEqual(seen_queries[0]["cuda_max_good"], {"gte": 12.9})
            self.assertEqual(seen_queries[0]["direct_port_count"], {"gte": 1})
            self.assertEqual(seen_queries[0]["allocated_storage"], 120)

            inst_id = mgr.launch_instance(offer, preset, vllm_api_key="tok-123", label="stabileo-run-1")
            self.assertEqual(inst_id, 77701)
            lp = launch_payloads[0]
            self.assertEqual(lp["runtype"], "args")
            self.assertEqual(lp["label"], "stabileo-run-1")
            self.assertIn("--gdn-prefill-backend triton", str(lp["args_str"]))
            self.assertIn("--reasoning-parser qwen3", str(lp["args_str"]))
            self.assertNotIn("tok-123", str(lp["args_str"]))
            self.assertEqual(lp["env"]["VLLM_API_KEY"], "tok-123")  # type: ignore[index]

            for bad_model in ("bad; rm -rf /", "--host=0.0.0.0", "-flag"):
                with self.assertRaises(ProviderError):
                    mgr.launch_instance(offer, preset, vllm_api_key="tok-123", model_override=bad_model)

            # Log URL allowlist blocks SSRF / local file reads / arbitrary S3 buckets / userinfo / non-443 ports and redacts secrets.
            self.assertTrue(_is_allowed_vast_log_url("https://vast-logs.s3.amazonaws.com/abc.log"))
            self.assertTrue(_is_allowed_vast_log_url("https://console.vast.ai/logs/123"))
            self.assertFalse(_is_allowed_vast_log_url("https://arbitrary-bucket.s3.amazonaws.com/abc.log"))
            self.assertFalse(_is_allowed_vast_log_url("https://user@console.vast.ai/logs/123"))
            self.assertFalse(_is_allowed_vast_log_url("https://console.vast.ai:8443/logs/123"))
            self.assertFalse(_is_allowed_vast_log_url("http://169.254.169.254/latest/meta-data/"))
            self.assertFalse(_is_allowed_vast_log_url("file:///etc/passwd"))
            self.assertFalse(_is_allowed_vast_log_url("https://evil.example/vast.ai"))
            self.assertEqual(
                _redact_secrets("\x1b[31mBearer supersecretkey99\x1b[0m", ("supersecretkey99",)),
                "Bearer [REDACTED]",
            )

            mgr.destroy_instance(77701)
            self.assertIsNone(store.read_state()["active_vast_instance_id"])

    def test_forced_close_thinking_continuation_recovers_lean_proof(self) -> None:
        payloads: list[dict[str, object]] = []

        def fake_http(_method, _url, _headers, payload, _timeout):
            payloads.append(payload)
            if len(payloads) == 1:
                return {
                    "choices": [
                        {
                            "finish_reason": "length",
                            "message": {"content": "", "reasoning": "Let me analyze the inequality..."},
                        }
                    ],
                    "usage": {"prompt_tokens": 500, "completion_tokens": 8192},
                }
            return {
                "choices": [
                    {
                        "finish_reason": "stop",
                        "message": {
                            "content": "",
                            "reasoning": "```lean\ntheorem ok : True := by trivial\n```",
                        },
                    }
                ],
                "usage": {"prompt_tokens": 8692, "completion_tokens": 64},
            }

        client = OpenAICompatClient(
            base_url="http://127.0.0.1:8000/v1",
            model="PrincetonPLI/Goedel-Prover-V3-FP8",
            http_fn=fake_http,
            enable_forced_close=True,
            should_continue=lambda: True,
        )
        res = client.chat([{"role": "user", "content": "prove"}], max_tokens=8192)
        self.assertEqual(len(payloads), 2)
        self.assertTrue(payloads[1]["continue_final_message"])
        self.assertFalse(payloads[1]["add_generation_prompt"])
        self.assertIn(FORCED_CLOSE_THINKING, payloads[1]["messages"][-1]["reasoning"])  # type: ignore[index]
        self.assertIn("theorem ok : True := by trivial", res.content)
        self.assertEqual(res.completion_tokens, 8256)

        # Disabled when enable_forced_close=False (e.g., OpenRouter) or should_continue returns False.
        payloads.clear()
        off_client = OpenAICompatClient(
            base_url="http://127.0.0.1:8000/v1",
            model="qwen/qwen3-coder",
            http_fn=fake_http,
            enable_forced_close=True,
            should_continue=lambda: False,
        )
        off_client.chat([{"role": "user", "content": "prove"}], max_tokens=8192)
        self.assertEqual(len(payloads), 1)

    def test_sse_streaming_parser_reassembles_reasoning_content_and_usage(self) -> None:
        class FakeResp:
            def __init__(self, lines: list[bytes]) -> None:
                self._lines = list(lines)

            def readline(self, _limit: int = -1) -> bytes:
                return self._lines.pop(0) if self._lines else b""

            def __enter__(self):
                return self

            def __exit__(self, *_exc):
                return False

        good_lines = [
            b'data: {"choices":[{"delta":{"reasoning":"think "},"finish_reason":null}]}\n',
            b'data: {"choices":[{"delta":{"reasoning":"more"},"finish_reason":null}]}\n',
            b'data: {"choices":[{"delta":{"content":"```lean\\nexact rfl\\n```"},"finish_reason":"stop"}]}\n',
            b'data: {"choices":[],"usage":{"prompt_tokens":120,"completion_tokens":45}}\n',
            b"data: [DONE]\n",
        ]
        with patch("tools.autoresearch.providers._open_no_redirect", return_value=FakeResp(good_lines)):
            res = default_http_sse_chat("http://127.0.0.1:8000/v1/chat/completions", {}, {"model": "m", "messages": []})
        self.assertEqual(res["choices"][0]["finish_reason"], "stop")
        self.assertEqual(res["choices"][0]["message"]["reasoning"], "think more")
        self.assertEqual(res["choices"][0]["message"]["content"], "```lean\nexact rfl\n```")
        self.assertEqual(res["usage"]["completion_tokens"], 45)

        # Rejects SSE error events and truncated streams cleanly.
        with patch("tools.autoresearch.providers._open_no_redirect", return_value=FakeResp([b'data: {"error":{"message":"oom"}}\n'])):
            with self.assertRaises(ProviderError):
                default_http_sse_chat("http://127.0.0.1:8000/v1/chat/completions", {}, {"model": "m", "messages": []})
        with patch("tools.autoresearch.providers._open_no_redirect", return_value=FakeResp([b'data: {"choices":[{"delta":{"reasoning":"cut"}}]}\n'])):
            with self.assertRaises(ProviderError):
                default_http_sse_chat("http://127.0.0.1:8000/v1/chat/completions", {}, {"model": "m", "messages": []})

    def test_runner_recovers_after_transient_provider_error_on_same_gpu(self) -> None:
        prob = self._sample_problem()
        calls = [0]

        class FlakyClient:
            def chat(self, _messages, **_kwargs):
                calls[0] += 1
                if calls[0] == 1:
                    raise ProviderError("transient timeout")
                return CompletionResult(
                    "```lean\ndef MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by exact Nat.zero_le x\n```",
                    100,
                    25,
                    0.0,
                )

        def fake_verify(_root, _prob, _candidate, _timeout):
            return VerifyResult(True, "proved", "'op99_pos' does not depend on any axioms")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(preset=PRESETS["local-openai"], rounds=1, samples_per_round=2)
            outcome = run_problem_loop(
                lean_root=tmp_root,
                store=store,
                problem=prob,
                cfg=cfg,
                client_factory=lambda: FlakyClient(),  # type: ignore[arg-type]
                verify_fn=fake_verify,
            )
            self.assertTrue(outcome.proved)
            self.assertEqual(outcome.attempts, 2)

    def test_execute_claimed_run_forwards_workers_and_resolves_relative_proof_from_lean_root(self) -> None:
        from tools.autoresearch.worker import execute_claimed_run

        with tempfile.TemporaryDirectory() as tmp:
            lean_root = Path(tmp) / "lean_tree"
            (lean_root / "structlean").mkdir(parents=True)
            (lean_root / "structlean" / "OPEN_PROBLEMS.md").write_text(
                "## OP-07: Sample\n```lean\ntheorem op07_demo : True := by sorry\n```\n",
                encoding="utf-8",
            )
            rel_out = Path("AutoresearchOut/OP_07_demo.lean")
            full_out = lean_root / rel_out
            full_out.parent.mkdir(parents=True, exist_ok=True)
            full_out.write_text("import Mathlib\ntheorem op07_demo : True := by trivial\n", encoding="utf-8")

            captured_cfg: list[RunConfig] = []
            completed_payloads: list[dict[str, object]] = []

            class FakeClient:
                def heartbeat(self, _run_id, _payload):
                    return {"should_stop": False}

                def complete(self, _run_id, payload):
                    completed_payloads.append(payload)

            def fake_run_fn(*, lean_root, store, problems, cfg):
                captured_cfg.append(cfg)
                return [
                    RunOutcome(
                        run_id="run-1",
                        problem_id="OP-07",
                        proved=True,
                        attempts=2,
                        stop_reason="proved",
                        output_file=rel_out,
                        axioms=["propext"],
                    )
                ]

            store = StateStore(Path(tmp) / "state")
            claimed = {
                "run": {
                    "id": "run-uuid-1",
                    "preset": "local-openai",
                    "problem": "OP-07",
                    "workers": 6,
                    "rounds": 2,
                    "samples_per_round": 4,
                    "dry_run": True,
                },
                "lease_token": "lease-abc",
                "credentials": {},
            }
            execute_claimed_run(
                lean_root=lean_root,
                store=store,
                client=FakeClient(),  # type: ignore[arg-type]
                claimed=claimed,
                max_workers=4,
                run_fn=fake_run_fn,
            )
            self.assertEqual(len(captured_cfg), 1)
            self.assertEqual(captured_cfg[0].workers, 4)  # capped by worker max_workers=4
            self.assertEqual(len(completed_payloads), 1)
            self.assertIn("theorem op07_demo", str(completed_payloads[0].get("proof_code", "")))
            self.assertEqual(completed_payloads[0].get("axioms"), ["propext"])

    def test_parallel_workers_pick_best_diagnostic_and_stop_on_proof(self) -> None:
        prob = self._sample_problem()
        lock = __import__("threading").Lock()
        round_calls = {"n": 0}
        seen_prompts: list[str] = []

        class ParallelClient:
            def chat(self, messages, **_kwargs):
                with lock:
                    seen_prompts.append(messages[1]["content"])
                    idx = round_calls["n"]
                    round_calls["n"] += 1
                # Round 1: 4 parallel samples (mix of signature_rejected and concise lean_error)
                if idx < 4:
                    if idx == 1:
                        return CompletionResult("```lean\nlean_short\n```", 50, 20, 0.0)
                    return CompletionResult("```lean\nsig_bad\n```", 50, 20, 0.0)
                # Round 2: prove it!
                return CompletionResult("```lean\nproved_ok\n```", 50, 20, 0.0)

        def fake_verify(_root, _prob, candidate, _timeout):
            if "proved_ok" in candidate:
                return VerifyResult(True, "proved", "ok", axioms=["propext", "Classical.choice"])
            if "lean_short" in candidate:
                return VerifyResult(False, "lean_error", "dsimp failed")
            return VerifyResult(False, "signature_rejected", "altered signature long message")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            out_dir = tmp_root / "custom_proofs"
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(
                preset=PRESETS["local-openai"],
                rounds=2,
                samples_per_round=4,
                workers=4,
                output_dir=out_dir,
            )
            outcomes = run_problems_loop(
                lean_root=tmp_root,
                store=store,
                problems=[prob],
                cfg=cfg,
                client_factory=lambda: ParallelClient(),  # type: ignore[arg-type]
                verify_fn=fake_verify,
            )
            self.assertTrue(outcomes[0].proved)
            self.assertIsNotNone(outcomes[0].output_file)
            self.assertEqual(outcomes[0].output_file.parent, out_dir)
            self.assertEqual(outcomes[0].axioms, ["propext", "Classical.choice"])
            # Round 2 prompts should repair the concise `lean_error` rather than `signature_rejected`.
            self.assertTrue(any("dsimp failed" in p for p in seen_prompts[4:]))

    def test_cross_midnight_max_gpu_minutes_per_run_circuit_breaker(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            store.append_event(
                ConsumptionEvent(
                    timestamp="2026-12-06T23:50:00Z",
                    run_id="run-overnight",
                    problem_id="OP-09",
                    provider="vast",
                    model="PrincetonPLI/Goedel-Prover-V3-FP8",
                    gpu_seconds=3600.0,
                    gpu_usd=0.60,
                    status="gpu_tick",
                )
            )
            # On the next UTC day, daily GPU minutes reset to 0, but per-run GPU minutes stay 60m!
            ok, reason = store.check_budget(
                BudgetPolicy(
                    max_usd_per_run=15.0,
                    max_usd_per_day=15.0,
                    max_gpu_minutes_per_day=1440.0,
                    max_gpu_minutes_per_run=60.0,
                ),
                "run-overnight",
                today="2026-12-07",
            )
            self.assertFalse(ok)
            self.assertIn("per-run GPU time cap", reason)

    def test_provider_unreachable_circuit_breaker_stops_loop_until_budget(self) -> None:
        prob1 = self._sample_problem()
        prob2 = OpenProblem(
            problem_id="OP-98",
            title="Second Sample",
            difficulty="Open — Easy",
            lean_block=prob1.lean_block.replace("op99_pos", "op98_pos"),
            theorem_name="op98_pos",
            theorem_signature=prob1.theorem_signature.replace("op99_pos", "op98_pos"),
            spec_preamble=prob1.spec_preamble,
            preamble_decl_names=prob1.preamble_decl_names,
        )
        calls = {"n": 0}

        class DeadClient:
            def chat(self, _messages, **_kwargs):
                calls["n"] += 1
                raise ProviderError("Connection refused (evicted host)")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(
                preset=PRESETS["local-openai"],
                rounds=1,
                samples_per_round=2,
                workers=1,
                loop_until_budget=True,
            )
            outcomes = run_problems_loop(
                lean_root=tmp_root,
                store=store,
                problems=[prob1, prob2],
                cfg=cfg,
                client_factory=lambda: DeadClient(),  # type: ignore[arg-type]
                verify_fn=lambda *_args: VerifyResult(False, "lean_error", "unreachable"),
            )
            # Threshold is max(8, samples_per_round * 2) = 8; must trip cleanly across problems & passes!
            self.assertEqual(calls["n"], 8)
            self.assertTrue(outcomes[-1].stop_reason.startswith("provider_unreachable"))
            self.assertFalse(any(o.proved for o in outcomes))

    def test_worker_marks_provider_unreachable_as_failed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            lean_root = Path(tmp) / "lean_tree"
            (lean_root / "structlean").mkdir(parents=True)
            (lean_root / "structlean" / "OPEN_PROBLEMS.md").write_text(
                "## OP-07: Sample\n```lean\ntheorem op07_demo : True := by sorry\n```\n",
                encoding="utf-8",
            )
            completed_payloads: list[dict[str, object]] = []

            class FakeClient:
                def heartbeat(self, _run_id, _payload):
                    return {"should_stop": False}

                def complete(self, _run_id, payload):
                    completed_payloads.append(payload)

            def fake_run_fn(*, lean_root, store, problems, cfg):
                return [
                    RunOutcome(
                        run_id="run-dead",
                        problem_id="OP-07",
                        proved=False,
                        attempts=8,
                        stop_reason="provider_unreachable (8 consecutive provider errors)",
                    )
                ]

            store = StateStore(Path(tmp) / "state")
            claimed = {
                "run": {
                    "id": "run-uuid-dead",
                    "preset": "local-openai",
                    "problem": "OP-07",
                    "rounds": 2,
                    "samples_per_round": 4,
                    "dry_run": False,
                },
                "lease_token": "lease-dead",
                "credentials": {},
            }
            execute_claimed_run(
                lean_root=lean_root,
                store=store,
                client=FakeClient(),  # type: ignore[arg-type]
                claimed=claimed,
                run_fn=fake_run_fn,
            )
            self.assertEqual(len(completed_payloads), 1)
            self.assertEqual(completed_payloads[0]["status"], "failed")
            self.assertIn("provider_unreachable", str(completed_payloads[0]["stop_reason"]))

    def test_cli_run_accepts_parallel_and_loop_flags_in_dry_run(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_dir = Path(tmp) / "state"
            out_dir = Path(tmp) / "out"
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "on"]), 0)
            rc = cli_main(
                [
                    "--lean-root",
                    str(LEAN_ROOT),
                    "--state-dir",
                    str(state_dir),
                    "run",
                    "--preset",
                    "local-openai",
                    "--problem",
                    "OP-07",
                    "--workers",
                    "4",
                    "--max-gpu-minutes-per-run",
                    "1440",
                    "--output-dir",
                    str(out_dir),
                    "--loop-until-budget",
                    "--dry-run",
                ]
            )
            self.assertEqual(rc, 0)
            bad_rc = cli_main(
                [
                    "--lean-root",
                    str(LEAN_ROOT),
                    "--state-dir",
                    str(state_dir),
                    "run",
                    "--workers",
                    "0",
                    "--dry-run",
                ]
            )
            self.assertEqual(bad_rc, 2)

    def test_parallel_in_flight_success_prevents_false_provider_unreachable(self) -> None:
        import threading

        prob = self._sample_problem()
        lock = threading.Lock()
        barrier = threading.Barrier(2)
        state = {"n": 0}

        class RecoveringParallelClient:
            def chat(self, _messages, **_kwargs):
                with lock:
                    idx = state["n"]
                    state["n"] += 1
                # samples=3, workers=3, rounds=4 (threshold = max(8, 6) = 8):
                # R1: 3 errors (streak=3), R2: 3 errors (streak=6),
                # R3: 2 errors hit streak=8 (setting round_stop) while the 3rd in-flight worker succeeds
                # and resets streak=0 -> R4 continues and proves the theorem.
                if idx < 6:
                    raise ProviderError("transient 502")
                if idx in (6, 7):
                    if idx == 7:
                        barrier.wait(timeout=5)
                    raise ProviderError("transient 502")
                if idx == 8:
                    barrier.wait(timeout=5)
                    # Give the 2 failing workers a brief moment to record streak=8 before returning success.
                    import time as _time

                    _time.sleep(0.05)
                    return CompletionResult("```lean\npartial_attempt\n```", 20, 10, 0.0)
                return CompletionResult("```lean\nproved_ok\n```", 20, 10, 0.0)

        def fake_verify(_root, _prob, candidate, _timeout):
            if "proved_ok" in candidate:
                return VerifyResult(True, "proved", "ok")
            return VerifyResult(False, "lean_error", "minor error")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(
                preset=PRESETS["local-openai"],
                rounds=4,
                samples_per_round=3,
                workers=3,
            )
            outcomes = run_problems_loop(
                lean_root=tmp_root,
                store=store,
                problems=[prob],
                cfg=cfg,
                client_factory=lambda: RecoveringParallelClient(),  # type: ignore[arg-type]
                verify_fn=fake_verify,
            )
            self.assertTrue(outcomes[0].proved)
            self.assertEqual(outcomes[0].stop_reason, "proved")

    def test_write_proof_exclusive_never_follows_symlink_or_clobbers(self) -> None:
        from tools.autoresearch.runner import _write_proof_exclusive

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            sentinel = tmp_path / "important.txt"
            sentinel.write_text("DO_NOT_OVERWRITE", encoding="utf-8")
            out_dir = tmp_path / "proofs"
            out_dir.mkdir()
            (out_dir / "OP_07_run-abc.lean").symlink_to(sentinel)

            written = _write_proof_exclusive(out_dir, "OP_07_run-abc", "theorem ok : True := trivial\n")
            self.assertNotEqual(written.name, "OP_07_run-abc.lean")
            self.assertFalse(written.is_symlink())
            self.assertEqual(sentinel.read_text(encoding="utf-8"), "DO_NOT_OVERWRITE")
            self.assertIn("theorem ok", written.read_text(encoding="utf-8"))

            sym_dir = tmp_path / "sym_proofs"
            sym_dir.symlink_to(out_dir)
            with self.assertRaises(OSError):
                _write_proof_exclusive(sym_dir, "OP_08_run-xyz", "theorem bad : True := trivial\n")

    def test_check_budget_fails_closed_on_nonfinite_or_negative_caps(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            for bad in (float("nan"), float("inf"), -5.0):
                ok, reason = store.check_budget(BudgetPolicy(max_gpu_minutes_per_run=bad), "run-bad")
                self.assertFalse(ok)
                self.assertIn("invalid budget policy", reason)

    def test_loop_until_budget_stops_on_wall_clock_gpu_cap(self) -> None:
        prob = self._sample_problem()
        clock = {"t": 100.0}

        def fake_monotonic() -> float:
            clock["t"] += 20.0
            return clock["t"]

        class NeverProvesClient:
            def chat(self, _messages, **_kwargs):
                return CompletionResult("```lean\nstill_bad\n```", 10, 10, 0.0)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            store = StateStore(tmp_root / ".autoresearch")
            store.set_enabled(True)
            cfg = RunConfig(
                preset=PRESETS["local-openai"],
                budget=BudgetPolicy(max_gpu_minutes_per_run=1.0),
                rounds=5,
                samples_per_round=2,
                workers=1,
                loop_until_budget=True,
            )
            outcomes = run_problems_loop(
                lean_root=tmp_root,
                store=store,
                problems=[prob],
                cfg=cfg,
                client_factory=lambda: NeverProvesClient(),  # type: ignore[arg-type]
                verify_fn=lambda *_args: VerifyResult(False, "lean_error", "nope"),
                monotonic_fn=fake_monotonic,
            )
            self.assertEqual(len(outcomes), 1)
            self.assertIn("per-run GPU time cap", outcomes[0].stop_reason)
            self.assertLess(outcomes[0].attempts, 10)

    def test_parses_curated_useful_targets_and_rejects_vacuous_placeholders(self) -> None:
        useful_path = LEAN_ROOT / "structlean" / "USEFUL_TARGETS.md"
        targets = parse_open_problems(useful_path)
        ids = [t.problem_id for t in targets]
        self.assertEqual(
            ids,
            [
                "CERT-01",
                "CERT-02",
                "CERT-03",
                "CERT-04",
                "CERT-05",
                "CERT-06",
                "CERT-07",
                "CERT-08",
                "BLAST-01",
                "BLAST-02",
                "BLAST-03",
                "BLAST-04",
                "HSR-01",
                "HSR-02",
                "DAM-01",
                "DAM-02",
                "CODE-01",
                "CODE-02",
                "CODE-03",
                "CODE-04",
            ],
        )
        for target in targets:
            stripped = strip_lean_comments(target.lean_block)
            self.assertNotIn("→ True", stripped, f"{target.problem_id} must not be vacuous")
            self.assertNotIn("∧ True", stripped, f"{target.problem_id} must not have True placeholder")
            # Replacing `sorry` with a dummy tactic must pass candidate hygiene (no forbidden tokens/preambles)
            fake_proof = target.lean_block.replace("sorry", "trivial")
            ok, status, reason = check_candidate_hygiene(target, fake_proof)
            self.assertTrue(ok, f"{target.problem_id} failed hygiene: {status} ({reason})")

        # Verify OP-07 and OP-08 in OPEN_PROBLEMS.md no longer contain vacuous True conclusions
        open_probs = {p.problem_id: p for p in parse_open_problems(LEAN_ROOT / "structlean" / "OPEN_PROBLEMS.md")}
        self.assertNotIn("→ True", strip_lean_comments(open_probs["OP-07"].lean_block))
        self.assertNotIn("∧ True", strip_lean_comments(open_probs["OP-08"].lean_block))
        self.assertIn("op08SwingEnergy", open_probs["OP-08"].preamble_decl_names)

    def test_cli_problems_file_and_stub_hygiene_gate(self) -> None:
        self.assertEqual(
            resolve_problems_path(LEAN_ROOT, None),
            LEAN_ROOT / "structlean" / "OPEN_PROBLEMS.md",
        )
        self.assertEqual(
            resolve_problems_path(LEAN_ROOT, "structlean/USEFUL_TARGETS.md"),
            LEAN_ROOT / "structlean" / "USEFUL_TARGETS.md",
        )
        with tempfile.TemporaryDirectory() as tmp:
            state_dir = Path(tmp) / "state"
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "problems",
                        "--problems-file",
                        "structlean/USEFUL_TARGETS.md",
                    ]
                ),
                0,
            )
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "problems",
                        "--problems-file",
                        "structlean/DOES_NOT_EXIST.md",
                    ]
                ),
                2,
            )
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "on"]), 0)
            self.assertEqual(
                cli_main(
                    [
                        "--lean-root",
                        str(LEAN_ROOT),
                        "--state-dir",
                        str(state_dir),
                        "run",
                        "--preset",
                        "vast-goedel-v3-fp8",
                        "--problems-file",
                        "structlean/USEFUL_TARGETS.md",
                        "--problem",
                        "CERT-01,BLAST-03,CODE-01",
                        "--dry-run",
                    ]
                ),
                0,
            )
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "off"]), 0)

        bad_stub = OpenProblem(
            problem_id="BAD-01",
            title="Forbidden namespace in stub",
            difficulty="Open",
            lean_block="namespace Bad\ntheorem bad_thm : True := by\n  sorry\nend Bad",
            theorem_name="bad_thm",
            theorem_signature="theorem bad_thm : True",
        )
        res = verify_problem_stub(LEAN_ROOT, bad_stub)
        self.assertFalse(res.ok)
        self.assertEqual(res.status, "signature_rejected")

    def test_worker_resolves_useful_target_ids_from_curated_pack(self) -> None:
        completed: list[dict] = []

        class StubClient:
            def heartbeat(self, _run_id, _metrics):
                return {"should_stop": False}

            def complete(self, _run_id, payload):
                completed.append(payload)
                return {}

        seen_ids: list[str] = []

        def fake_run_fn(*, lean_root, store, problems, cfg):
            seen_ids.extend(p.problem_id for p in problems)
            return [RunOutcome(run_id="r1", problem_id=p.problem_id, proved=False, attempts=1, stop_reason="done") for p in problems]

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            claimed = {
                "lease_token": "lease-1",
                "credentials": {},
                "run": {
                    "id": "run-useful-1",
                    "preset": "local-openai",
                    "problem": "CERT-01,CODE-02",
                    "dry_run": True,
                },
            }
            execute_claimed_run(
                lean_root=LEAN_ROOT,
                store=store,
                client=StubClient(),  # type: ignore[arg-type]
                claimed=claimed,
                run_fn=fake_run_fn,
            )
        self.assertEqual(seen_ids, ["CERT-01", "CODE-02"])
        self.assertEqual(len(completed), 1)
        self.assertEqual(completed[0]["status"], "completed")

        # Empty comma tokens must be rejected cleanly
        bad_completed: list[dict] = []

        class RejectStubClient:
            def heartbeat(self, _run_id, _metrics):
                return {"should_stop": False}

            def complete(self, _run_id, payload):
                bad_completed.append(payload)
                return {}

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            execute_claimed_run(
                lean_root=LEAN_ROOT,
                store=store,
                client=RejectStubClient(),  # type: ignore[arg-type]
                claimed={
                    "lease_token": "lease-2",
                    "credentials": {},
                    "run": {
                        "id": "run-useful-bad",
                        "preset": "local-openai",
                        "problem": "CERT-01,,CODE-02",
                        "dry_run": True,
                    },
                },
                run_fn=fake_run_fn,
            )
        self.assertEqual(bad_completed[0]["status"], "failed")
        self.assertEqual(bad_completed[0]["stop_reason"], "unknown_problem")

    def test_anthropic_client_chat_pricing_and_redaction(self) -> None:
        seen: list[tuple[str, dict, dict]] = []

        def fake_http(method, url, headers, payload, _timeout):
            seen.append((url, headers, payload))
            return {
                "content": [
                    {"type": "thinking", "thinking": "check proof"},
                    {"type": "text", "text": "```lean\ntheorem ok : True := by trivial\n```"},
                ],
                "usage": {
                    "input_tokens": 500,
                    "cache_creation_input_tokens": 1000,
                    "cache_read_input_tokens": 2000,
                    "output_tokens": 400,
                },
            }

        preset = PRESETS["anthropic-sonnet-5-5"]
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "sk-ant-secret-key-9999"}):
            client = make_anthropic_client(preset, preset.model, http_fn=fake_http)
            res = client.chat([{"role": "system", "content": "sys"}, {"role": "user", "content": "prove"}])
            env = _sanitized_lean_env()
            self.assertNotIn("ANTHROPIC_API_KEY", env)
            self.assertNotIn("sk-ant-secret-key-9999", _redact_secrets("err sk-ant-secret-key-9999"))

        self.assertEqual(seen[0][0], "https://api.anthropic.com/v1/messages")
        self.assertEqual(seen[0][1]["x-api-key"], "sk-ant-secret-key-9999")
        self.assertEqual(seen[0][2]["system"][0]["cache_control"], {"type": "ephemeral"})
        self.assertEqual(res.prompt_tokens, 3500)
        self.assertEqual(res.completion_tokens, 400)
        self.assertEqual(res.reasoning_chars, len("check proof"))
        # 500*2 + 1000*2.5 + 2000*0.10 + 400*10 = 7700 / 1e6 = 0.0077
        self.assertAlmostEqual(res.api_usd, 0.0077, places=6)

    def test_anthropic_tool_loop_repairs_verifies_and_bills_ledger(self) -> None:
        calls = [0]
        seen_payloads: list[dict] = []

        def fake_http(_method, _url, _headers, payload, _timeout):
            calls[0] += 1
            seen_payloads.append(payload)
            if calls[0] == 1:
                return {
                    "content": [
                        {
                            "type": "tool_use",
                            "id": "toolu_1",
                            "name": "check_lean",
                            "input": {
                                "code": "def MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by\n  bad_tactic"
                            },
                        }
                    ],
                    "usage": {"input_tokens": 600, "cache_creation_input_tokens": 800, "output_tokens": 300},
                }
            return {
                "content": [
                    {
                        "type": "tool_use",
                        "id": "toolu_2",
                        "name": "check_lean",
                        "input": {
                            "code": "def MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by\n  exact Nat.zero_le x"
                        },
                    }
                ],
                "usage": {"input_tokens": 200, "cache_read_input_tokens": 1400, "output_tokens": 250},
            }

        def fake_verify(_lean_root, _problem, cand, _timeout_s):
            if "bad_tactic" in cand:
                return VerifyResult(ok=False, status="lean_error", diagnostics="unknown tactic `bad_tactic`")
            return VerifyResult(
                ok=True,
                status="proved",
                diagnostics="'op99_pos' depends on axioms: [propext, Classical.choice, Quot.sound]",
                axioms=("Classical.choice", "Quot.sound", "propext"),
            )

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = StateStore(root / ".autoresearch")
            store.set_enabled(True)
            preset = PRESETS["anthropic-sonnet-5-5"]
            cfg = RunConfig(
                preset=preset,
                budget=BudgetPolicy(max_usd_per_run=1.0, max_usd_per_day=5.0, max_attempts_per_problem=6),
                rounds=1,
                samples_per_round=1,
                output_dir=root / "out",
            )
            client = AnthropicClient(
                model=preset.model,
                api_key="sk-ant-test-123456",
                input_usd_per_mtok=preset.input_usd_per_mtok,
                output_usd_per_mtok=preset.output_usd_per_mtok,
                cache_write_usd_per_mtok=preset.cache_write_usd_per_mtok,
                cache_read_usd_per_mtok=preset.cache_read_usd_per_mtok,
                http_fn=fake_http,
                should_continue=store.is_enabled,
            )
            outcome = run_problem_loop(
                lean_root=LEAN_ROOT,
                store=store,
                problem=self._sample_problem(),
                cfg=cfg,
                client_factory=lambda: client,
                verify_fn=fake_verify,
            )
            self.assertTrue(outcome.proved)
            self.assertEqual(outcome.attempts, 2)
            self.assertIsNotNone(outcome.output_file)
            self.assertTrue(outcome.output_file.is_file())
            self.assertIn("exact Nat.zero_le x", outcome.output_file.read_text(encoding="utf-8"))
            self.assertEqual(len(seen_payloads), 2)
            # Second turn must carry the Lean error tool_result back to Claude
            self.assertIn("bad_tactic", str(seen_payloads[1]["messages"][-1]))
            summary = store.summary()
            self.assertIn("anthropic", summary["usd_by_provider"])
            self.assertGreater(summary["usd_by_provider"]["anthropic"], 0.0)
            self.assertEqual(summary["proved_problems"], ["OP-99"])

    def test_anthropic_tool_loop_halts_on_budget_cap(self) -> None:
        calls = [0]

        def expensive_http(_method, _url, _headers, _payload, _timeout):
            calls[0] += 1
            return {
                "content": [
                    {
                        "type": "tool_use",
                        "id": f"toolu_{calls[0]}",
                        "name": "check_lean",
                        "input": {"code": "def MyPos (x : Nat) : Prop := 0 ≤ x\ntheorem op99_pos (x : Nat) : MyPos x := by bad"},
                    }
                ],
                "usage": {"input_tokens": 50_000, "output_tokens": 20_000},  # $0.30 on Sonnet 5.5
            }

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = StateStore(root / ".autoresearch")
            store.set_enabled(True)
            preset = PRESETS["anthropic-sonnet-5-5"]
            cfg = RunConfig(
                preset=preset,
                budget=BudgetPolicy(max_usd_per_run=0.25, max_usd_per_day=5.0, max_attempts_per_problem=10),
                rounds=1,
                samples_per_round=1,
            )
            client = AnthropicClient(
                model=preset.model,
                api_key="sk-ant-test-123456",
                input_usd_per_mtok=preset.input_usd_per_mtok,
                output_usd_per_mtok=preset.output_usd_per_mtok,
                http_fn=expensive_http,
            )
            outcome = run_problem_loop(
                lean_root=LEAN_ROOT,
                store=store,
                problem=self._sample_problem(),
                cfg=cfg,
                client_factory=lambda: client,
                verify_fn=lambda _r, _p, _c, _t: VerifyResult(ok=False, status="lean_error", diagnostics="err"),
            )
            self.assertFalse(outcome.proved)
            self.assertEqual(calls[0], 1)
            self.assertIn("per-run budget", outcome.stop_reason)

    def test_cli_defaults_to_anthropic_sonnet_and_lists_presets(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_dir = str(Path(tmp) / "state")
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", state_dir, "presets"]), 0)
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", state_dir, "on"]), 0)
            rc = cli_main(
                [
                    "--lean-root",
                    str(LEAN_ROOT),
                    "--state-dir",
                    state_dir,
                    "run",
                    "--problem",
                    "OP-07",
                    "--dry-run",
                ]
            )
            self.assertEqual(rc, 0)
            self.assertEqual(PRESETS["anthropic-sonnet-5-5"].provider, "anthropic")
            self.assertEqual(PRESETS["anthropic-opus-5-5"].provider, "anthropic")


if __name__ == "__main__":
    unittest.main()
