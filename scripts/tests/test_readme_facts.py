import contextlib
import importlib.util
import io
import json
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('readme_facts', ROOT / 'scripts/readme-facts.py')
facts = importlib.util.module_from_spec(spec)
spec.loader.exec_module(facts)


def write(root, relative, text):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')


def repository(root):
    write(root, 'engine/tests/validation/benchmarks/a.rs',
          '#[test]\nfn one() {}\n#[test]\n#[ignore = "slow"]\nfn skipped() {}\n#[test]\n#[should_panic]\nfn two() {}\n')
    write(root, 'engine/tests/validation/textbooks/b.rs', '#[test]\nfn three() {}\nfn helper() {}\n')
    write(root, 'engine/tests/validation/domains/c.rs', '#[test]\nfn not_counted() {}\n')
    write(root, 'web/src/components/research/experiments.ts',
          "  paperId: string;\n  { paperId: 'a-2020', path: '/x' },\n  { paperId: 'b-2021', path: '/y' },\n")
    write(root, 'research/papers.json', json.dumps({'papers': [
        {'id': 'a-2020', 'status': 'numerically-validated'},
        {'id': 'b-2021', 'status': 'published-figures-compared'},
        {'id': 'c-2022', 'status': 'proposed'},
    ]}))
    write(root, 'web/src/lib/data/pro-examples.ts',
          "  entry({ id: 'one', stats: { nodes: 2, members: 30 } }),\n"
          "  entry({ id: 'two', stats: { nodes: 9, members: 1200, shells: 4 } }),\n")
    write(root, 'web/src/lib/i18n/offered.ts',
          "export const OFFERED_LOCALES: readonly Locale[] = (['es', 'en', 'de', 'tr', ...(research ? ['hu' as const] : [])] as const);\n")
    write(root, 'web/src/lib/i18n/locales/complete/de.ts', 'export const COMPLETE = true;\n')
    write(root, 'web/src/lib/i18n/locales/complete/tr.ts', 'export const COMPLETE = false;\n')
    write(root, 'web/src/lib/i18n/locales/complete/hu.ts', 'export const COMPLETE = true;\n')
    for name in facts.READMES:
        write(root, name, f'intro\n{facts.START}\nold\n{facts.END}\noutro\n')


class ReadmeFacts(unittest.TestCase):
    def test_measures_the_repository(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            self.assertEqual(facts.facts(root), {
                'tests': 3, 'runnable': 2, 'figures': 1, 'catalogued': 3,
                'examples': 2, 'largest': 1200, 'languages': ['es', 'en', 'de', 'hu'],
            })

    def test_check_fails_until_write_and_then_passes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            with contextlib.redirect_stderr(io.StringIO()) as err:
                self.assertEqual(facts.main(['--root', str(root)]), 1)
            self.assertIn('make readme.facts', err.getvalue())
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(facts.main(['--root', str(root), '--write']), 0)
            self.assertEqual(facts.main(['--root', str(root)]), 0)
            english = (root / 'README.md').read_text(encoding='utf-8')
            spanish = (root / 'README.es.md').read_text(encoding='utf-8')
            self.assertTrue(english.startswith('intro\n') and english.endswith('\noutro\n'))
            self.assertIn('a tower of 1,200 members', english)
            self.assertIn('**4** languages: Spanish, English, German and Hungarian', english)
            self.assertIn('torre de 1.200 barras', spanish)
            self.assertIn('**4** idiomas: español, inglés, alemán y húngaro', spanish)

    def test_an_experiment_missing_from_the_catalogue_stops_the_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            write(root, 'web/src/components/research/experiments.ts', "  { paperId: 'nowhere-1999' },\n")
            with self.assertRaises(SystemExit) as stop:
                facts.facts(root)
            self.assertIn('nowhere-1999', str(stop.exception))

    def test_a_readme_without_the_block_stops_the_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            write(root, 'README.es.md', 'sin bloque\n')
            with self.assertRaises(SystemExit) as stop:
                facts.main(['--root', str(root)])
            self.assertIn('README.es.md', str(stop.exception))

    def test_the_repository_readmes_are_current(self):
        self.assertEqual(facts.main([]), 0)


if __name__ == '__main__':
    unittest.main()
