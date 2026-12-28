"""Learned forecasts of multi-edit sequences from one solved roof."""

import numpy as np
import torch
from edit_state import GROUPS, Frozen, Reduced
from torch import nn
from tubes import AREA

KINDS = ("refined", "hybrid", "direct", "rollout")
CASES = 4
FLOOR = 1e-4


def context(b, web):
    return np.array(
        [
            b["span"] / 30,
            b["depth"] / 4,
            b["lift"],
            b["gravity"] / 10,
            b["uplift"] / 12,
            b["panels"] / 10,
            b["roller"] < b["panels"],
            b["load_pattern"] == "patch",
            b["width"] / 6,
            b["wind"] * 10,
            np.log(b.get("grip", 1.0)),
            web.count("X") / len(web),
            web[: len(web) // 2].count("U") / len(web),
        ]
    )


def logs(x):
    return np.log(np.maximum(x, FLOOR))


class Anchor:
    """Features available after one full check, plus frozen physics per candidate."""

    def __init__(self, roof, solved, ctx):
        self.solved = solved
        self.frozen = f = Frozen(roof, solved)
        size = np.asarray(solved.sizes)
        peak = abs(solved.u).argmax(0)
        cases = np.arange(CASES)
        share = f.parts[:, peak, cases] / solved.u[peak, cases]
        self.group = np.concatenate(
            [
                np.log(f.area)[:, None] - 7,
                np.log(roof.metres)[:, None] - 4,
                logs(f.member[np.arange(GROUPS), size]),
                share,
                f.energy[..., -1, -1],
            ],
            1,
        )
        self.state = np.concatenate([logs(solved.demand).ravel(), ctx])

    def static(self):
        return np.concatenate([self.state, self.group.ravel()])

    def physics(self, sizes):
        """Candidate-dependent inputs and the frozen log forecast."""
        sizes = np.atleast_2d(sizes)
        ratio = np.log(AREA[sizes] / self.frozen.area)
        member = logs(self.frozen.member[np.arange(GROUPS), sizes])
        base = logs(self.frozen(sizes)).reshape(len(sizes), -1)
        return ratio, member.reshape(len(sizes), -1), base


class EditModel(nn.Module):
    def __init__(self, kind, static, width=256):
        super().__init__()
        if kind not in KINDS:
            raise ValueError(kind)
        self.kind = kind
        outputs = 3 * CASES
        if kind == "rollout":
            self.encode = nn.Sequential(
                nn.Linear(static, width), nn.SiLU(), nn.Linear(width, width), nn.Tanh()
            )
            self.step = nn.GRUCell(GROUPS + 1, width)
            self.decode = nn.Sequential(
                nn.Linear(width, width), nn.SiLU(), nn.Linear(width, outputs)
            )
        else:
            extra = {
                "direct": GROUPS,
                "hybrid": GROUPS * (1 + CASES) + outputs,
                "refined": GROUPS * (1 + CASES) + 2 * outputs,
            }[kind]
            self.body = nn.Sequential(
                nn.Linear(static + extra, width),
                nn.SiLU(),
                nn.Linear(width, width),
                nn.SiLU(),
                nn.Linear(width, width),
                nn.SiLU(),
                nn.Linear(width, outputs),
            )
        self.register_buffer("center", torch.zeros(static))
        self.register_buffer("scale", torch.ones(static))

    def forward(self, static, ratio, member, base):
        """Return the predicted log demand for every metric and load case."""
        x = ((static - self.center) / self.scale).clamp(-5, 5)
        anchor = static[:, : 3 * CASES]
        if self.kind in ("hybrid", "refined"):
            start = base[:, : 3 * CASES]
            return start + self.body(torch.cat([x, ratio, member, base], 1))
        if self.kind == "direct":
            return anchor + self.body(torch.cat([x, ratio], 1))
        h = self.encode(x)
        eye = torch.eye(GROUPS, dtype=x.dtype)
        for g in range(GROUPS):
            move = torch.cat([eye[g].expand(len(x), -1), ratio[:, g : g + 1]], 1)
            changed = ratio[:, g : g + 1] != 0
            h = torch.where(changed, self.step(move, h), h)
        # No edits must reproduce the solved anchor.
        still = (ratio == 0).all(1, keepdim=True)
        return anchor + torch.where(still, 0.0, self.decode(h))


class Learned:
    """Average an ensemble in log space, with an optional calibrated margin."""

    def __init__(self, nets, ctx, margin=0.0):
        self.nets, self.ctx, self.margin = nets, ctx, margin

    def __call__(self, roof, solved):
        anchor = Anchor(roof, solved, self.ctx)
        static = torch.tensor(anchor.static(), dtype=torch.float32)
        reduced = Reduced(roof, solved) if self.nets[0].kind == "refined" else None

        @torch.no_grad()
        def forecast(sizes):
            parts = list(anchor.physics(sizes))
            if reduced:
                strong = logs(reduced(sizes)).reshape(len(parts[0]), -1)
                parts[2] = np.concatenate([strong, parts[2]], 1)
            parts = [torch.tensor(p, dtype=torch.float32) for p in parts]
            x = static.expand(len(parts[0]), -1)
            y = torch.stack([net(x, *parts) for net in self.nets]).mean(0)
            return np.exp(y.double().numpy() + self.margin).reshape(-1, 3, CASES)

        return forecast
