"""Compare decisions after four readings with stopping at the first suggestion."""

import argparse

from robust_data import GROUPS, build

# Register a disjoint cohort only in this opt-in experiment. Reuse the exact
# generator and source checks used by confirmation.
COHORT = "stopping"
SEEDS = range(67000, 68024)


def register():
    if any(
        set(SEEDS).intersection(ids) for name, ids in GROUPS.items() if name != COHORT
    ):
        raise ValueError("Repeated frame in stopping study")
    GROUPS[COHORT] = SEEDS


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["generate"])
    parser.add_argument("--workers", type=int, default=2, choices=range(1, 9))
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    register()
    build(COHORT, args.workers, args.resume)
