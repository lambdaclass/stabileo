"""Check the one-observation boundary, move identity and withheld labels."""

import argparse
from unittest.mock import patch

import numpy as np
import torch
from force_data import ALL_GROUPS, UPDATE_GROUPS, read, scenario
from force_data import labels as solve
from force_update import SOURCES, Update, labels, remaining, stored, take
from update_eval import alternatives, metrics, sharing, slopes


def checks(live):
    torch.manual_seed(8)
    torch.set_num_threads(1)
    fit, validate, *tests = [
        set(range(i, i + n)) for i, n in (ALL_GROUPS[g] for g in SOURCES)
    ]
    assert not fit & validate
    assert not (fit | validate) & set.union(*tests) and not tests[0] & tests[1]
    for group, (start, _) in UPDATE_GROUPS.items():
        row, edits, _ = scenario(group, start)
        assert len(set(edits)) == 17
        if live:
            fields, _ = solve((group, start))
            cached, _ = read(group)
            np.testing.assert_allclose(fields, cached[0], rtol=1e-10, atol=1e-8)
        with patch("force_data.invoke", side_effect=AssertionError("Unplanned solve")):
            batch = tuple(x[:2] for x in stored(group))
            truth = labels(group)[0][:2]
            ids = batch[3]
            for j, (remove, add) in enumerate(ids[0].int().tolist()):
                assert set(edits[j + 1]) == set(edits[0]) - {remove} | {add}
            choice = torch.tensor([0, 9])
            relationship = sharing(ids, choice)
            for categories in relationship:
                assert categories.bincount().tolist() == [9, 3, 3, 1]
            mask = remaining(batch, choice)
            assert take(mask, choice).sum().item() == 0
            assert (
                mask[0].sum().item()
                == 15 * len(row["model"]["supports"]) * row["layout"][2]
            )
            # Altering unqueried truth cannot affect a prediction. Altering
            # the queried truth cannot change the scoring set or denominator.
            net = Update().eval()
            observed = take(truth, choice)
            coeff = torch.tensor([0.25, 0.4, 0.5, 1.0])
            pred = alternatives(batch, choice, observed, [net], coeff)
            altered = truth + 1000 * mask
            other = alternatives(batch, choice, take(altered, choice), [net], coeff)
            flipped = tuple(x.flip(1) for x in batch[:-1]) + (batch[-1],)
            reversed_pred = alternatives(flipped, 15 - choice, observed, [net], coeff)
            for key, field in pred.items():
                torch.testing.assert_close(other[key], field)
                torch.testing.assert_close(reversed_pred[key].flip(1), field)
                torch.testing.assert_close(
                    metrics(field, truth, mask),
                    metrics(field, truth + (1 - mask) * 1000, mask),
                )
            torch.testing.assert_close(
                net(batch, choice, take(batch[1], choice)), batch[1]
            )
            torch.testing.assert_close(
                slopes(batch, batch[1] + 1), torch.ones(4), atol=1e-5, rtol=1e-5
            )
    print("One-observation checks passed")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--live", action="store_true")
    checks(p.parse_args().live)
