"""Synthetic facade graphs. Each cell stores two bits for its two diagonals."""

import random

import torch

# Each cohort has its own seed range. Test graphs have more stories and bays.
TRAIN = ((range(10000, 10512), 4, 3), (range(11000, 11512), 5, 4))
VALIDATION = (range(12000, 12256), 5, 4)
TEST = (range(13000, 13600), 6, 5)
STRESS = (range(14000, 14300), 6, 5)
SIDES = ("South", "North", "West", "East")


def pattern(seed, stories, bays, *, irregular=False):
    rng = random.Random(seed)
    cells = torch.zeros(4, stories, bays, dtype=torch.long)
    for face in range(4):
        # A mix of continuous X, alternating and single-diagonal stacks.
        for bay in rng.sample(range(bays), rng.choice([1, 2, 2, 3])):
            style = rng.choice(["X", "X", "alternating", "single"])
            bit = rng.choice([1, 2])
            for z in range(stories):
                cells[face, z, bay] = 3 if style == "X" else bit
                if style == "alternating":
                    bit = 3 - bit
        # Held-out stress cases include intentional offsets in the upper stories.
        if irregular and rng.random() < 0.5:
            start = rng.randrange(2, stories - 1)
            row = cells[face, start]
            src = rng.choice(row.nonzero().flatten().tolist())
            dest = rng.choice((row == 0).nonzero().flatten().tolist())
            cells[face, start:, dest] = cells[face, start:, src].clone()
            cells[face, start:, src] = 0
    # Some bays deliberately have a gap, sometimes with a brace moved over.
    openings = []
    for _ in range(rng.randint(2, 5) if irregular else rng.choice([0, 0, 1, 1, 2])):
        face, z, bay = rng.choice(cells.nonzero().tolist())
        state = int(cells[face, z, bay])
        if state == 3 and rng.random() < 0.5:
            cells[face, z, bay] = rng.choice([1, 2])
        else:
            cells[face, z, bay] = 0
            choices = [
                b
                for b in (bay - 1, bay + 1)
                if 0 <= b < bays
                and not cells[face, z, b]
                and (face, z, b) not in openings
            ]
            if choices and rng.random() < 0.5:
                cells[face, z, rng.choice(choices)] = state
        openings.append((face, z, bay))
    return cells, openings


def clean(cohort):
    seeds, stories, bays = cohort
    return torch.stack([pattern(seed, stories, bays)[0] for seed in seeds])


def pairs(cohort, *, irregular=False):
    seeds, stories, bays = cohort
    original = []
    altered = []
    faults = []
    openings = []
    bits = torch.tensor([1, 2])
    for seed in seeds:
        cells, gaps = pattern(seed, stories, bays, irregular=irregular)
        copy = cells.clone()
        choices = (cells[..., None] & bits).nonzero().tolist()
        f, z, b, d = random.Random(seed + 100000).choice(choices)
        copy[f, z, b] ^= 1 << d
        original.append(cells)
        altered.append(copy)
        faults.append((f, z, b, d))
        openings.append(gaps)
    return torch.stack(original), torch.stack(altered), torch.tensor(faults), openings
