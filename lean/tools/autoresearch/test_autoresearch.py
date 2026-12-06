"""Unit tests for the Stabileo Autoresearch loop (100% mocked, $0 spent)."""

from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from tools.autoresearch.cli import main as cli_main
from tools.autoresearch.config import PRESETS, BudgetPolicy, RunConfig
from tools.autoresearch.ledger import ConsumptionEvent, StateStore, utc_now
from tools.autoresearch.providers import CompletionResult, OpenAICompatClient, ProviderError, VastGPUManager
from tools.autoresearch.runner import run_problem_loop
from tools.autoresearch.verifier import (
    OpenProblem,
    VerifyResult,
    check_candidate_hygiene,
    extract_lean_candidate,
    parse_open_problems,
)

LEAN_ROOT = Path(__file__).resolve().parents[2]


class AutoresearchTests(unittest.TestCase):
    def _sample_problem(self) -> OpenProblem:
        return OpenProblem(
            problem_id="OP-99",
            title="Test positivity bound",
            difficulty="Open — Test",
            lean_block="theorem op99_pos (x : Nat) : 0 ≤ x := by\n  sorry",
            theorem_name="op99_pos",
            theorem_signature="theorem op99_pos (x : Nat) : 0 ≤ x",
        )

    def test_parses_all_12_open_problems_from_manifesto(self) -> None:
        problems = parse_open_problems(LEAN_ROOT / "structlean" / "OPEN_PROBLEMS.md")
        ids = [p.problem_id for p in problems]
        self.assertEqual(ids, [f"OP-{i:02d}" for i in range(1, 13)])
        self.assertTrue(all(p.theorem_name.startswith("op") for p in problems))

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

    def test_hygiene_rejects_sorry_axioms_and_signature_tampering(self) -> None:
        prob = self._sample_problem()
        ok, status, _ = check_candidate_hygiene(prob, "theorem op99_pos (x : Nat) : 0 ≤ x := by\n  sorry")
        self.assertFalse(ok)
        self.assertEqual(status, "sorry_rejected")

        ok, status, _ = check_candidate_hygiene(prob, "axiom cheat : True\ntheorem op99_pos (x : Nat) : 0 ≤ x := by\n  exact Nat.zero_le x")
        self.assertFalse(ok)
        self.assertEqual(status, "axiom_rejected")

        ok, status, _ = check_candidate_hygiene(prob, "theorem op99_pos (x : Nat) : x = x := by\n  rfl")
        self.assertFalse(ok)
        self.assertEqual(status, "signature_rejected")

        ok, status, _ = check_candidate_hygiene(prob, "theorem op99_pos (x : Nat) : 0 ≤ x := by\n  exact Nat.zero_le x")
        self.assertTrue(ok)
        self.assertEqual(status, "ok")

    def test_extract_lean_candidate_prefers_last_fence(self) -> None:
        text = "Sketch:\n```lean\ntheorem a : True := by sorry\n```\nFinal:\n```lean4\ntheorem b : True := by trivial\n```"
        self.assertEqual(extract_lean_candidate(text), "theorem b : True := by trivial")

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

    def test_vast_gpu_guaranteed_teardown_even_on_exception(self) -> None:
        destroyed: list[int] = []

        def fake_http(method, url, _headers, _payload, _timeout):
            if method == "POST" and url.endswith("/bundles/"):
                return {"offers": [{"id": 555, "gpu_name": "L40S", "gpu_ram": 48000, "dph_total": 0.78}]}
            if method == "PUT" and "/asks/555/" in url:
                return {"new_contract": 98765}
            if method == "GET" and "/instances/98765/" in url:
                return {"instances": {"public_ipaddr": "1.2.3.4", "ports": {"8000/tcp": [{"HostPort": "18000"}]}}}
            if method == "GET" and url == "http://1.2.3.4:18000/v1/models":
                return {"data": [{"id": "PrincetonPLI/Goedel-Prover-V3-FP8"}]}
            if method == "DELETE" and "/instances/98765/" in url:
                destroyed.append(98765)
                return {"success": True}
            raise AssertionError(f"Unexpected call: {method} {url}")

        with tempfile.TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp))
            store.set_enabled(True)
            mgr = VastGPUManager("vast-test-key", store, http_fn=fake_http, sleep_fn=lambda _: None)
            with self.assertRaises(RuntimeError):
                with mgr.ephemeral_gpu(PRESETS["vast-goedel-v3-fp8"]) as gpu:
                    self.assertEqual(gpu.instance_id, 98765)
                    self.assertEqual(store.read_state()["active_vast_instance_id"], 98765)
                    raise RuntimeError("boom inside proving loop")
            self.assertEqual(destroyed, [98765])
            self.assertIsNone(store.read_state()["active_vast_instance_id"])

    def test_compiler_feedback_loop_recovers_on_round_2_and_tracks_spend(self) -> None:
        prob = self._sample_problem()
        calls: list[list[dict[str, str]]] = []

        class FakeClient:
            def chat(self, messages, **_kwargs):
                calls.append(messages)
                if len(calls) == 1:
                    return CompletionResult("```lean\ntheorem op99_pos (x : Nat) : 0 ≤ x := by\n  bad_tactic\n```", 100, 30, 0.001)
                return CompletionResult("```lean\ntheorem op99_pos (x : Nat) : 0 ≤ x := by\n  exact Nat.zero_le x\n```", 150, 40, 0.002)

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
                cli_main([
                    "--lean-root", str(LEAN_ROOT),
                    "--state-dir", str(state_dir),
                    "run", "--preset", "vast-goedel-v3-fp8", "--problem", "OP-07", "--dry-run",
                ]),
                0,
            )
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "status", "--json"]), 0)
            self.assertEqual(cli_main(["--lean-root", str(LEAN_ROOT), "--state-dir", str(state_dir), "off"]), 0)
            self.assertFalse(StateStore(state_dir).is_enabled())

    def test_vast_manager_requires_api_key(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ProviderError):
                VastGPUManager("", StateStore(Path(tmp)))


if __name__ == "__main__":
    unittest.main()
