"""Check structural edits, numerical evidence, ranking splits and replayed decisions."""

import json
import sys
import unittest

import numpy as np
from catalogue import HERE
from challenge import SOLVER, build, changes, lower, seed
from challenge_report import read, retrofit_summary, summarize
from retrofit import catalogue
from spatial import factor

STATIONS = (0, 4, 6, 10)


class ChallengeTests(unittest.TestCase):
    def test_loss_removes_self_weight(self):
        m, total = build(*seed(), STATIONS, "gravity", ())
        self.assertEqual(len(changes(m)), 13)
        for edit in lower(m):
            damaged, kg = build(*seed(), STATIONS, "gravity", edit)
            self.assertLess(kg, total)
            self.assertEqual(len(damaged["elements"]), len(m["elements"]) - 1)
            self.assertAlmostEqual(
                sum(t["data"]["fz"] for t in damaged["loads"]), -540.0 - kg * 0.00981
            )
            self.assertNotIn(edit, lower(damaged))
        with self.assertRaises(ValueError):
            build(*seed(), STATIONS, "gravity", (1, 2))

    def test_load_and_support(self):
        a, _ = build(*seed(), STATIONS, "uplift_left", ())
        b, _ = build(*seed(), STATIONS, "uplift_right", ())
        c, _ = build(*seed(), STATIONS, "uplift_left", (1,))
        self.assertFalse(c["supports"][1]["ry"])
        self.assertEqual(a["loads"], c["loads"])
        self.assertEqual(a["elements"], c["elements"])
        self.assertEqual(a["elements"], b["elements"])
        for i in (11, 33):
            diff = [
                b["loads"][i + j]["data"]["fz"] - a["loads"][i + j]["data"]["fz"]
                for j in range(11)
            ]
            np.testing.assert_allclose(
                diff, [-10.8] + [-21.6] * 4 + [0.0] + [21.6] * 4 + [10.8], atol=1e-10
            )

    def test_retrofit(self):
        m, kg = build(*seed(), STATIONS, "gravity", ())
        extras = catalogue(m)
        self.assertEqual(len(set(extras)), 163)
        pairs = ((5, 28), (6, 27))
        self.assertIn(pairs, extras)
        new, new_kg = build(*seed(), STATIONS, "gravity", (), additions=pairs)
        self.assertEqual(set(lower(new)), set(lower(m)) | set(pairs))
        self.assertAlmostEqual(new_kg - kg, 145.979303, places=5)
        for p in pairs:
            damaged, mass = build(*seed(), STATIONS, "gravity", p, additions=pairs)
            self.assertAlmostEqual(mass - kg, (new_kg - kg) / 2)
            self.assertNotIn(p, lower(damaged))
        with self.assertRaises(ValueError):
            build(*seed(), STATIONS, "gravity", (), additions=[(27, 1)])

    @unittest.skipUnless(
        "--live" in sys.argv, "requires generated cases and solve_json"
    )
    def test_decisions(self):
        data = read("report")
        saved = json.loads((HERE.parent / "reference/shed-challenge.json").read_text())
        self.assertFalse(data["eligible_for_design"])
        for key in ("cases", "all_above_one", "intact_above_one", "layouts"):
            self.assertEqual(data[key], saved[key])
        for name in ("incumbent", "redesign", "retrofit"):
            trial = data[name]
            self.assertEqual(trial.get("stations_m"), saved[name].get("stations_m"))
            self.assertEqual(trial.get("extra"), saved[name].get("extra"))
            self.assertAlmostEqual(trial["kg"], saved[name]["kg"], places=4)
            for kind in ("intact", "challenged"):
                request = read(f"{name}-{kind}")
                value, _ = factor(SOLVER, request["model"])
                if kind == "challenged":
                    self.assertAlmostEqual(value, trial["worst"]["factor"], places=6)
                    self.assertEqual(value > 1, name != "incumbent")
                else:
                    self.assertGreater(value, 1)
        self.assertEqual(
            data["incumbent"]["failed_by_type"], {"intact": 0, "release": 0, "loss": 14}
        )
        self.assertEqual(len(data["minimum_mass_ties"]), 2)
        self.assertEqual(data["redesign"]["failed"], 0)
        folds = data["ranking"]["folds"]
        self.assertEqual(sorted(i for fold in folds for i in fold), list(range(1, 33)))
        self.assertEqual(data["ranking"]["distinct_edits"], 320)
        self.assertFalse(read("spring-report")["used_in_ranking"])

    @unittest.skipUnless("--live" in sys.argv, "requires generated cases")
    def test_incomplete_evidence(self):
        cases = read("cases")
        audit = read("audit")
        audit[0]["trials"].pop()
        with self.assertRaises(ValueError):
            summarize(cases, audit)
        details = read("retrofit")
        details["best"]["records"].pop()
        with self.assertRaises(ValueError):
            retrofit_summary(details)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
