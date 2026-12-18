"""Paired revisions. Only the optional live run needs NumPy and Rust."""

import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path

from revision import digest, review

LIVE = "--live" in sys.argv
ROOT = Path(__file__).resolve().parents[1]


def shed():
    data = json.loads((ROOT / "reference" / "shed.json").read_text())["results"][0]
    original = data["levels"][0]
    d = original["options"][str(original["indices"][0])]
    return {
        "nodes": {
            i: {"id": i, "x": x, "z": z} for i, (x, z) in enumerate(data["nodes"], 1)
        },
        "elements": {
            k + 1: {
                "id": k + 1,
                "type": "truss",
                "nodeI": i + 1,
                "nodeJ": j + 1,
                "materialId": 1,
                "sectionId": 1 + k % 3 if k < 30 else 3,
            }
            for k, (i, j) in enumerate(d["bars"])
        },
        "supports": {
            1: {"id": 1, "type": "pinned", "nodeId": 1},
            2: {"id": 2, "type": "rollerX", "nodeId": 11},
        },
        "materials": {1: {"id": 1, "e": 200000, "nu": 0.3}},
        "sections": {
            i: {"id": i, "a": a * 1e-6, "iz": 1e-4} for i, a in enumerate(d["sizes"], 1)
        },
        "loads": [
            {"type": "nodal", "data": {"nodeId": 17, "fx": 0, "fz": -60, "my": 0}}
        ],
    }


def renumber(base):
    model = deepcopy(base)

    def node(i):
        return 50000 - i

    for n in model["nodes"].values():
        n["id"] = node(n["id"])
    for item in model["loads"]:
        item["data"]["nodeId"] = node(item["data"]["nodeId"])
    for item in model["supports"].values():
        item["nodeId"] = node(item["nodeId"])
    for e in model["elements"].values():
        e["id"] += 10000
        e["nodeI"] = node(e["nodeI"])
        e["nodeJ"] = node(e["nodeJ"])
    for kind in ("nodes", "elements"):
        model[kind] = {obj["id"]: obj for obj in reversed(list(model[kind].values()))}
    return model


def split(model, member):
    e = model["elements"][member]
    new = max(model["nodes"]) + 1
    model["nodes"][new] = dict(model["nodes"][e["nodeJ"]], id=new)
    e["nodeJ"] = new
    return new


def kinds(base, new, approval=None):
    return sorted(f["kind"] for f in review(base, new, approval)["findings"])


class TestRevision(unittest.TestCase):
    def test_intent(self):
        base = shed()
        new = renumber(base)
        self.assertFalse(review(base, new)["requires_reanalysis"])
        del new["elements"][10009]
        self.assertEqual(kinds(base, new), ["ask_intent"])
        approval = {"baseline": digest(base), "removed": [9]}
        self.assertEqual(kinds(base, new, approval), ["approved_removal"])
        self.assertTrue(review(base, new, approval)["requires_reanalysis"])
        new_node = split(new, 10006)
        report = review(
            json.loads(json.dumps(base)), json.loads(json.dumps(new)), approval
        )
        self.assertEqual(
            kinds(base, new, approval), ["approved_removal", "split_endpoint"]
        )
        self.assertEqual(
            next(f for f in report["findings"] if f["kind"] == "split_endpoint")[
                "node"
            ],
            new_node,
        )
        del new["elements"][10015]
        self.assertIn("unlisted_removal", kinds(base, new, approval))

    def test_abstain(self):
        base = shed()
        with self.assertRaises(ValueError):
            review(base, base, {"baseline": "stale", "removed": [3]})
        with self.assertRaises(ValueError):
            review(base, base, {"baseline": digest(base), "removed": [3]})
        for change in ("moved", "duplicate", "load", "unknown"):
            new = deepcopy(base)
            if change == "moved":
                new["nodes"][2]["x"] += 1e-5
            elif change == "duplicate":
                new["nodes"][24] = dict(new["nodes"][3], id=24)
            elif change == "load":
                new["loads"][0]["data"]["fz"] -= 1
            else:
                new["constraints"] = [{}]
            with self.assertRaises(ValueError):
                review(base, new)

    def test_shed_mechanism(self):
        if not LIVE:
            self.skipTest("live only")
        from generate import invoke

        model = shed()
        self.assertEqual(len(invoke("--2d", model)["elementForces"]), 41)
        for damage in ["split", "opening"]:
            new = deepcopy(model)
            if damage == "split":
                split(new, 9)
            else:
                del new["elements"][9]
            with self.assertRaisesRegex(
                RuntimeError, "mechanism|singular|unstable|instability"
            ):
                invoke("--2d", new)

    @unittest.skipUnless(LIVE, "live only")
    def test_frames(self):
        import numpy as np
        from generate import solve
        from member_data import frame
        from revision_demo import capture

        out = ROOT / "runs" / "revisions"
        out.mkdir(exist_ok=True, parents=True)
        samples = []
        first = None
        for seed in range(36000, 36200):
            model = frame(seed, "regular")
            braces = [k for k, e in model["elements"].items() if e["type"] == "truss"]
            if len(braces) < 4:
                continue
            new = renumber(model)
            self.assertEqual(kinds(model, new), [])
            u, _ = solve(model)
            v, _ = solve(new)
            np.testing.assert_allclose(u, v[::-1], atol=1e-8, rtol=0)
            opening = deepcopy(model)
            approved = {"baseline": digest(model), "removed": braces[:2]}
            for k in braces[:2]:
                del opening["elements"][k]
            self.assertEqual(kinds(model, opening), ["ask_intent"] * 2)
            self.assertEqual(kinds(model, opening, approved), ["approved_removal"] * 2)
            solve(opening)
            broken = deepcopy(model)
            nid = split(broken, braces[2])
            self.assertEqual(kinds(model, broken), ["split_endpoint"])
            with self.assertRaisesRegex(RuntimeError, "mechanism"):
                solve(broken)
            both = deepcopy(opening)
            split(both, braces[2])
            beam = next(e for e in both["elements"].values() if e["sectionId"] == 2)
            beam["releaseMyEnd"] = True
            report = review(model, both, approved)
            self.assertEqual(
                kinds(model, both, approved),
                ["approved_removal"] * 2 + ["release_changed", "split_endpoint"],
            )
            issue = next(f for f in report["findings"] if f["kind"] == "split_endpoint")
            self.assertEqual((issue["element"], issue["node"]), (braces[2], nid))
            preview = capture(model, both, approved)
            self.assertEqual(
                [s["result"].get("mechanism") for s in preview["states"]],
                [nid, None, nid, None],
            )
            self.assertEqual(preview["states"][3]["logged"], ["approved_removal"] * 2)
            if not samples:
                first = preview
                for name, data in [
                    ("base", model),
                    ("change", both),
                    ("opening", approved),
                    ("report", report),
                ]:
                    (out / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n")
            released, continuous = [preview["states"][i]["result"] for i in (1, 3)]
            self.assertAlmostEqual(released["moment"], 0, places=7)
            samples.append(
                {
                    "seed": seed,
                    "beam": beam["id"],
                    "releasedMm": released["peakMm"],
                    "originalMm": continuous["peakMm"],
                    "originalMoment": continuous["moment"],
                }
            )
            if len(samples) == 64:
                break
        self.assertEqual(len(samples), 64)
        payload = {**first, "samples": samples}
        (out / "preview.json").write_text(
            json.dumps(payload, allow_nan=False, indent=2) + "\n"
        )


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])
