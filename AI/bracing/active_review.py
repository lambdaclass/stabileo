"""Read-only next-observation experiment on the synthetic grid input format."""

import argparse
import json
from pathlib import Path

import numpy as np
from active_eval import setup
from active_policy import BUDGET, SIGMA, choose
from load_cases import changed_columns, load_case
from member_data import example
from member_grid import Grid
from member_model import load
from member_review import observed
from revision import digest, read
from robust_data import ROOT
from robust_eval import POLICIES, Adjusted, directions, restrict, site_scores
from sensor_review import simulate_checks, template

METHODS = tuple(k for k, v in POLICIES.items() if v[1] and v[0] != "flat")


def calibration(method, *, stop_at_first=False):
    data = read(ROOT / "calibration.json")
    if method not in METHODS or data["methods"] != list(POLICIES):
        raise ValueError("Incompatible calibration")
    fixed = data["thresholds"][data["methods"].index(method)]
    if not stop_at_first:
        return fixed
    limits = read(ROOT / "stopping-limits.json")
    selected = limits["methods"].get(method)
    if (
        not selected
        or limits["version"] != data["version"]
        or selected["fixed"] != fixed
    ):
        raise ValueError("No compatible stopping calibration for this method")
    return [selected["trajectory"]] * BUDGET


class Plan:
    """Build only the chosen library. The observed reference is never an input."""

    def __init__(self, model, method, nets, limits, *, stop_at_first=False):
        mode, _, short = POLICIES[method]
        if len(limits) != BUDGET or not all(0.5 <= v <= 1 for v in limits):
            raise ValueError("Invalid decision thresholds")
        if stop_at_first and len(set(limits)) != 1:
            raise ValueError("Stopping requires a common threshold")
        self.stop_at_first = stop_at_first
        self.method = method
        self.limits = limits
        self.fingerprint = digest(model)
        self.grid = grid = Grid(model)
        if not grid.missing:
            raise ValueError("No gaps to compare")
        model = {**model, "sections": {int(k): v for k, v in model["sections"].items()}}
        if any(key != item["id"] for key, item in model["sections"].items()):
            raise ValueError("Mismatched section key")
        obs, flags = observed(model, grid)
        priors, self.sites, _ = setup(obs, {mode: nets})
        self.ids, self.prior = restrict(priors[mode], short)
        number = max(e["id"] for e in model["elements"].values()) + 1
        edits = [[template(grid, grid.missing[k - 1], number)] for k in self.ids[1:]]
        changes, diagnostics = simulate_checks(model, edits, self.sites)
        # Match the float32 metre storage used by the controlled comparison.
        changed = (changes.numpy().reshape(len(edits), -1, 3) / 1000).astype(np.float32)
        self.library = (
            np.concatenate([obs.motion[None, self.sites], changed]).astype(float) * 1000
        )
        self.flags = [flags, *diagnostics]
        fields = {"nominal": obs.motion[None]}
        for name, variant in [
            ("right", load_case(model, "localized")),
            ("horizontal", load_case(model, "horizontal")),
            ("columns", changed_columns(model, grid)),
        ]:
            observation, flags = observed(variant, grid)
            self.flags.append(flags)
            fields[name] = observation.motion[None]
        self.nuisance = directions(fields, self.sites)
        self.pairs = site_scores(method, self.library, self.nuisance)

    def packet(self):
        return {
            "model": self.fingerprint,
            "method": self.method,
            "unit": "mm",
            "noise_mm": SIGMA,
            "readings": [],
            **({"stop_threshold": self.limits[0]} if self.stop_at_first else {}),
        }

    def review(self, packet):
        expected = self.packet()
        if not isinstance(packet, dict) or {**packet, "readings": []} != expected:
            raise ValueError(
                "Packet must match this model, method and noise assumption"
            )
        readings = packet.get("readings")
        if not isinstance(readings, list) or len(readings) > BUDGET:
            raise ValueError("Expected zero to four readings")
        state = Adjusted(self.prior, 1, self.nuisance)
        used = np.zeros((1, len(self.sites)), dtype=bool)
        suggestion = None
        next_node = None
        for step in range(BUDGET):
            site = choose("separate", state.weights, self.library, used, self.pairs)
            node = int(self.sites[site[0]]) + 1
            if step == len(readings):
                next_node = node
                break
            item = readings[step]
            if (
                not isinstance(item, dict)
                or type(item.get("node")) is not int
                or item["node"] != node
            ):
                raise ValueError(f"Expected reading {step + 1} at joint {node}")
            xyz = item.get("xyz")
            if (
                not isinstance(xyz, list)
                or len(xyz) != 3
                or not all(type(v) in (int, float) for v in xyz)
                or not np.isfinite(np.array(xyz, dtype=float)).all()
            ):
                raise ValueError("Expected three finite displacements in mm")
            used[0, site] = True
            residual = state.update(
                self.library[:, site].transpose(1, 0, 2), np.array([xyz]), site
            )
            top = 1 + int(state.weights[0, 1:].argmax())
            suggestion = None
            if (
                residual[0, top] <= 27 * (step + 1)
                and state.weights[0, top] > self.limits[step]
            ):
                slot = self.grid.missing[self.ids[top] - 1]
                suggestion = {
                    "kind": slot.kind,
                    "ends": self.grid.endpoints(slot),
                    "story": slot.story,
                }
                if self.stop_at_first:
                    if step + 1 != len(readings):
                        raise ValueError("Packet continues past the first suggestion")
                    break
        return {
            "scope": "Synthetic single-restoration hypotheses. Suggested readings are simulated. No edits or safety assessment.",
            "method": self.method,
            "model": self.fingerprint,
            "solves": len(self.flags),
            "candidate_count": len(self.grid.missing),
            "simulated_additions": len(self.ids) - 1,
            "diagnostics": self.flags,
            "readings_used": len(readings),
            "decision_rule": "first_suggestion"
            if self.stop_at_first
            else "fixed_budget",
            "next_joint": next_node,
            "suggestion": suggestion,
            "packet": packet,
        }


