"""Check ranking rules, graph padding and the two training objectives."""

import unittest
from unittest.mock import patch

import learning_benchmark as bench
import torch
import torch.nn.functional as F
from catalogue import reference
from learning_data import group, planar


class BenchmarkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        brief = reference(0)
        cls.inputs, cls.labels = group(
            "fixture", brief, "planar", "DDDDD-0", planar(brief)
        )
        cls.data = bench.batch([cls.inputs])

    def test_ranking(self):
        keys = [("roof", str(i)) for i in range(4)]
        self.assertEqual(
            bench.ranking(keys, [2, 3, 1, 4], [1, 0.6, 1.2, 1.1]),
            {"roof": ["0", "1", "3", "2"]},
        )
        with self.assertRaises(ValueError):
            bench.ranking(keys, [1] * 4, [float("nan")] * 4)

    def test_padding(self):
        _, x, adj, _, _ = self.data
        net = bench.Ranker(x.size(-1)).eval()
        pred, _ = net(x, adj)
        padded, _ = net(F.pad(x, (0, 0, 0, 7)), F.pad(adj, (0, 7, 0, 7)))
        torch.testing.assert_close(pred, padded)
        self.assertTrue((adj.diagonal(dim1=1, dim2=2) == 0).all())
        with self.assertRaises(ValueError):
            bench.batch([{**self.inputs, "source": "spatial"}])

    def test_train_only_and_matched_seed(self):
        keys, x, adj, _, _ = self.data
        with patch.object(bench, "records", return_value=[self.labels]) as read:
            signed, peak = bench.targets(None, keys, x.size(1))
            read.assert_called_once_with(None, "train", "targets")
        for i, (_, key) in enumerate(keys):
            self.assertEqual(
                bool(peak[i].max() <= 0), self.labels["candidates"][key]["passed"]
            )
        with patch.object(bench, "EPOCHS", 1):

            def fit(method):
                return bench.train(x, adj, signed, peak, method, 11)(x, adj)[0]

            direct = fit("direct")
            torch.testing.assert_close(direct, fit("direct"))
            latent = fit("jepa")
            self.assertTrue(torch.isfinite(latent).all())
            self.assertFalse(torch.equal(direct, latent))


if __name__ == "__main__":
    unittest.main()
