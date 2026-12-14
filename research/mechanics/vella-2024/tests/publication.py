from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest


class PublicationTest(unittest.TestCase):
    def test_rate_magnitude_has_the_same_label_in_inputs_and_verdicts(self):
        study = Path(__file__).resolve().parents[1]
        csv = (study / "reference-results/fig2c_digitized.csv").read_text().splitlines()
        self.assertEqual(csv[0], "series,abs_mu_dot,amplification")
        for file, group in [("VALIDATION.json", "not_reproduced"), ("reference-results/published_comparison.json", "checks")]:
            checks = json.loads((study / file).read_text())[group]
            self.assertCountEqual([c["id"] for c in checks if c["id"].startswith("fig2c-amplitude")],
                                  ["fig2c-amplitude", "fig2c-amplitude-one-end"])
            for check in checks:
                if check["id"].startswith("fig2c-amplitude"):
                    self.assertIn("|µ̇|", check["metric"])

    def test_crossings_use_the_same_interpolation_on_both_grids(self):
        import csv
        from math import log
        root = Path(__file__).resolve().parents[1] / "reference-results"
        with (root / "fig2c_digitized.csv").open() as source:
            paper = [(float(r["abs_mu_dot"]), float(r["amplification"])) for r in csv.DictReader(source) if r["series"] == "simulation"]
        study = json.loads((root / "study.json").read_text())["dynamics"]
        curve = [(r["rate"], max(r["phase_amplifications"])) for r in study["one_end"]]
        check = next(c for c in json.loads((root / "published_comparison.json").read_text())["checks"] if c["id"] == "fig2c-transition")
        for key, points in [("reference", paper), ("computed", curve)]:
            (lo, a), (hi, b) = next((p,q) for p,q in zip(points, points[1:]) if p[1] >= 2 > q[1])
            self.assertAlmostEqual(check[key], lo * (hi/lo) ** (log(2/a)/log(b/a)), places=12)
        self.assertFalse(check["passed"])
        self.assertGreater(check["observed"], check["tolerance"])

    def test_fast_release_check_reports_the_largest_gain_across_seed_phases(self):
        study = Path(__file__).resolve().parents[1]
        rows = json.loads((study / "reference-results/study.json").read_text())["dynamics"]["seeded"]
        check = next(c for c in json.loads((study / "VALIDATION.json").read_text())["checks"] if c["id"] == "fast-symmetric")
        self.assertEqual(check["observed"], max(max(r["phase_amplifications"]) for r in rows if r["rate"] >= 0.3) / 2)
        self.assertIn("twelve-phase envelope", check["metric"])

    def test_rate_factor_range_covers_the_printed_experiments(self):
        import csv
        study = Path(__file__).resolve().parents[1]
        root = study / "reference-results"
        table = json.loads((root / "published.json").read_text())["table_s1"]["rows"]
        ids = [5, 7, 9, 11, 12, 13, 14, 17, 19, 20, 24, 25, 26, 27, 28, 29, 30]
        with (root / "fig2c_digitized.csv").open() as source:
            rates = [float(r["abs_mu_dot"]) for r in csv.DictReader(source) if r["series"] == "experiment"]
        factors = [rate / table[i-1][1] for rate, i in zip(rates, ids, strict=True)]
        for path in [study / "README.md", study / "reference/paper-extraction.md"]:
            self.assertIn(f"{min(factors):.2f}–{max(factors):.2f} s/m", path.read_text())

    def test_manifest_checks_generated_files(self):
        study = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory(dir=study) as temporary:
            work = Path(temporary)
            results = work / "reference-results"
            shutil.copytree(study / "reference-results", results)
            shutil.copy(study / "manifest.py", work)
            for name in ("replay.json", "study.json", "published_comparison.json"):
                with self.subTest(name=name):
                    original = (results / name).read_bytes()
                    (results / name).write_bytes(original + b" ")
                    result = subprocess.run(["python3", work / "manifest.py"], capture_output=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(name.encode(), result.stderr)
                    (results / name).write_bytes(original)

    def test_transition_inverts_the_published_curve(self):
        from math import log, exp
        study = Path(__file__).resolve().parents[1]
        rows = json.loads((study / "VALIDATION.json").read_text())["differences"]["figure_2c"]
        a, b = next((a,b) for a,b in zip(rows["rows"], rows["rows"][1:]) if a["envelope"] >= 2 > b["envelope"])
        rate = a["rate"] * exp(log(2/a["envelope"]) * log(b["rate"]/a["rate"]) / log(b["envelope"]/a["envelope"]))
        self.assertAlmostEqual(rate, rows["ours_envelope_transition"], places=12)
        self.assertIn(f"{rate:.3f} by log", (study / "README.md").read_text())

    def test_evidence_refuses_modified_paper_inputs_before_any_generator(self):
        study = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory(dir=study) as temp:
            work = Path(temp)
            shutil.copytree(study / "reference-results", work / "reference-results")
            shutil.copy(study / "manifest.py", work)
            inputs = work / "reference-results"
            manifest = (inputs / "MANIFEST.json").read_bytes()
            for name in ("published.json", "fig2c_digitized.csv"):
                with self.subTest(name=name):
                    original = (inputs / name).read_bytes()
                    (inputs / name).write_bytes(original + b" ")
                    command = ["make", "evidence.research.vella", f"VELLA_DIR={work}", "NIX_RUN=true"]
                    result = subprocess.run(command, cwd=study.parents[2], capture_output=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(name.encode(), result.stderr)
                    self.assertEqual((inputs / "MANIFEST.json").read_bytes(), manifest)
                    (inputs / name).write_bytes(original)

    def test_asymmetric_load_parameter_has_force_squared(self):
        text = (Path(__file__).resolve().parents[1] / "reference/paper-extraction.md").read_text()
        self.assertIn("τ² = TL²/B", text)
        self.assertIn("Load parameter of the asymmetric solutions", text)

    def test_unseeded_maximum_agrees_with_validation_in_each_section(self):
        study = Path(__file__).resolve().parents[1]
        validation = json.loads((study / "VALIDATION.json").read_text())
        observed = next(c["observed"] for c in validation["checks"] if c["id"] == "symmetric-protocol")
        digits, power = f"{observed:.3e}".split("e")
        exponent = str(int(power)).translate(str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"))
        claim = f"{digits} × 10{exponent} rad"
        readme = (study / "README.md").read_text()
        for context in ["Both clamps without a seed: largest |θ|", "a thousandth of the default seed);", "absolute floor covers"]:
            with self.subTest(context=context):
                self.assertIn(claim, readme.split(context, 1)[1][:145])

    def test_toy_rate_text_records_the_failed_paper_comparison(self):
        study = Path(__file__).resolve().parents[1]
        validation = json.loads((study / "VALIDATION.json").read_text())
        check = next(c for c in validation["not_reproduced"] if c["id"] == "toy-critical-rate")
        self.assertGreater(check["observed"], check["tolerance"])
        section = (study / "README.md").read_text().split("### Toy model", 1)[1].split("## ", 1)[0]
        self.assertIn(f"fails the {check['tolerance']:.0%} relative tolerance", section)
        self.assertIn("one reference period after the first positive ψ_S sample", section)

    def test_mesh_claim_names_its_refinement_interval(self):
        study = Path(__file__).resolve().parents[1]
        data = json.loads((study / "reference-results/study.json").read_text())["dynamics"]
        meshes = {(r["rate"], r["value"]): r["envelope"] for r in data["sensitivity"] if r["parameter"] == "n"}
        self.assertGreater(abs(meshes[0.1, 48] / meshes[0.1, 24] - 1), 0.03)
        for rate in (0.03, 0.1):
            self.assertLess(abs(meshes[rate, 96] / meshes[rate, 48] - 1), 0.03)
        self.assertIn("3 % for refinement from 48 to 96 elements", (study / "README.md").read_text())

    def test_transition_is_described_under_the_failed_verdict(self):
        study = Path(__file__).resolve().parents[1]
        readme = (study / "README.md").read_text().split("## What is reproduced", 1)[1]
        success, failure = readme.split("Not reproduced:", 1)
        self.assertNotIn("transition rate", success)
        self.assertIn("transition rate", failure.split("##", 1)[0])

    def test_only_a_verified_bundle_replaces_the_selected_build(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            study = root / "research/mechanics/vella-2024"
            study.mkdir(parents=True)
            shutil.copy(Path(__file__).resolve().parents[1] / "build.sh", study)
            commands = root / "commands"
            commands.mkdir()
            for name, body in {
                "wasm-pack": 'while [ "$1" != --out-dir ]; do shift; done\nmkdir -p "$2"\nfor name in snap_symmetry_vella_2024.js snap_symmetry_vella_2024_bg.wasm; do echo "$CONTENT" > "$2/$name"; done',
                "wasm-opt": 'while [ "$2" != -o ]; do shift; done\ncp "$1" "$3"',
            }.items():
                script = commands / name
                script.write_text("#!/bin/sh\nset -eu\n" + body + "\n")
                script.chmod(0o755)
            env = dict(os.environ, PATH=f"{commands}:{os.environ['PATH']}")
            manifest = root / "web/public/research-wasm/vella-2024/build.json"
            check = study / "check-wasm.mjs"

            def build(content):
                return subprocess.run(["bash", study / "build.sh"], env=dict(env, CONTENT=content), capture_output=True).returncode

            check.write_text("process.exit(0)")
            self.assertEqual(build("accepted"), 0)
            selected = manifest.read_bytes()
            paths = [manifest.parent / json.loads(selected)["build_id"] / name for name in ("snap.js", "snap_bg.wasm")]
            selected_files = [path.read_bytes() for path in paths]
            check.write_text("process.exit(1)")
            self.assertNotEqual(build("rejected"), 0)
            self.assertEqual(manifest.read_bytes(), selected)
            self.assertEqual([path.read_bytes() for path in paths], selected_files)
            check.write_text("import {readFileSync} from 'node:fs'; import {join} from 'node:path';"
                             "if(readFileSync(join(process.argv[2],'snap.js'),'utf8').trim() !== 'next') process.exit(1);")
            self.assertEqual(build("next"), 0)
            identity = json.loads(manifest.read_bytes())["build_id"]
            self.assertEqual(identity, hashlib.sha256(b"next\n" * 2).hexdigest())
            self.assertEqual((manifest.parent / identity / "snap.js").read_bytes(), b"next\n")


if __name__ == "__main__":
    unittest.main()
