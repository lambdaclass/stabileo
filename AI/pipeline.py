"""Run the offline Stabileo bracing benchmarks from any working directory."""

import argparse
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUNS = HERE / "runs"


def solver(*, sizing=False, arena=False):
    if arena:
        if os.environ.get("ARENA_SOLVER"):
            return Path(os.environ["ARENA_SOLVER"]).resolve(strict=True)
        return cargo_example(
            "arena",
            [
                "--manifest-path",
                str(HERE / "shed" / "Cargo.toml"),
                "--example",
                "arena",
            ],
        )

    variable = "SIZING_SOLVER" if sizing else "SOLVER"
    if os.environ.get(variable):
        return Path(os.environ[variable]).resolve(strict=True)
    target = "stabileo-sizing" if sizing else "solve_json"
    flags = (
        ["--manifest-path", str(HERE / "sizing" / "Cargo.toml")]
        if sizing
        else ["-p", "dedaliano-engine", "--example", target]
    )
    return cargo_example(target, flags)


def cargo_example(target, flags):
    # Ask Cargo for the artifact path so custom target directories also work.
    build = subprocess.run(
        [
            "cargo",
            "build",
            "--locked",
            "--release",
            *flags,
            "--message-format=json-render-diagnostics",
        ],
        cwd=HERE.parent,
        check=True,
        stdout=subprocess.PIPE,
        text=True,
    )
    for line in build.stdout.splitlines():
        item = json.loads(line)
        if item.get("executable") and item["target"]["name"] == target:
            return Path(item["executable"])
    raise RuntimeError(f"Cargo did not report a {target} executable")


def run(folder, script, *args, stdout=None):
    print(f"\n[{folder.name}] {script}", flush=True)
    command = "node" if script.endswith(".js") else sys.executable
    subprocess.run(
        [command, HERE / script, *args], cwd=folder, check=True, stdout=stdout
    )


def transfer_study(check, workers=1):
    """Opt-in, CPU-only study. Run one training process at a time."""
    run(RUNS, "bracing/test_transfer.py", *(() if check else ("--live",)))
    if not check:
        groups = (
            "validation",
            "train",
            "pretrain",
            "four_train",
            "same",
            "large",
            "tall",
            "extra",
            "repeat",
            "combined",
        )
        run(RUNS, "bracing/transfer_data.py", *groups)
        run(RUNS, "bracing/transfer_features.py", *groups)
        run(RUNS, "bracing/transfer_control.py")
        for seed in ("11", "23", "47"):
            for method in (
                "scratch",
                "response",
                "jepa",
                "equal_cost",
                "rank_only",
                "rank_response",
                "rank_jepa",
            ):
                if method in ("response", "jepa"):
                    run(RUNS, "bracing/transfer_train.py", method, seed, "--pretrain")
                run(RUNS, "bracing/transfer_train.py", method, seed)
        run(RUNS, "bracing/transfer_budget.py", "fit")
        run(RUNS, "bracing/transfer_width.py", "generate")
        run(RUNS, "bracing/transfer_width.py", "generate", "--confirm")
        run(RUNS, "bracing/transfer_width.py", "refit")
        run(RUNS, "bracing/transfer_width.py", "generate", "--scale")

    # Each scoring process reads its own checkpoints and compares against a
    # separate result file. Wait for every comparison before checking the report.
    splits = ("validation", "same", "large", "tall")
    flags = ("--check",) if check else ()
    task = "check" if check else "score"
    commands = [
        ("bracing/transfer_width.py", task, "--scale"),
        ("bracing/transfer_eval.py", *splits, *flags),
        ("bracing/transfer_width.py", task),
        ("bracing/transfer_probe.py", *splits, *flags),
        ("bracing/transfer_width.py", task, "--confirm"),
        ("bracing/transfer_budget.py", task),
    ]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        pending = [pool.submit(run, RUNS, *command) for command in commands]
        for result in pending:
            result.result()
    run(RUNS, "bracing/transfer_report.py", "--check" if check else "--live")


def member_study(folder, args):
    """Keep the large independent restoration sweep opt-in."""
    task = args.experiment
    if task == "members":
        folder.mkdir(exist_ok=True)
        flags = ["--resume"] if args.resume else []
        for group in ("train", "validation", "regular", "irregular"):
            run(folder, "bracing/member_data.py", group, *flags)
            run(folder, "bracing/member_features.py", group)
            if group == "validation":
                run(folder, "bracing/member_model.py")
                run(folder, "bracing/member_eval.py", "select")
        run(folder, "bracing/member_eval.py", "test")
    if task == "verify":
        for stage in ("select", "test"):
            run(folder, "bracing/member_eval.py", stage, "--check")
    if task in ("verify", "members"):
        live = ["--live"] if task == "members" else []
        for module in ("data", "model"):
            run(folder, f"bracing/test_member_{module}.py", *live)
    if task in ("demo", "verify", "members"):
        run(folder, "bracing/member_demo.py")
        run(folder, "demo/members_check.js")
        print((folder / "demo.html").as_uri())
    if task in ("members", "inspect"):
        flags = ["--model", args.model.resolve(strict=True)] if args.model else []
        for a, b in args.known_gap:
            flags.extend(["--known-gap", str(a), str(b)])
        if args.method:
            flags.extend(["--method", args.method])
        run(folder, "bracing/member_review.py", *flags)


