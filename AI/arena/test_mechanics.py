"""Small regression fixtures, including an intentionally rejected truss."""

import os
import unittest
from dataclasses import replace

from .edits import birth, death, move
from .generate import conventional, generate, reduce_steel, relaxation
from .mechanics import Brief, Design, Mechanism, evaluate, ground
from .verify import check_derivatives, request, rust, verify


class MechanicsTest(unittest.TestCase):
    def setUp(self):
        self.b = Brief()
        self.d = conventional(self.b, 4)

    def test_bad_geometry(self):
        d = self.d
        for broken in (
            Design(d.points, d.bars + d.bars[:1]),
            Design(d.points, d.bars + ((0, 1, 1),)),
            Design(d.points, d.bars + ((0, 2, 8),)),
        ):
            with self.assertRaises(ValueError):
                evaluate(self.b, broken)
        with self.assertRaises(ValueError):
            evaluate(replace(self.b, seat_zone=0), move(self.b, d, 0, [0.5, 0]))
        with self.assertRaises(ValueError):
            move(self.b, d, 5, [1, 1])
        with self.assertRaises(ValueError):
            death(self.b, d, 5)
        with self.assertRaises(ValueError):
            Brief(depth=float("nan"))

    def test_joint_birth_and_death(self):
        new = birth(self.b, self.d, (7.5, 1.3))
        self.assertEqual(len(new.points), 15)
        evaluate(self.b, new)
        self.assertEqual(death(self.b, new, 14), self.d)

    def test_damage(self):
        s = evaluate(self.b, self.d)
        self.assertLess(s.peak[4], 1)
        self.assertAlmostEqual(s.worst, 1.2023174)
        self.assertFalse(s.clear)
        self.assertEqual(s.summary()["removed"], 11)
        self.assertEqual(len(s.peak), 67)
        weak = Design(self.d.points, tuple(e for e in self.d.bars if e[:2] != (0, 2)))
        with self.assertRaises(Mechanism):
            evaluate(self.b, weak)

    def test_generation(self):
        d, s, _ = generate(self.b, 42, 1)[0]
        self.assertTrue(s.clear)
        _, slim = reduce_steel(self.b, d)
        self.assertTrue(slim.clear)
        self.assertLessEqual(slim.mass, s.mass)
        _, minimum = relaxation(self.b, d.points, ground(self.b, d.points))
        self.assertTrue(0 < minimum < slim.mass)

    @unittest.skipUnless(
        os.environ.get("ARENA_SOLVER"), "set ARENA_SOLVER for Rust integration"
    )
    def test_rust(self):
        for d in (self.d, generate(self.b, 42, 1, use_lp=True)[0][0]):
            result = verify(self.b, d)
            self.assertEqual(result["rust_cases"], 5 + 2 * len(d.bars))
            self.assertLess(result["max_ratio_error"], 1e-6)
            self.assertFalse(result["eligible_for_design"])
            check_derivatives(self.b, d)
        spec = request(self.b, self.d)
        spec["cases"][0]["seats"] = [1, 1]
        with self.assertRaises(RuntimeError):
            rust(spec)


if __name__ == "__main__":
    unittest.main()
