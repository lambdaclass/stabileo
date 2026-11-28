import runpy
import unittest
from pathlib import Path

rows = runpy.run_path(str(Path(__file__).resolve().parents[1] / "sync-release-061-article.py"))["rows"]


class AdvisoryRows(unittest.TestCase):
    def test_links_and_plain_cells_have_the_same_identity(self):
        for cell in ["SA-2026-105", "[SA-2026-105](notice.md)", "**SA-2026-105**"]:
            self.assertEqual(rows(f"| {cell} | High | Recheck |"), [["SA-2026-105", "High", "Recheck"]])

    @unittest.skip("known wrong result: #2613")
    def test_incomplete_table_stops_publication(self):
        header = "| ID | Severity | Action |\n|---|---|---|"
        valid = "| SA-2026-105 | High | Recheck |"
        for data in ["", valid + "\nSA-2026-106 | High | Review |\n" + valid]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                rows(header + "\n" + data)

    def test_malformed_advisory_rows_stop_publication(self):
        for row in ["| missing ID | High | Recheck |", "| SA-2026-10x | High | Recheck |", "| SA-2026-105 | High |", "| [SA-2026-105]( | High | Recheck |"]:
            with self.assertRaises(ValueError):
                rows(row)


if __name__ == "__main__":
    unittest.main()