def sensor_study(folder, args):
    task = args.experiment
    train = task == "sensors"
    if train:
        if not (folder / "metrics.json").exists():
            run(RUNS, "pipeline.py", "members", *(["--resume"] if args.resume else []))
        for group in ("train", "validation", "regular", "irregular"):
            run(folder, "bracing/sensor_data.py", group)
        run(folder, "bracing/sensor_model.py")
    if train or task == "verify":
        for phase in ("select", "test"):
            run(
                folder, "bracing/sensor_eval.py", phase, *([] if train else ["--check"])
            )
    if train or task in ("demo", "verify"):
        run(folder, "bracing/sensor_demo.py")
        run(folder, "demo/sensors_check.js")
        print((folder / "sensors.html").as_uri())
    if train or task == "verify":
        run(folder, "bracing/test_sensors.py", *(["--live"] if train else []))
    if train or task == "match":
        flags = (
            [
                "--model",
                args.model.resolve(strict=True),
                "--readings",
                args.readings.resolve(strict=True),
            ]
            if args.model
            else []
        )
        run(
            folder,
            "bracing/sensor_review.py",
            "--fit-load",
            args.fit_load or "fixed",
            *flags,
        )
    if (
        task in ("load-study", "projected")
        and not (folder / "sensor-metrics.json").exists()
    ):
        run(RUNS, "pipeline.py", "sensors", *(["--resume"] if args.resume else []))
    if task == "load-study":
        run(folder, "bracing/load_cases.py", *(["--resume"] if args.resume else []))
        run(folder, "bracing/load_eval.py")
    if task == "verify" and (folder / "load-metrics.json").exists():
        run(folder, "bracing/load_eval.py", "--check")
    if task == "projected":
        flags = ["--resume"] if args.resume else []
        run(folder, "bracing/load_basis.py", *flags)
        run(folder, "bracing/projected_model.py")
        run(folder, "bracing/projected_eval.py", "select")
        run(folder, "bracing/load_cases.py", "--confirm", *flags)
        run(folder, "bracing/projected_eval.py", "test")
        run(folder, "bracing/test_projected.py", "--live")
    if task == "verify" and (folder / "projected-metrics.json").exists():
        for phase in ("select", "test"):
            run(folder, "bracing/projected_eval.py", phase, "--check")
        run(folder, "bracing/test_projected.py")


def gallery():
    run(RUNS, "bracing/member_bundle.py")
    run(RUNS, "bracing/active_demo.py")
    run(RUNS, "bracing/revision_demo.py")
    run(RUNS, "demo/gallery.py")


def active_study(folder, args):
    check = args.experiment == "verify"
    if not check:
        resume = ["--resume"] if args.resume else []
        if not (folder / "metrics.json").exists():
            run(RUNS, "pipeline.py", "members", *resume)
        run(folder, "bracing/active_data.py", *resume)
    run(folder, "bracing/test_active.py")
    for group in ("calibration", "regular", "irregular"):
        run(folder, "bracing/active_eval.py", group, *(["--check"] if check else []))
    if not check:
        run(folder, "bracing/active_demo.py", "--capture")
        gallery()
        run(RUNS, "demo/active_check.js")
        print((RUNS / "active.html").as_uri())


def confirm_study(folder, args):
    check = args.experiment == "verify"
    if not check:
        flags = ["--resume"] if args.resume else []
        if not (folder / "metrics.json").exists():
            run(RUNS, "pipeline.py", "members", *flags)
        run(folder, "bracing/robust_data.py", *flags)
    run(folder, "bracing/test_robust.py")
    for phase in ("calibration", "confirmation"):
        run(folder, "bracing/robust_eval.py", phase, *(["--check"] if check else []))

    run(folder, "bracing/test_active_review.py", *([] if check else ["--live"]))
    if not check:
        run(folder, "bracing/active_review.py")
        gallery()
        run(RUNS, "demo/active_check.js")
        print((RUNS / "active.html").as_uri())