def demo(method, nets, limits, seed, stop_at_first):
    model, _, removed, edits = example(seed, "irregular")
    plan = Plan(model, method, nets, limits, stop_at_first=stop_at_first)
    packet = plan.packet()
    directory = ROOT / "examples" / str(seed)
    if stop_at_first:
        directory = directory / "first"
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "model.json").write_text(json.dumps(model, indent=2) + "\n")
    # Only the example generator can see the restored field.
    values, _ = simulate_checks(
        model, [[edits[removed]]], np.arange(len(model["nodes"]))
    )
    y = values.numpy().reshape(-1, 3) + np.random.default_rng(800000 + seed).normal(
        0, SIGMA, (len(model["nodes"]), 3)
    )
    for step in range(BUDGET + 1):
        (directory / f"{method}-{step}.json").write_text(
            json.dumps(packet, indent=2) + "\n"
        )
        report = plan.review(packet)
        print(
            step,
            "readings. Suggestion",
            report["suggestion"],
            "Next",
            report["next_joint"],
        )
        node = report["next_joint"]
        if node is None:
            break
        packet["readings"].append({"node": node, "xyz": y[node - 1].tolist()})
    print("Hidden member", plan.grid.endpoints(plan.grid.missing[removed]))
    print(
        "Forecast solves", len(plan.flags), "plus one reference solve for this example"
    )
    print("Solver warnings", sorted({flag for case in plan.flags for flag in case}))
    print(directory.resolve())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--readings", type=Path)
    parser.add_argument("--method", choices=METHODS, default="adjusted_response")
    parser.add_argument(
        "--stop-at-first",
        action="store_true",
        help="Use the calibrated maximum over four readings and end at the first suggestion.",
    )
    args = parser.parse_args()
    if args.readings and not args.model:
        parser.error("Provide the model for this packet")
    try:
        limits = calibration(args.method, stop_at_first=args.stop_at_first)
        nets = load(POLICIES[args.method][0])
        if args.model:
            plan = Plan(
                read(args.model),
                args.method,
                nets,
                limits,
                stop_at_first=args.stop_at_first,
            )
            print(
                json.dumps(
                    plan.review(
                        read(args.readings) if args.readings else plan.packet()
                    ),
                    allow_nan=False,
                    indent=2,
                )
            )
        else:
            for seed in [65000, 65001]:
                demo(args.method, nets, limits, seed, args.stop_at_first)
    except (
        ValueError,
        RuntimeError,
        KeyError,
        TypeError,
        AttributeError,
        OSError,
    ) as error:
        parser.error(f"Unresolved comparison. {error}")
