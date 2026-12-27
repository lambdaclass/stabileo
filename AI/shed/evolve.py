"""Evolve a variable number of joints and asymmetric web connections."""

import random

from open_truss import Genome


def child(left, right, rng, step):
    """Cross over panel genes, mutate geometry or connectivity, then resize a group."""
    a, b = left["design"], right["design"]
    cut = rng.randrange(1, len(a.web))
    web = list(a.web[:cut] + b.web[cut:])
    offsets = list(a.offsets[:cut] + b.offsets[cut:])
    sizes = list(a.sizes)
    i = rng.randrange(len(web))
    # Preserve a route to fresh joints even after simple webs dominate selection.
    if step % 5 == 0:
        web[i] = "H"
        offsets[i] = rng.uniform(0.26, 0.74)
    else:
        for j in rng.sample(range(len(web)), rng.choice([1, 1, 2, 3])):
            web[j] = rng.choice([w for w in "DUX" if w != web[j]])
    if rng.random() < 0.55:
        k = rng.randrange(3)
        sizes[k] = max(3, min(5, sizes[k] + (-1 if left["passed"] else 1)))
    return Genome("".join(web), tuple(sizes), tuple(offsets))


def fitness(row):
    return (0, row["kg"]) if row["passed"] else (1, row["risk"])


def evolve(founders, query, budget, seed, *, selection=True):
    """Use an equal-budget frozen-parent ablation to measure selection and inheritance."""
    rng = random.Random(seed)
    population = list(founders)
    seen = {r["design"].key() for r in population}
    for step in range(budget - len(founders)):
        parents = sorted(population, key=fitness)[:5] if selection else founders
        for _ in range(100):
            a, b = rng.sample(parents, 2)
            if selection and fitness(b) < fitness(a):
                a, b = b, a
            g = child(a, b, rng, step)
            if g.key() not in seen:
                break
        else:
            raise ValueError("Could not propose a distinct child")
        seen.add(g.key())
        row = query(g)
        row["parents"] = [population.index(a), population.index(b)]
        population.append(row)
    return population
