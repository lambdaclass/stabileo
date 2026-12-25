import json
import unittest

import numpy as np

from .cuts import subset
from .loss_batch import assemble, eliminate, envelope
from .mechanics import REFERENCE, Brief, Design
from .packing_game import Board, Edit
from .resilience import Pair


class BatchTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = json.loads((REFERENCE / "margin.json").read_text())
        cls.pair = subset(
            Pair(Brief(**spec["brief"]), Design.make(**spec["design"])), spec["keep"]
        )
        cls.board = Board(cls.pair)
        cls.base = np.array(spec["x"])
        cls.a, cls.b = [Edit(**e) for e in spec["edits"]]

    def test_all_incidents(self):
        one, two = (
            Edit(i, int(self.base[i]) + (-1 if self.base[i] else 1)) for i in range(2)
        )
        x = np.stack(
            [
                self.board.apply(self.base, *edits)
                for edits in (
                    (),
                    (self.a,),
                    (one,),
                    (one, two),
                    (one, self.b),
                    (self.a, self.b),
                )
            ]
        )
        rows = [envelope(self.pair, v) for v in x]
        for side, values in rows[0].items():
            for k in range(len(values)):
                actual = assemble(self.pair, side, k).check(self.pair.b, self.base, x)
                np.testing.assert_allclose(
                    actual, [r[side][k] for r in rows], rtol=1e-7, atol=1e-9
                )

    def test_eliminate(self):
        x = np.stack(
            [
                self.board.apply(self.base, *edits)
                for edits in ((self.a,), (self.b,), (self.a, self.b))
            ]
        )
        for n in (2, 3):
            winner, log = eliminate(self.pair, self.base, x[:n])
            self.assertEqual(winner, None if n == 2 else 2)
            self.assertEqual(len(log), 1)
            self.assertEqual(log[0]["rejected"], [0, 1])
