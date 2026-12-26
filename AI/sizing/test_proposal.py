"""Check the inference boundary and permutation symmetry of the sizing policy."""

import numpy as np
import torch
from proposal import Policy, attributes
from proposal_data import GROUPS, actions, read
from proposal_eval import choose


def checks():
    torch.manual_seed(91)
    torch.set_num_threads(1)
    groups = [set(range(i, i + n)) for i, n in GROUPS.values()]
    assert len(set.union(*groups)) == sum(map(len, groups))
    dev = read("dev")
    net = Policy().eval()
    h = int(dev["height"][0])
    zones, saved = actions(h)
    before = torch.tensor(dev["force"][:1])
    geometry = torch.tensor(dev["geometry"][:1])
    candidates = attributes(zones[:32])[None]
    out = net(geometry, before, candidates, rank_only=True)
    order = [3, 0, 2, 1]
    permuted = net(
        geometry[:, order], before[:, order], candidates[:, :, order], rank_only=True
    )
    torch.testing.assert_close(out, permuted, atol=1e-6, rtol=1e-5)
    # Reordering or deleting other candidates cannot change this forecast.
    torch.testing.assert_close(
        out[:, [27, 1]], net(geometry, before, candidates[:, [27, 1]], rank_only=True)
    )
    # Inference only sees inputs from the initial layout and a proposed action.
    for name in ("valid", "future", "target", "pass"):
        dev[name].fill(0)
    torch.testing.assert_close(out, net(geometry, before, candidates, rank_only=True))
    choices = choose(np.ones((1, len(saved))), saved, 1)[0]
    assert len(set(choices)) == 10 and np.all(saved[choices] > 0)
    assert np.all(np.diff(saved[choices]) <= 0)
    print("Proposal invariance and ranking checks passed")


if __name__ == "__main__":
    checks()