def stopping_study(folder, args):
    check = args.experiment == "verify"
    if not check:
        if not (folder / "active" / "robust" / "calibration.json").exists():
            run(
                RUNS,
                "pipeline.py",
                "confirm-active",
                *(["--resume"] if args.resume else []),
            )
        run(
            folder,
            "bracing/stopping.py",
            "generate",
            *(["--resume"] if args.resume else []),
        )
    for phase in ("calibrate", "evaluate"):
        run(folder, "bracing/stopping.py", phase, *(["--check"] if check else []))
    run(folder, "bracing/test_stopping.py", *([] if check else ["--live"]))
    if not check:
        run(folder, "bracing/active_review.py", "--stop-at-first")
        gallery()
        run(RUNS, "demo/active_check.js")
        print((RUNS / "active.html").as_uri())
        print((folder / "active" / "robust" / "stopping.json").as_uri())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "experiment",
        nargs="?",
        default="all",
        choices=[
            "all",
            "sweep",
            "transfer",
            "policy",
            "world",
            "force-study",
            "force-review",
            "force-update",
            "sizing",
            "sizing-shortlist",
            "sizing-proposals",
            "single",
            "pairs",
            "shortlist",
            "verify",
            "demo",
            "planner",
            "plan",
            "benchmark",
            "hybrid",
            "review",
            "corners",
            "debugger",
            "members",
            "inspect",
            "sensors",
            "preview",
            "gallery",
            "shed",
            "shed-families",
            "shed-tubes",
            "shed-spatial",
            "shed-challenge",
            "shed-restraints",
            "shed-interactions",
            "shed-graph",
            "shed-duel",
            "arena",
            "arena-search",
            "arena-train",
            "arena-learn",
            "arena-transfer",
            "arena-play",
            "arena-witness",
            "arena-replicate",
            "arena-batch",
            "arena-hybrid",
            "arena-rewire",
            "arena-openings",
            "arena-fleet",
            "revisions",
            "active",
            "confirm-active",
            "stopping",
            "load-study",
            "projected",
            "match",
            "time-match",
            "audit-match",
            "diagnose",
            "search",
        ],
        help="Run all, one benchmark, or replay saved runs.",
    )
    parser.add_argument(
        "--strategy",
        choices=["selected", "hybrid", "corners", "corners-diverse"],
        help="Choose a policy for search.",
    )
    parser.add_argument(
        "--model", type=Path, help="3D frame JSON for diagnose, inspect or match"
    )
    parser.add_argument(
        "--readings",
        type=Path,
        help="Four synthetic roof displacements in mm for match.",
    )
    parser.add_argument(
        "--fit-load",
        choices=["fixed", "uniform", "separate", "projected"],
        help="Load assumption for match.",
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Reuse compatible simulation archives for selected studies.",
    )
    parser.add_argument(
        "--known-gap",
        nargs=2,
        metavar=("NODE_I", "NODE_J"),
        type=int,
        action="append",
        default=[],
        help="Ignore a known gap during member inspection.",
    )
    parser.add_argument(
        "--method",
        choices=["context", "response", "jepa", "continuity", "movement", "stiffness"],
        help="Use this method for both member rankings.",
    )
    parser.add_argument(
        "--opening",
        action="append",
        nargs=3,
        metavar=("SIDE", "STORY", "BAY"),
        default=[],
        help="Exclude a known opening during diagnosis. Repeat for multiple openings.",
    )
    parser.add_argument(
        "--transfer-checks",
        type=int,
        choices=range(1, 7),
        default=1,
        help="Concurrent scoring processes for the transfer study during verify (default 1).",
    )
    parser.add_argument(
        "--sizing-workers",
        type=int,
        choices=range(1, 13),
        default=2,
        help="Concurrent processes for the sizing studies and their replays.",
    )
    parser.add_argument(
        "--shed-workers",
        type=int,
        choices=range(1, 9),
        default=4,
        help="Concurrent workers for the shed interaction study.",
    )
    args = parser.parse_args()
    task = args.experiment
    if args.transfer_checks != 1 and task != "verify":
        parser.error("--transfer-checks applies to verify only.")
    debugger = RUNS / "debugger"
    members = RUNS / "members"
    has_members = (members / "metrics.json").exists()
    if args.opening and task != "diagnose":
        parser.error("--opening applies to diagnose only.")
    if args.model and task not in ("diagnose", "inspect", "match"):
        parser.error("--model applies to diagnose, inspect or match.")
    if (args.readings or args.fit_load) and task != "match":
        parser.error("--readings and --fit-load apply to match only.")
    has_sensors = (members / "sensor-metrics.json").exists()
    if task == "audit-match" and not (members / "projected-metrics.json").exists():
        parser.error("Run projected before auditing live roof matches.")
    if task == "time-match" and not has_sensors:
        parser.error("Run sensors before timing roof matching.")
    if task == "match":
        if bool(args.model) != bool(args.readings):
            parser.error(
                "Supply both --model and --readings, or neither for the example."
            )
        if (
            args.fit_load == "projected"
            and not (members / "projected-selection.json").exists()
        ):
            parser.error("Run projected first to train the load-adjusted models.")
        if not has_sensors:
            parser.error("Run sensors first to train the matching models.")
    if args.resume and task not in (
        "members",
        "sensors",
        "load-study",
        "projected",
        "shed",
        "active",
        "confirm-active",
        "stopping",
    ):
        parser.error(
            "--resume applies to members, sensors, load-study, projected, shed, active, confirm-active and stopping only."
        )
    if (args.method or args.known_gap) and task != "inspect":
        parser.error("--method and --known-gap apply to inspect only.")
    if task == "inspect" and not has_members:
        parser.error("Run members first to train the review models.")
    if task == "diagnose" and not (debugger / "jepa.pt").exists():
        parser.error("Run debugger first to pretrain the model.")
    hybrid = RUNS / "hybrid"
    corners = RUNS / "corners"
    corner_search = task == "search" and args.strategy in ("corners", "corners-diverse")
    if args.strategy and task != "search":
        parser.error("--strategy applies to search only.")
    if corner_search and not (corners / "selection.json").exists():
        parser.error("Run corners first to train the corner models.")
    if (
        task == "search"
        and not corner_search
        and not (hybrid / "selection.json").exists()
    ):
        parser.error("Run hybrid first to select a strategy.")
    if not __debug__:
        parser.error("Run without Python optimization so benchmark checks are active.")
    planner = RUNS / "planner"
    if task == "plan" and not (planner / "jepa0.pt").exists():
        parser.error("Run the planner benchmark first to train the policy.")
    if task == "shortlist" and not (RUNS / "pairs" / "jepa0.pt").exists():
        parser.error("Run the pairs benchmark first to train the ranker.")
    single, pairs = RUNS / "single", RUNS / "pairs"
    has_pairs = (pairs / "ranking.json").exists()
    has_single = (single / "metrics.json").exists()
    has_planner = (planner / "paths.json").exists()
    has_hybrid = (hybrid / "metrics.json").exists()
    has_corners = (corners / "metrics.json").exists()
    has_debugger = (debugger / "examples.json").exists()
    has_transfer = (RUNS / "transfer" / "report.json").is_file()
    has_proposals = (RUNS / "sizing" / "proposal" / "portfolio.json").is_file()
    has_sizing = (RUNS / "sizing" / "metrics.json").is_file()
    has_world = (RUNS / "world" / "demo.json").is_file()
    has_policy = (RUNS / "transfer" / "policy-report.json").is_file()
    has_shed = (RUNS / "shed" / "comparison.json").is_file()
    has_acquisition = any((RUNS / "shed" / "acquisition").rglob("results.json"))
    has_search = (RUNS / "shed" / "search" / "metrics.json").is_file()
    if task in ("verify", "demo") and not (
        has_shed
        or has_transfer
        or has_proposals
        or has_sizing
        or has_world
        or has_policy
        or (RUNS / "revisions" / "preview.json").is_file()
        or has_members
        or has_corners
        or has_debugger
        or has_pairs
        or has_planner
        or has_hybrid
        or (task == "verify" and (has_single or has_acquisition or has_search))
    ):
        parser.error("Run a benchmark first to generate local outputs.")
    if task in (
        "arena",
        "arena-search",
        "arena-train",
        "arena-learn",
        "arena-transfer",
        "arena-play",
        "arena-witness",
        "arena-replicate",
        "arena-batch",
        "arena-hybrid",
        "arena-rewire",
        "arena-openings",
        "arena-fleet",
    ):
        for key in (
            "OPENBLAS_NUM_THREADS",
            "OMP_NUM_THREADS",
            "MKL_NUM_THREADS",
            "RAYON_NUM_THREADS",
        ):
            os.environ[key] = "1"

        def module(name, *args):
            subprocess.run([sys.executable, "-m", name, *args], cwd=HERE, check=True)

        workers = ["--workers", str(args.shed_workers)]
        if task == "arena-train":
            module("arena.experiment", *workers)
            return
        if task == "arena-learn":
            for stage in ("counterfactual", "imitation", "compare"):
                module(f"arena.{stage}", *workers)
            module("arena.confirm")
            module("arena.tiny")
            module("arena.confirm", "--compact")
            return
        if task in (
            "arena-transfer",
            "arena-play",
            "arena-witness",
            "arena-replicate",
            "arena-batch",
            "arena-hybrid",
            "arena-rewire",
            "arena-openings",
            "arena-fleet",
        ):
            if task == "arena-replicate" and not all(
                (RUNS / "arena" / "packing" / f"puct-{k}" / "model.pt").exists()
                for k in (1, 2, 3)
            ):
                parser.error("Run arena-play first to train the three search policies.")
            if (
                task == "arena-transfer"
                and not (RUNS / "arena" / "siblings" / "direct-1" / "model.pt").exists()
            ):
                parser.error("Run arena-learn first to generate the sibling models.")
            os.environ["ARENA_SOLVER"] = str(solver(arena=True))
            if not os.environ.get("PAIR_SOLVER"):
                os.environ["PAIR_SOLVER"] = str(
                    cargo_example(
                        "arena_pair",
                        [
                            "--manifest-path",
                            str(HERE / "shed" / "Cargo.toml"),
                            "--example",
                            "arena_pair",
                        ],
                    )
                )
            if task == "arena-replicate":
                module("arena.packing_data", "--replicate", *workers)
                module("arena.projection", "--splits", "replication", *workers)
                module("arena.forecast_compare")
                module("arena.forecast_audit", *workers)
            elif task == "arena-fleet":
                os.environ["SOLVER"] = str(solver())
                if not all(
                    (RUNS / "arena" / "openings" / f"predictor-{k}.pt").exists()
                    for k in (1, 2, 3)
                ):
                    module(
                        "arena.openings", "--splits", "train", "validation", *workers
                    )
                    module("arena.opening_model", *workers)
                module("arena.fleet_data", *workers)
                module("arena.fleet_order")
                module("arena.fleet_study")
                module("arena.fleet_learn")
                module("arena.fleet_audit", *workers)
                module("arena.fleet_margin", *workers)
                module("arena.fleet_repair", *workers)
                module("arena.fleet_export")
                print(RUNS / "arena" / "fleet.html")
            elif task == "arena-openings":
                if not all(
                    (RUNS / "arena" / "rewire" / f"guided-{k}" / "model.pt").exists()
                    for k in (1, 2, 3)
                ):
                    module("arena.rewire", "--splits", "train", "validation", *workers)
                    module("arena.rewire_train", "--guided-only", *workers)
                for name in (
                    "openings",
                    "opening_model",
                    "opening_eval",
                    "opening_pair",
                    "opening_audit",
                ):
                    module(f"arena.{name}", *workers)
            elif task == "arena-rewire":
                module("arena.rewire", *workers)
                module("arena.rewire_train", *workers)
                module("arena.rewire_eval")
                module("arena.rewire_audit", *workers)
                module("arena.rewire_confirm", *workers)
                module("arena.rewire_audit", "--matched", *workers)
                module("arena.rewire_live")
            elif task == "arena-hybrid":
                for stage in ("hybrid_data", "hybrid_model"):
                    module(f"arena.{stage}", *workers)
                module("arena.hybrid_eval")
                module("arena.hybrid_audit", *workers)
                module("arena.hybrid_live", *workers)
                module("arena.hybrid_live", "--audit", *workers)
                module("arena.hybrid_switch", *workers)
            elif task == "arena-batch":
                module("arena.batch_study")
                module("arena.sequence", *workers)
            elif task == "arena-witness":
                os.environ["SOLVER"] = str(solver())
                module("arena.packing_witness", "--check")
                module("arena.packing_witness", "--check", "--margin")
                module("arena.interaction")
            else:
                module(
                    "arena.transfer"
                    if task == "arena-transfer"
                    else "arena.packing_study",
                    *workers,
                )
            return
        os.environ["SOLVER"] = str(solver())
        os.environ["ARENA_SOLVER"] = str(solver(arena=True))
        if task == "arena-search":
            for name, flags in (("layouts", []), ("locked", ["--locked"])):
                module(
                    "arena.optimise",
                    "--name",
                    name,
                    "--count",
                    "32",
                    "--steps",
                    "250",
                    *workers,
                    *flags,
                )
                module("arena.audit", "--name", name, *workers)
            module("arena.shortlist")
            return
        module(
            "unittest",
            "arena.test_mechanics",
            "arena.test_play",
            "arena.test_research",
            "arena.test_stock",
            "arena.test_planning",
            "arena.test_batch",
            "arena.test_hybrid",
            "arena.test_rewire",
            "arena.test_openings",
            "arena.test_fleet",
        )
        module("arena.replay")
        module("arena.gallery")
        print(RUNS / "arena" / "index.html")
        return
    if task in ("shed-interactions", "shed-graph", "shed-duel"):
        RUNS.mkdir(exist_ok=True)
        os.environ["SOLVER"] = str(solver())
        for key in (
            "OPENBLAS_NUM_THREADS",
            "OMP_NUM_THREADS",
            "MKL_NUM_THREADS",
            "RAYON_NUM_THREADS",
        ):
            os.environ[key] = "1"
        workers = ["--workers", str(args.shed_workers)]
        if task == "shed-duel":
            run(RUNS, "shed/duel_data.py", *workers)
            run(RUNS, "shed/duel_train.py")
            run(RUNS, "shed/duel_expand.py", *workers)
            run(RUNS, "shed/duel_report.py")
            run(RUNS, "shed/test_duel.py", "--live")
            return
        if task == "shed-graph":
            run(RUNS, "shed/graph_cases.py", *workers)
            for method in ("nodes", "graph", "jepa", "shuffled"):
                run(RUNS, "shed/graph_rank.py", method)
            run(RUNS, "shed/graph_report.py")
            run(RUNS, "shed/test_graph_shed.py", "--live")
            return
        run(RUNS, "shed/interaction_data.py", *workers)
        run(RUNS, "shed/interaction_data.py", *workers, "--audit")
        run(RUNS, "shed/interaction_train.py")
        run(RUNS, "shed/interaction_data.py", *workers, "--replication")
        run(RUNS, "shed/interaction_data.py", *workers, "--replication", "--audit")
        run(RUNS, "shed/interaction_train.py", "--replication")
        run(RUNS, "shed/test_interactions.py", "--live")
        return
    if task == "shed-restraints":
        RUNS.mkdir(exist_ok=True)
        os.environ["SOLVER"] = str(solver())
        run(RUNS, "shed/restraints.py")
        run(RUNS, "shed/test_restraints.py", "--live")
        return
    if task == "shed-challenge":
        RUNS.mkdir(exist_ok=True)
        os.environ["SOLVER"] = str(solver())
        run(RUNS, "shed/challenge.py", "--generate")
        for study in (
            "challenge_audit",
            "challenge_rank",
            "retrofit",
            "spring_report",
            "challenge_report",
        ):
            run(RUNS, f"shed/{study}.py")
        run(RUNS, "shed/test_challenge.py", "--live")
        return
    if task == "shed-spatial":
        RUNS.mkdir(exist_ok=True)
        os.environ["SOLVER"] = str(solver())
        run(RUNS, "shed/spatial.py")
        return
    if task == "shed-tubes":
        RUNS.mkdir(exist_ok=True)
        run(RUNS, "shed/test_tubes.py")
        run(RUNS, "shed/tubes.py", "--check")
        return
    if task == "shed-families":
        RUNS.mkdir(exist_ok=True)
        os.environ["SOLVER"] = str(solver())
        run(RUNS, "shed/test_families.py", "--live")
        run(RUNS, "shed/families.py", "--solver", os.environ["SOLVER"])
        return
    if task == "shed":
        RUNS.mkdir(exist_ok=True)
        run(RUNS, "shed/compare.py", *(["--resume"] if args.resume else []))
        run(RUNS, "shed/test_compare.py", "--live")
        gallery()
        run(RUNS, "demo/shed_check.js")
        print((RUNS / "shed.html").as_uri())
        return
    if task in ("preview", "gallery", "verify"):
        RUNS.mkdir(exist_ok=True)
        if task == "gallery":
            gallery()
            print((RUNS / "index.html").as_uri())
            return
        if task == "preview":
            run(RUNS, "bracing/member_bundle.py")
            print((RUNS / "preview.html").as_uri())
            return

    if task not in ("verify", "demo", "diagnose"):
        os.environ["SOLVER"] = str(solver())
    RUNS.mkdir(exist_ok=True)
    force_metrics = RUNS / "world" / "force-study" / "metrics.json"
    review = force_metrics.parent / "review.json"
    updates = review.parent / "updates" / "metrics.json"
    workers = ["--workers", str(args.sizing_workers)]
    if task == "sizing" or (task == "verify" and has_sizing):
        os.environ["SOLVER"] = str(solver())
        os.environ["SIZING_SOLVER"] = str(solver(sizing=True))
        flags = workers + (["--check"] if task == "verify" else [])
        run(RUNS, "sizing/test_sizing.py", "--live")
        run(RUNS, "sizing/study.py", *flags)
        run(RUNS, "sizing/second_order.py", *flags)
        run(RUNS, "sizing/taper.py", *flags)
        run(RUNS, "sizing/confirmation.py", *flags)
        run(RUNS, "sizing/robust.py", *flags)
        if task == "sizing":
            run(RUNS, "sizing/demo.py")
            gallery()
            run(RUNS, "demo/sizing_check.js")
            print((RUNS / "sizing.html").as_uri())
            return
    if task == "sizing-shortlist" or (
        task == "verify" and (RUNS / "sizing" / "shortlist.json").is_file()
    ):
        if not has_sizing or not has_world:
            parser.error("Run sizing and world before comparing layout shortlists.")
        run(RUNS, "sizing/shortlist.py", *(["--check"] if task == "verify" else []))
        if task == "sizing-shortlist":
            return
    if task == "sizing-proposals" or (task == "verify" and has_proposals):
        os.environ["SOLVER"] = str(solver())
        check = ["--check"] if task == "verify" else []
        if not check:
            os.environ["SIZING_SOLVER"] = str(solver(sizing=True))
            run(RUNS, "sizing/proposal_data.py", *workers)
            run(RUNS, "sizing/proposal.py")
        run(RUNS, "sizing/test_proposal.py")
        for script in ("proposal_eval", "proposal_check", "portfolio"):
            run(RUNS, f"sizing/{script}.py", *workers, *check)
        run(RUNS, "sizing/propose.py", "--demo", *check)
        if not check:
            gallery()
            run(RUNS, "demo/proposals_check.js")
            print((RUNS / "proposals.html").as_uri())
            return
    if task == "force-update":
        if not review.is_file():
            parser.error("Run force-review first to fit the warning scores.")
        run(RUNS, "world/force_data.py", "--update")
        run(RUNS, "world/force_update.py", "cache")
        run(RUNS, "world/test_force_update.py", "--live")
        run(RUNS, "world/force_update.py", "learn")
        run(RUNS, "world/update_eval.py")
        return
    if task == "verify" and updates.is_file():
        run(RUNS, "world/test_force_update.py")
        run(RUNS, "world/update_eval.py", "--check")
    if task == "force-review":
        if not force_metrics.exists():
            parser.error("Run force-study first to train the force predictors.")
        run(RUNS, "world/force_data.py", "--review")
        run(RUNS, "world/test_force_review.py", "--live")
        run(RUNS, "world/force_review.py")
        gallery()
        run(RUNS, "demo/priority_check.js")
        print((RUNS / "priority.html").as_uri())
        return
    if task == "verify" and review.is_file():
        run(RUNS, "world/test_force_review.py")
        run(RUNS, "world/force_review.py", "--check")
    if task == "force-study":
        if not all((RUNS / "world" / f"jepa-{s}.pt").is_file() for s in (11, 23, 47)):
            parser.error("Run world first to train the movement models.")
        run(RUNS, "world/force_data.py")
        for step in ("cache", "decoder", "correction"):
            run(RUNS, "world/force_model.py", step)
        run(RUNS, "world/test_force_study.py", "--live")
        run(RUNS, "world/force_eval.py")
        print(force_metrics.as_uri())
        return
    if task == "verify" and force_metrics.is_file():
        run(RUNS, "world/test_force_study.py")
        run(RUNS, "world/force_eval.py", "--check")
    if task == "world" or (task == "verify" and has_world):
        if task == "world":
            run(RUNS, "world/data.py")
            for method in ("direct", "jepa"):
                for seed in (11, 23, 47):
                    run(RUNS, "world/train.py", method, str(seed))
            run(RUNS, "world/audit.py")
        flags = ["--check"] if task == "verify" else []
        run(RUNS, "world/test_world.py", *(["--live"] if not flags else []))
        run(RUNS, "world/evaluate.py", *flags)
        if task == "world":
            run(RUNS, "world/forces.py", "--benchmark")
            run(RUNS, "world/demo.py")
        gallery()
        run(RUNS, "demo/world_check.js")
        if task == "world":
            print((RUNS / "world.html").as_uri())
            return
    if task == "policy":
        if not (RUNS / "transfer" / "four_labels-137-pre.pt").is_file():
            parser.error(
                "Run transfer first to train the four-stack and single/triple models."
            )
        run(RUNS, "bracing/shortlist_policy.py", "generate")
        run(RUNS, "bracing/shortlist_policy.py", "score")
        run(RUNS, "bracing/transfer_loads.py")
        gallery()
        run(RUNS, "demo/policy_check.js")
        print((RUNS / "policy.html").as_uri())
        return
    if task == "verify" and has_policy:
        run(
            RUNS,
            "bracing/shortlist_policy.py",
            "check",
            "--workers",
            str(args.transfer_checks),
        )
    if task == "transfer":
        transfer_study(False)
        gallery()
        run(RUNS, "demo/transfer_check.js")
        print((RUNS / "transfer.html").as_uri())
        return
    if task == "verify" and has_transfer:
        transfer_study(True, args.transfer_checks)
    if task == "stopping":
        stopping_study(members, args)
        return
    if task == "confirm-active":
        confirm_study(members, args)
        return
    if task == "active":
        active_study(members, args)
        return
    if task == "revisions":
        run(RUNS, "bracing/test_revision.py", "--live")
        gallery()
        run(RUNS, "demo/revision_check.js")
        print((RUNS / "revision.html").as_uri())
        print((RUNS / "revisions" / "report.json").as_uri())
        return
    if task == "review":
        hybrid.mkdir(exist_ok=True)
        run(hybrid, "bracing/story_review.py")
    if task in ("all", "sweep"):
        tmp = RUNS / "variants.tmp"
        with tmp.open("w") as output:
            run(RUNS, "bracing/frame_sweep.py", stdout=output)
        tmp.replace(RUNS / "variants.csv")
    if task in ("all", "single"):
        single.mkdir(exist_ok=True)
        run(single, "bracing/generate.py")
        run(single, "bracing/train.py")
    if task in ("all", "single") or (task == "verify" and has_single):
        run(single, "bracing/verify.py")
    if task in ("all", "pairs"):
        pairs.mkdir(exist_ok=True)
        run(pairs, "bracing/pairs_generate.py")
        run(pairs, "bracing/pairs_train.py")
    if task in ("all", "pairs") or (task == "verify" and has_pairs):
        check = ["--check"] if task == "verify" else []
        run(pairs, "bracing/pairs_eval.py", *check)
    if task in ("all", "pairs", "shortlist"):
        run(pairs, "bracing/shortlist.py")
    if task in ("all", "pairs") or (task in ("verify", "demo") and has_pairs):
        run(pairs, "demo/pairs_demo.py")
        run(pairs, "demo/pairs_check.js")
        print((pairs / "demo.html").as_uri())
    if task == "audit-match":
        run(members, "bracing/audit_match.py")
    if task == "time-match":
        run(members, "bracing/bench_match.py")
    if task == "benchmark":
        run(RUNS, "bracing/bench_batch.py")
    needs_planner = task == "hybrid" and not all(
        (planner / file).exists()
        for file in ("plans.jsonl", "jepa0.pt", "jepa1.pt", "jepa2.pt")
    )
    if task in ("planner", "all") or needs_planner:
        planner.mkdir(exist_ok=True)
        run(planner, "bracing/plan_data.py")
        run(planner, "bracing/plan_train.py")
    if task in ("planner", "all"):
        run(planner, "bracing/plan_eval.py")
    if task in ("planner", "plan", "all"):
        run(planner, "bracing/planner.py")
    if task == "verify" and (planner / "metrics.json").exists():
        run(planner, "bracing/plan_eval.py", "--check")
    if (
        task in ("all", "planner", "verify", "demo")
        and (planner / "paths.json").exists()
    ):
        run(planner, "demo/pairs_demo.py", "--planner")
        run(planner, "demo/pairs_check.js")
        print((planner / "demo.html").as_uri())
    if task in ("hybrid", "all"):
        hybrid.mkdir(exist_ok=True)
        run(hybrid, "bracing/hybrid_data.py")
        run(hybrid, "bracing/layout_train.py")
    if task in ("hybrid", "all") or (
        task == "verify" and (hybrid / "metrics.json").exists()
    ):
        for phase in ("select", "test"):
            run(
                hybrid,
                "bracing/hybrid_eval.py",
                phase,
                *(["--check"] if task == "verify" else []),
            )
    if task in ("hybrid", "all", "search") and not corner_search:
        run(hybrid, "bracing/hybrid.py", args.strategy or "selected")
        if task != "search":
            run(hybrid, "bracing/test_hybrid.py")
    if (
        task in ("hybrid", "all", "demo", "verify")
        and (hybrid / "metrics.json").exists()
    ):
        run(hybrid, "bracing/hybrid_demo.py")
        run(hybrid, "demo/hybrid_check.js")
        print((hybrid / "demo.html").as_uri())
    if task in ("corners", "all"):
        if task == "corners" and not has_hybrid:
            run(RUNS, "pipeline.py", "hybrid")
        corners.mkdir(exist_ok=True)
        run(corners, "bracing/corner_model.py")
        run(corners, "bracing/corner_eval.py", "select")
        run(corners, "bracing/corner_data.py")
        run(corners, "bracing/corner_eval.py", "test")
        run(corners, "bracing/test_corners.py")
    if task == "verify" and has_corners:
        for phase in ("select", "test"):
            run(corners, "bracing/corner_eval.py", phase, "--check")
    if task in ("corners", "all") or corner_search:
        extra = ["--diverse"] if args.strategy == "corners-diverse" else []
        run(corners, "bracing/corner_search.py", *extra)
    if task in ("corners", "all") or (task in ("verify", "demo") and has_corners):
        run(corners, "bracing/hybrid_demo.py", "--corners")
        run(corners, "demo/hybrid_check.js")
        print((corners / "demo.html").as_uri())
    train_debugger = task in ("all", "debugger")
    if train_debugger:
        debugger.mkdir(exist_ok=True)
        run(debugger, "bracing/debug_model.py")
    if train_debugger or (task == "verify" and has_debugger):
        check = ["--check"] if task == "verify" else []
        for phase in ("calibrate", "test", "stress"):
            run(debugger, "bracing/debug_eval.py", phase, *check)
        if train_debugger:
            run(debugger, "bracing/debug_review.py", "build")
        run(debugger, "bracing/test_debugger.py")
    if train_debugger or task == "diagnose":
        source = ["--model", args.model.resolve(strict=True)] if args.model else []
        for item in args.opening:
            source.extend(["--opening", *item])
        run(debugger, "bracing/debug_review.py", "review", *source)
    if train_debugger or (task in ("demo", "verify") and has_debugger):
        run(debugger, "bracing/debug_review.py", "demo")
        run(debugger, "demo/debug_check.js")
        print((debugger / "demo.html").as_uri())
    if task in ("members", "inspect") or (task in ("verify", "demo") and has_members):
        member_study(members, args)
    if task in ("sensors", "match", "load-study", "projected") or (
        task in ("verify", "demo") and has_sensors
    ):
        sensor_study(members, args)
    if task in ("verify", "demo"):
        if task == "verify" and (members / "active" / "irregular.json").exists():
            active_study(members, args)
        if (
            task == "verify"
            and (members / "active" / "robust" / "confirmation.json").exists()
        ):
            confirm_study(members, args)
        if (
            task == "verify"
            and (members / "active" / "robust" / "stopping.json").exists()
        ):
            stopping_study(members, args)
        if task == "verify" and has_search:
            run(RUNS, "shed/test_search.py")
            run(RUNS, "shed/search.py", "check")
        if task == "verify" and has_acquisition:
            run(RUNS, "shed/test_acquisition.py")
            run(RUNS, "shed/acquisition.py", "--check")
            if (RUNS / "shed" / "acquisition" / "confirmation.json").is_file():
                run(RUNS, "shed/confirm_sampling.py", "--check")
        gallery()
        run(RUNS, "demo/sensors_check.js", "preview.html")
        run(RUNS, "demo/active_check.js")
        run(RUNS, "demo/gallery_check.js")
        run(RUNS, "demo/proposals_check.js")
        run(RUNS, "demo/sizing_check.js")
        run(RUNS, "demo/priority_check.js")
        run(RUNS, "demo/transfer_check.js")
        run(RUNS, "demo/policy_check.js")
        check_tables = task == "verify" and has_shed
        run(RUNS, "shed/test_compare.py", *(["--live"] if check_tables else []))
        run(RUNS, "bracing/test_revision.py")
        run(RUNS, "demo/revision_check.js")
        run(RUNS, "demo/shed_check.js")
        print((RUNS / "index.html").as_uri())
    print(f"Results in {RUNS}")


if __name__ == "__main__":
    main()
