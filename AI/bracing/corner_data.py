"""Unseen larger grids for the corner model comparison."""

from hybrid_data import HOLDOUT, VALIDATION, generate
from plan_data import TEST, TRAIN

FRESH = range(6000, 6800)

if __name__ == "__main__":
    for previous in (TRAIN, TEST, VALIDATION, HOLDOUT):
        assert set(FRESH).isdisjoint(previous)
    generate({"fresh": FRESH})
