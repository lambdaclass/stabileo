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


def features(root, research):
    write(root, 'web/config/features.json', json.dumps({'production': {'research': research}}))


def repository(root):
    write(root, 'engine/tests/validation/benchmarks/a.rs',
          '#[test]\nfn one() {}\n#[test]\n#[ignore = "slow"]\nfn skipped() {}\n#[test]\n#[should_panic]\nfn two() {}\n')
    write(root, 'engine/tests/validation/textbooks/b.rs',
          '#[test]\nfn three() {}\nfn helper() {}\n'
          '#[test]\n/// A doc comment.\n\n// A note.\nfn four() {}\n'
          '#[test] fn five() {}\n'
          '#[test] // why\nfn six() {}\n'
          '#[test]\n#[cfg_attr(miri, ignore)]\nfn not_under_miri() {}\n')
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
          "  entry({ id: 'two', stats: { nodes: 9, members: 1200, shells: 4 } }),\n"
          "  entry({\n    id: 'three',\n    stats: {\n      nodes: 4,\n      members: 40,\n    },\n  }),\n")
    write(root, 'web/src/lib/i18n/offered.ts',
          "export const OFFERED_LOCALES: readonly Locale[] = (['es', 'en', 'de', 'tr', ...(research ? ['hu' as const] : []), 'fr'] as const).filter(isComplete);\n")
    features(root, research=True)
    write(root, 'web/src/lib/i18n/locales/complete/de.ts', 'export const COMPLETE = true;\n')
    write(root, 'web/src/lib/i18n/locales/complete/tr.ts', 'export const COMPLETE = false;\n')
    write(root, 'web/src/lib/i18n/locales/complete/hu.ts', 'export const COMPLETE = true;\n')
    write(root, 'web/src/lib/i18n/locales/complete/fr.ts', 'export const COMPLETE = true;\n')
    for name in facts.READMES:
        write(root, name, f'intro\n{facts.START}\nold\n{facts.END}\noutro\n')


class ReadmeFacts(unittest.TestCase):
    def test_measures_the_repository(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            self.assertEqual(facts.facts(root), {
                'tests': 6, 'runnable': 2, 'figures': 1, 'catalogued': 3,
                'examples': 3, 'largest': 1200, 'languages': ['es', 'en', 'de', 'hu', 'fr'],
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
            self.assertIn('a stadium of 1,200 members', english)
            self.assertIn('**5** languages: Spanish, English, German, Hungarian and French', english)
            self.assertIn('estadio de 1.200 barras', spanish)
            self.assertIn('**5** idiomas: español, inglés, alemán, húngaro y francés', spanish)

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

    def test_a_locale_behind_a_feature_that_is_off_is_not_counted(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            features(root, research=False)
            self.assertEqual(facts.languages(root), ['es', 'en', 'de', 'fr'])

    def test_a_language_without_its_complete_flag_is_offered_only_if_it_is_es_en_or_pt(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            (root / 'web/src/lib/i18n/locales/complete/fr.ts').unlink()
            self.assertEqual(facts.languages(root), ['es', 'en', 'de', 'hu'])

    def test_a_gate_that_is_not_a_feature_stops_the_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            write(root, 'web/src/lib/i18n/offered.ts',
                  "export const OFFERED_LOCALES = (['es', ...(beta ? ['hu' as const] : [])] as const);\n")
            with self.assertRaises(SystemExit) as stop:
                facts.languages(root)
            self.assertIn('beta', str(stop.exception))

    def test_an_example_the_pattern_misses_stops_the_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            write(root, 'web/src/lib/data/pro-examples.ts',
                  "  entry({ id: 'one', stats: { members: 3 } }),\n  entry({ id: 'two', fromFile: 'x.json' }),\n")
            with self.assertRaises(SystemExit) as stop:
                facts.examples(root)
            self.assertIn('read 1', str(stop.exception))

    def test_a_language_without_a_name_stops_the_run(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            repository(root)
            write(root, 'web/src/lib/i18n/offered.ts', "export const OFFERED_LOCALES = (['es', 'xx'] as const);\n")
            write(root, 'web/src/lib/i18n/locales/complete/xx.ts', 'export const COMPLETE = true;\n')
            with self.assertRaises(SystemExit) as stop:
                facts.main(['--root', str(root)])
            self.assertIn('xx', str(stop.exception))


if __name__ == '__main__':
    unittest.main()
