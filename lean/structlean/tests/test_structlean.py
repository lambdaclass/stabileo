#!/usr/bin/env python3
"""Unit and integration tests for StructLean indexer and evaluation harness."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = REPO_ROOT / "structlean" / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import build_benchmark as bb  # noqa: E402
import eval_harness as eh  # noqa: E402


class TestStructLeanIndexer(unittest.TestCase):
    def test_roman_numerals_through_future_papers(self) -> None:
        self.assertEqual(bb.int_to_roman(1), "I")
        self.assertEqual(bb.int_to_roman(11), "XI")
        self.assertEqual(bb.int_to_roman(12), "XII")
        self.assertEqual(bb.int_to_roman(14), "XIV")
        self.assertEqual(bb.int_to_roman(15), "XV")
        self.assertEqual(bb.int_to_roman(16), "XVI")

    def test_discipline_inference_all_16_plus_fallback(self) -> None:
        cases = [
            ("10-frictional-limit-analysis", "FrictionalDuality", "masonry_limit_analysis"),
            ("06-rocking-overturning", "RockingOverturning", "rocking_dynamics"),
            ("07-friction-pendulum-arias", "FrictionIsolator", "base_isolation"),
            ("04-hysteretic-seismic-arias", "HystereticSeismic", "hysteretic_seismic"),
            ("05-mdof-soft-story-spine", "MDOFSeismic", "mdof_buildings"),
            ("06-cyclic-degradation-collapse", "CyclicCollapse", "cyclic_degradation"),
            ("07-progressive-collapse", "ProgressiveCollapse", "progressive_collapse"),
            ("11-geomechanics-limit-analysis", "GeomechanicsLimit", "geomechanics"),
            ("09-buckling-snapthrough", "BucklingSnapThrough", "buckling_stability"),
            ("12-certified-truss-opt", "CertifiedTrussOpt", "truss_optimization"),
            ("11-aeroelastic-wind", "AeroelasticWind", "aeroelastic_wind"),
            ("safe-zones", "SafeZones", "safe_zones"),
            ("12-crowd-lockin", "CrowdLockin", "crowd_lockin"),
            ("13-fatigue-fracture", "FatigueFracture", "fatigue_fracture"),
            ("14-structural-fire-cooling", "StructuralFire", "structural_fire"),
            ("13-tensegrity-cables", "TensegrityCables", "tensegrity_cables"),
            ("16-blast-impulse-curves", "BlastImpulse", "blast_impulse_curves"),
        ]
        for slug, lib, expected in cases:
            self.assertEqual(bb.infer_discipline(slug, lib), expected)

    def test_let_in_return_type_signature_split(self) -> None:
        decl = (
            "theorem demo {a b : ℝ} (ha : 0 < a) :\n"
            "    let c := a + b\n"
            "    let d : ℝ := c ^ 2\n"
            "    0 ≤ d := by\n"
            "  dsimp only [d]; positivity"
        )
        idx = bb.find_proof_assign_index(decl)
        self.assertGreater(idx, 0)
        sig = decl[:idx].rstrip()
        self.assertTrue(sig.endswith("0 ≤ d"))
        self.assertIn("let c := a + b", sig)

    def test_equation_compiler_split(self) -> None:
        decl = (
            "lemma eq_demo : ∀ n : ℕ, n = n\n"
            "  | 0 => rfl\n"
            "  | n + 1 => rfl"
        )
        idx = bb.find_proof_assign_index(decl)
        self.assertGreater(idx, 0)
        self.assertEqual(decl[:idx].rstrip(), "lemma eq_demo : ∀ n : ℕ, n = n")

    def test_nested_comment_stripping(self) -> None:
        src = "theorem ok : True := by\n  /- outer /- sorry -/ still comment -/\n  -- admit\n  trivial\n"
        stripped = bb.strip_lean_comments_preserve_lines(src)
        self.assertNotIn("sorry", stripped)
        self.assertNotIn("admit", stripped)
        self.assertEqual(len(src.splitlines()), len(stripped.splitlines()))


class TestStructLeanHarness(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.benchmark_path = REPO_ROOT / "structlean" / "benchmark.json"
        cls.dataset = eh.load_benchmark(cls.benchmark_path)

    def test_self_test_passes(self) -> None:
        rc = eh.run_self_test(REPO_ROOT, self.benchmark_path)
        self.assertEqual(rc, 0)

    def test_filter_and_challenge_generation(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            out_dir = Path(td) / "challenges"
            rc = eh.main(
                [
                    "generate",
                    "--out-dir",
                    str(out_dir),
                    "--discipline",
                    "rocking_dynamics,continuum_fem",
                    "--difficulty",
                    "landmark",
                    "--include-axiom-check",
                ]
            )
            self.assertEqual(rc, 0)
            manifest = json.loads((out_dir / "manifest.json").read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(manifest), 4)
            for item in manifest:
                self.assertIn(item["discipline"], {"rocking_dynamics", "continuum_fem"})
                self.assertEqual(item["difficulty"], "landmark")
                cf = Path(item["challenge_file"])
                self.assertTrue(cf.exists())
                txt = cf.read_text(encoding="utf-8")
                self.assertIn(":= by\n  sorry", txt)
                self.assertIn(f"#print axioms {item['full_name']}", txt)

    def test_evaluate_dry_run_and_anticheat_scoring(self) -> None:
        thms = self.dataset["theorems"][:3]
        with tempfile.TemporaryDirectory() as td:
            sub_path = Path(td) / "subs.jsonl"
            report_path = Path(td) / "report.json"
            rows = [
                {"id": thms[0]["id"], "proof": "sorry", "sample_id": 1},
                {"id": thms[1]["id"], "proof": "ring", "sample_id": 1},
                {"id": thms[2]["id"], "proof": "native_decide", "sample_id": 1},
            ]
            sub_path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
            rc = eh.main(
                [
                    "evaluate",
                    "--submissions",
                    str(sub_path),
                    "--k",
                    "1",
                    "--dry-run",
                    "--report-json",
                    str(report_path),
                ]
            )
            self.assertEqual(rc, 0)
            rep = json.loads(report_path.read_text(encoding="utf-8"))
            statuses = {r["id"]: r["status"] for r in rep["results"]}
            self.assertEqual(statuses[thms[0]["id"]], "rejected_anticheat")
            self.assertEqual(statuses[thms[1]["id"]], "dry_run_synthesized")
            self.assertEqual(statuses[thms[2]["id"]], "rejected_anticheat")

    def test_pass_at_k_aggregation(self) -> None:
        mock_results = [
            {"id": "t1", "paper": "Paper 10", "discipline": "masonry_limit_analysis", "difficulty": "elementary", "passed": True},
            {"id": "t1", "paper": "Paper 10", "discipline": "masonry_limit_analysis", "difficulty": "elementary", "passed": False},
            {"id": "t2", "paper": "Paper 6", "discipline": "rocking_dynamics", "difficulty": "landmark", "passed": False},
            {"id": "t2", "paper": "Paper 6", "discipline": "rocking_dynamics", "difficulty": "landmark", "passed": False},
        ]
        scores = eh.score_evaluation_results(mock_results, [1, 2])
        # t1: n=2, c=1 -> pass@1 = 0.5, pass@2 = 1.0; t2: n=2, c=0 -> pass@1 = 0.0, pass@2 = 0.0
        self.assertAlmostEqual(scores["overall"]["pass@1"], 0.25)
        self.assertAlmostEqual(scores["overall"]["pass@2"], 0.5)
        self.assertAlmostEqual(scores["by_difficulty"]["elementary"]["pass@1"], 0.5)
        self.assertAlmostEqual(scores["by_discipline"]["rocking_dynamics"]["pass@2"], 0.0)

    def test_nested_namespace_and_section_challenge_closing(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            lean_file = root / "Demo.lean"
            lean_file.write_text(
                "namespace Outer\n"
                "section Helper\n"
                "def x : Nat := 1\n"
                "end\n"
                "namespace Inner\n"
                "theorem demo : x = 1 := by rfl\n"
                "end Inner\n"
                "end Outer\n",
                encoding="utf-8",
            )
            thm = {
                "id": "demo/Outer.Inner.demo",
                "full_name": "Outer.Inner.demo",
                "short_name": "demo",
                "file": "Demo.lean",
                "line": 6,
                "paper": "Paper Demo",
                "discipline": "demo",
                "difficulty": "elementary",
                "namespace": "Outer.Inner",
                "signature": "theorem demo : x = 1",
                "statement_stub": "theorem demo : x = 1 := by\n  sorry",
            }
            src = eh.build_challenge_source(
                root, thm, proof_body=None, context_mode="prefix", include_axiom_check=True
            )
            self.assertIn("end Inner\n\nend Outer\n\n#print axioms Outer.Inner.demo", src)

    def test_noncomputable_section_closing_order(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            lean_file = root / "Sec.lean"
            lean_file.write_text(
                "namespace Foo\n"
                "noncomputable section\n"
                "theorem bar : True := by trivial\n"
                "end\n"
                "end Foo\n",
                encoding="utf-8",
            )
            thm = {
                "id": "demo/Foo.bar",
                "full_name": "Foo.bar",
                "short_name": "bar",
                "file": "Sec.lean",
                "line": 3,
                "paper": "Paper Demo",
                "discipline": "demo",
                "difficulty": "elementary",
                "namespace": "Foo",
                "signature": "theorem bar : True",
                "statement_stub": "theorem bar : True := by\n  sorry",
            }
            src = eh.build_challenge_source(
                root, thm, proof_body="by\n  trivial", context_mode="prefix", include_axiom_check=True
            )
            self.assertIn("theorem bar : True := by\n  trivial", src)
            self.assertIn("end\n\nend Foo\n\n#print axioms Foo.bar", src)

    def test_hardened_anticheat_and_extractor(self) -> None:
        import run_baselines as rb  # noqa: E402

        # Anti-cheat catches meta/kernel-bypass tokens and multiple axiom reports
        thm = self.dataset["theorems"][0]
        for bad in ("set_option debug.skipKernelTC true\ntrivial", "run_tac pure ()", "trivial\nend\ntheorem fake : True := trivial"):
            reasons = eh.check_proof_anticheat(bad, thm)
            self.assertTrue(len(reasons) > 0, f"Expected anti-cheat rejection for: {bad}")

        ok, _, reason = eh.parse_print_axioms_output(
            "'Foo.bar' does not depend on any axioms\n'Foo.bar' depends on axioms: [sorryAx]\n",
            "Foo.bar",
        )
        self.assertFalse(ok)
        self.assertEqual(reason, "multiple_axiom_reports")

        # Multi-line wrapped #print axioms output for long theorem names
        ok_ml, axs_ml, reason_ml = eh.parse_print_axioms_output(
            "'FrictionalDuality.unloadable_face_ray_preserves_lifted_constraints' depends on axioms: [propext,\n Classical.choice,\n Quot.sound]\n",
            "FrictionalDuality.unloadable_face_ray_preserves_lifted_constraints",
        )
        self.assertTrue(ok_ml, reason_ml)
        self.assertEqual(axs_ml, ["Classical.choice", "Quot.sound", "propext"])

        # Extractor must NEVER truncate on an inner `have ... := by`!
        snippet = (
            "```lean\n"
            "by\n"
            "  intro x\n"
            "  have h1 : x = x := by\n"
            "    rfl\n"
            "  exact h1\n"
            "```"
        )
        extracted = rb.extract_lean_proof_body(snippet)
        self.assertTrue(extracted.startswith("intro x"), f"Unexpected truncation: {extracted!r}")
        self.assertIn("have h1 : x = x := by", extracted)


if __name__ == "__main__":
    unittest.main()
