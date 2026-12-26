"""Independent mechanics and budget accounting for the shed shortlist."""

import unittest

import numpy as np
from catalogue import DESIGNS, reference
from relaxation import warnings
from search import LIMITS, START, measure, quantities, ranked
from statics import direct, winner


class TestSearch(unittest.TestCase):
    def test_exact(self):
        for lift, mask in [(0, 2), (0.75, 1), (1.5, 5)]:
            b = reference(lift)
            r = direct(b)
            self.assertEqual(DESIGNS[winner(r)][0], mask)
            np.testing.assert_allclose(r[:, 0], quantities(b))
            np.testing.assert_allclose(r[:216], direct(b, conventional=True))
            order = ranked(quantities(b), r[:, 1:] / LIMITS)
            self.assertNotIn(START, order)
            self.assertEqual(len(set(order)), 8)
            self.assertEqual(measure(r, order), [[1, 1, 1]] * 3)

    def test_second_order_warnings_are_bound_only(self):
        for phase in ("LIN-SECOND-ORDER-NEAR", "LIN-SECOND-ORDER"):
            issue = {"phase": phase, "code": "known_issue", "severity": "warning"}
            response = {"structuredDiagnostics": [issue]}
            self.assertEqual(warnings(response, bound_only=True), {phase: 1})
            with self.assertRaises(ValueError):
                warnings(response, bound_only=False)
            for change in (
                {"phase": "unknown"},
                {"severity": "error"},
                {"code": "other"},
            ):
                with self.assertRaises(ValueError):
                    warnings(
                        {"structuredDiagnostics": [{**issue, **change}]},
                        bound_only=True,
                    )

    def test_failed_predictions_do_not_count(self):
        table = np.full((len(DESIGNS), 5), 999.0)
        order = np.arange(8)
        self.assertIsNone(measure(table, order))
        table[2] = [110, 100, 10, 100, 10]
        table[7] = [100, 100, 10, 100, 10]
        self.assertEqual(measure(table, order), [[0, 0, 0], [1, 0, 0], [1, 1, 1]])
        table[START] = [100.5, 100, 10, 100, 10]
        self.assertEqual(measure(table, order), [[1, 1, 0], [1, 1, 0], [1, 1, 1]])
        with self.assertRaises(ValueError):
            ranked(table[:, 0], table[:, 1:] * np.nan)


if __name__ == "__main__":
    unittest.main()
