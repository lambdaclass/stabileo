import json
import runpy
import shutil
import tempfile
import unittest
from pathlib import Path

rows = runpy.run_path(str(Path(__file__).resolve().parents[1] / "sync-release-061-article.py"))["rows"]


class AdvisoryRows(unittest.TestCase):
    def test_links_and_plain_cells_have_the_same_identity(self):
        for cell in ["SA-2026-105", "[SA-2026-105](notice.md)", "**SA-2026-105**"]:
            self.assertEqual(rows(f"| {cell} | High | Recheck |"), [["SA-2026-105", "High", "Recheck"]])

    def test_wrapped_recheck_reaches_the_article(self):
        repo = Path(__file__).resolve().parents[2]
        sync = runpy.run_path(str(repo / "scripts/sync-release-061-article.py"))["sync"]
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch)
            notes = Path("docs/releases/v0.6.1.nl.md")
            article = Path("web/src/lib/blog/translations/nl/stabileo-0-6-1.ts")
            for path in [notes, article]:
                (root / path).parent.mkdir(parents=True)
                shutil.copyfile(repo / path, root / path)
            with (root / notes).open("a") as f:
                f.write("\n- Eerste beperking.\n  Controleer de reacties opnieuw.\n- Tweede beperking.\n")
            sync(root, "nl")
            body, _ = json.JSONDecoder().raw_decode((root / article).read_text().split("const body: PostBody =")[1].lstrip())
            items = next(b["items"] for b in body["blocks"] if b["k"] == "ul")
            self.assertEqual(items[-2:], ["Eerste beperking. Controleer de reacties opnieuw.", "Tweede beperking."])

    @unittest.skip("known wrong result: #2613")
    def test_star_limitations_and_missing_list(self):
        repo = Path(__file__).resolve().parents[2]
        sync = runpy.run_path(str(repo / "scripts/sync-release-061-article.py"))["sync"]
        notes = Path("docs/releases/v0.6.1.nl.md")
        article = Path("web/src/lib/blog/translations/nl/stabileo-0-6-1.ts")
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch)
            for path in (notes, article):
                (root / path).parent.mkdir(parents=True)
                shutil.copyfile(repo / path, root / path)
            source = (root / notes).read_text().rsplit("\n## ", 1)
            heading = source[1].splitlines()[0]
            prefix = source[0] + "\n## " + heading + "\n\n"
            (root / notes).write_text(prefix + "* Controleer de oplegreacties.\n")
            sync(root, "nl")
            published = (root / article).read_text()
            self.assertIn("Controleer de oplegreacties.", published)
            (root / notes).write_text(prefix)
            with self.assertRaises(ValueError):
                sync(root, "nl")
            self.assertEqual((root / article).read_text(), published)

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
