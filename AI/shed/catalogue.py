"""Generate independent exhaustive Rust baselines. No training dependencies."""

import argparse
import hashlib
import json
import math
import random
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from itertools import islice, product
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[1] / "engine"
OUTPUT = HERE.parent / "runs" / "shed"
SIZES = (600, 1000, 1500, 2200, 3200, 4600)
DESIGNS = tuple(product(range(32), SIZES, SIZES, SIZES))
STRESS = 160.0
TRAVEL = 45.0
ROOF_LEVELS = (100, 105, 110)
SPLITS = {"train": 384, "validation": 64, "test": 128, "long": 128}


def binary():
    result = subprocess.run(
        [
            "cargo",
            "build",
            "--locked",
            "--release",
            "--message-format=json-render-diagnostics",
        ],
        cwd=HERE,
        check=True,
        text=True,
        stdout=subprocess.PIPE,
    )
    for line in result.stdout.splitlines():
        item = json.loads(line)
        if item.get("executable") and item["target"]["name"] == "stabileo-shed":
            return Path(item["executable"])
    raise RuntimeError("Cargo did not produce the shed binary")


def fingerprint():
    digest = hashlib.sha256()
    for root in [HERE, ENGINE]:
        for path in [root / "Cargo.toml", *sorted((root / "src").rglob("*.rs"))]:
            digest.update(path.relative_to(HERE.parents[1]).as_posix().encode())
            digest.update(path.read_bytes())
    digest.update((HERE / "Cargo.lock").read_bytes())
    return digest.hexdigest()


def request(exe, task, brief, **kwargs):
    payload = dict(task=task, brief=brief, **kwargs)
    result = subprocess.run(
        [exe],
        input=json.dumps(payload, allow_nan=False),
        text=True,
        check=True,
        stdout=subprocess.PIPE,
    )
    return json.loads(result.stdout)


def reference(lift):
    return {"span": 30.0, "depth": 3.5, "lift": lift, "gravity": 9.0, "uplift": 12.0}


def cohort():
    for lift in [0.0, 0.75, 1.5]:
        yield f"reference-{lift:g}", reference(lift)
    for group, count in SPLITS.items():
        for i in range(count):
            name = f"{group}-{i:03}"
            rng = random.Random("shed-1/" + name)

            def draw(a, b, rng=rng):
                return round(rng.uniform(a, b), 5)

            yield (
                name,
                {
                    "span": draw(33, 37) if group == "long" else draw(24, 32),
                    "depth": draw(3.0, 5.0),
                    "lift": draw(0.0, 1.5),
                    "gravity": draw(5.0, 11.0),
                    "uplift": draw(7.0, 14.0),
                },
            )


def roof_cases(name, brief):
    """Keep the extra demo load cases outside the learning cohort."""
    yield name, brief
    for level in ROOF_LEVELS[1:]:
        yield (
            f"{name}-roof-{level}",
            {
                **brief,
                "gravity": brief["gravity"] * (level / 100),
                "uplift": brief["uplift"] * (level / 100),
            },
        )


def demo_briefs():
    for name, brief in islice(cohort(), 3):
        yield from roof_cases(name, brief)


def validate(data, brief, source):
    if (
        data["brief"] != brief
        or data["source"] != source
        or tuple(data["sizes"]) != SIZES
    ):
        raise ValueError("Incompatible shed inputs or solver source")
    if not 0 <= data["peak_residual"] <= 1e-6 or not isinstance(data["warnings"], dict):
        raise ValueError("Invalid diagnostics")
    rows = data["rows"]
    if len(rows) != len(DESIGNS) or not all(
        len(r) == 5 and all(math.isfinite(v) and v > 0 for v in r) for r in rows
    ):
        raise ValueError("Incomplete catalogue")


def read(path, brief, source):
    data = json.loads(path.read_text())
    checksum = data.pop("sha256")
    if checksum != hashlib.sha256(encode(data)).hexdigest():
        raise ValueError(f"Corrupt catalogue {path}")
    validate(data, brief, source)
    return data


def encode(data):
    return json.dumps(data, separators=(",", ":"), allow_nan=False).encode()


def generate(workers, jobs, resume):
    if not 1 <= workers <= 8:
        raise ValueError("Choose one to eight workers")
    dest = OUTPUT / "catalogues"
    dest.mkdir(parents=True, exist_ok=True)
    exe = binary()
    source = fingerprint()
    jobs = list(jobs)

    def solve(item):
        name, brief = item
        path = dest / f"{name}.json"
        if resume and path.exists():
            read(path, brief, source)
            return
        data = request(exe, "catalogue", brief)
        data.update(brief=brief, source=source)
        validate(data, brief, source)
        data["sha256"] = hashlib.sha256(encode(data)).hexdigest()
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(encode(data))
        tmp.replace(path)

    start = time.monotonic()
    with ThreadPoolExecutor(workers) as pool:
        for n, _ in enumerate(pool.map(solve, jobs), 1):
            if n <= 3 or n % 8 == 0 or n == len(jobs):
                print(
                    f"{n}/{len(jobs)} briefs, {n * len(DESIGNS) * 2:,} analyses, {time.monotonic() - start:.1f}s",
                    flush=True,
                )
    if source != fingerprint():
        raise RuntimeError("Source changed during generation")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument(
        "--full",
        action="store_true",
        help="Generate all 704 additional learning and evaluation briefs",
    )
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    generate(args.workers, cohort() if args.full else islice(cohort(), 3), args.resume)
