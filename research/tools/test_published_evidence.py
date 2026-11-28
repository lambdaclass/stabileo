import importlib.util
import json
import subprocess
import os
import tempfile
import datetime
from pathlib import Path
import unittest

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('catalog', root / 'tools/catalog.py')
catalog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(catalog)

row = {'name': 'response', 'source': 'paper', 'metric': 'absolute difference', 'observed': 0, 'passed': True, 'tolerance': 0}


class PublishedEvidence(unittest.TestCase):
    def test_scalar_fields_cannot_replace_a_curve(self):
        for metric in ('absolute distance outside the error bar, largest', 'absolute difference in Y, largest'):
            self.assertFalse(catalog.valid_checks([{**row, 'metric': metric, 'computed': 1, 'reference': 1}], published=True))

    def test_scalar_cannot_replace_figure_seven(self):
        self.assertFalse(catalog.valid_checks([{**row, 'id': 'fig7', 'computed': 1, 'reference': 1}], published=True))

    def test_unrecognized_metrics_cannot_certify_scalars_or_oriented_samples(self):
        for metric in ('relative typo', 'absolute typo'):
            self.assertFalse(catalog.valid_checks([{**row, 'reference': 1, 'computed': 1, 'metric': metric}], published=True))
        curve = {**row, 'id': 'fig7', 'orientation_unit': 'rad', 'points': 2, 'samples': [[0, 1, 1], [1, 2, 2]]}
        self.assertFalse(catalog.valid_checks([{**curve, 'metric': 'relative typo'}], published=True))
        source = json.loads((root / 'metamaterials/grossman-2026/reference-results/paper_figures_vector.json').read_text())
        samples = [[angle, y, y] for angle, y in source['fig7']['calculation_line']]
        self.assertTrue(catalog.valid_checks([{**curve, 'points': len(samples), 'samples': samples,
                                               'metric': 'absolute difference in Y, largest'}], published=True))

    def test_figure_seven_checks_the_digitized_orientation_grid(self):
        folder = root / 'metamaterials/grossman-2026/reference-results'
        publication = json.loads((folder / 'published_comparison.json').read_text())
        curve = next(c for c in publication['checks'] if c['id'] == 'fig7')
        self.assertTrue(catalog.valid_checks([curve], published=True))
        for theta in (curve['samples'][0][0], -1):
            samples = [s[:] for s in curve['samples']]
            samples[1][0] = theta
            self.assertFalse(catalog.valid_checks([{**curve, 'samples': samples}], published=True))

    def test_shape_claims_distinguish_closest_state_from_fixed_angles(self):
        folder = root / 'stability/feher-sipos-varkonyi-2026'
        paper = next(p for p in json.loads((root / 'papers.json').read_text())['papers'] if p['id'] == folder.name)
        match = json.loads((folder / 'VALIDATION.json').read_text())['figure_9c_matches']['4']
        rows = json.loads((folder / 'reference-results/published_comparison.json').read_text())['checks']
        fixed = next(r for r in rows if 'shape 4:' in r['name'])
        self.assertFalse(fixed['passed'])
        for term in ('closest', 'median', f"Δ = {match['delta']}", f"{fixed['observed']:.5f}", str(fixed['tolerance'])):
            self.assertIn(term, paper['relevance'])

    def test_shape_angle_tolerance_is_documented_in_radians(self):
        folder = root / 'stability/feher-sipos-varkonyi-2026'
        rows = json.loads((folder / 'reference-results/published_comparison.json').read_text())['checks']
        angle = next(r for r in rows if r['id'] == 'qlim-half-optimum-delta')
        self.assertIn(f"{angle['tolerance']} {angle['unit']}", (folder / 'README.md').read_text())

    def test_shape_manifest_restores_every_required_generated_file(self):
        import hashlib
        import shutil
        study = root / 'stability/feher-sipos-varkonyi-2026'
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            folder = Path(tmp) / 'reference'
            shutil.copytree(study / 'reference-results', folder)
            manifest = folder / 'MANIFEST.json'
            receipt = Path(tmp) / 'build'
            receipt.write_text('rustc test, fixture-target')
            for name in ('published_comparison.json', 'replay.json'):
                stored = json.loads(manifest.read_text())
                del stored['files_sha256'][name]
                manifest.write_text(json.dumps(stored))
                subprocess.run([__import__('sys').executable, study / 'record_manifest.py', manifest, receipt, receipt], check=True)
                self.assertEqual(json.loads(manifest.read_text())['files_sha256'].get(name),
                                 hashlib.sha256((folder / name).read_bytes()).hexdigest())

    def test_shape_manifest_refuses_different_builds(self):
        import shutil
        study = root / 'stability/feher-sipos-varkonyi-2026'
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            folder = Path(tmp) / 'reference'
            shutil.copytree(study / 'reference-results', folder)
            manifest = folder / 'MANIFEST.json'
            before = manifest.read_bytes()
            replay, validation = (Path(tmp) / name for name in ('replay', 'validate'))
            replay.write_text('rustc configured, target-one')
            validation.write_text('rustc configured, target-two')
            attempt = subprocess.run([__import__('sys').executable, study / 'record_manifest.py', manifest, replay, validation], capture_output=True)
            self.assertNotEqual(attempt.returncode, 0)
            self.assertIn(b'inconsistent compiler or target', attempt.stderr)
            self.assertEqual(manifest.read_bytes(), before)

    def test_haukaas_reference_does_not_certify_naviers_paper(self):
        paper = next(p for p in json.loads((root / 'papers.json').read_text())['papers'] if p['implementation'] == 'benchmarks/navier-plate')
        self.assertEqual(paper['status'], 'numerically-validated')
        self.assertFalse(paper['reproduced_published_results'])

    def test_shape_manifest_preserves_digitization_on_regeneration(self):
        import shutil
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            folder = Path(tmp) / 'reference'
            study = root / 'stability/feher-sipos-varkonyi-2026'
            shutil.copytree(study / 'reference-results', folder)
            manifest = folder / 'MANIFEST.json'
            before = manifest.read_bytes()
            with (folder / 'fig9c_digitized.json').open('a') as f:
                f.write(' ')
            run = subprocess.run([__import__('sys').executable, study / 'record_manifest.py', manifest], capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn(b'fig9c_digitized.json', run.stderr)
            self.assertEqual(manifest.read_bytes(), before)

    def test_an_in_tolerance_scalar_still_reports_its_actual_error(self):
        measurement = {**row, 'reference': 1, 'computed': 1 + 5e-10, 'tolerance': 1e-9}
        self.assertFalse(catalog.valid_checks([measurement], published=True))
        measurement['observed'] = measurement['computed'] - measurement['reference']
        self.assertTrue(catalog.valid_checks([measurement], published=True))

    def test_regenerating_shape_evidence_records_the_toolchain_and_run_date(self):
        with tempfile.TemporaryDirectory(dir=root) as scratch:
            folder = Path(scratch)
            evidence = folder / 'reference-results'
            evidence.mkdir()
            import hashlib
            digitization = b'independent reference'
            (evidence / 'fig9c_digitized.json').write_bytes(digitization)
            (evidence / 'replay.json').write_text('new replay')
            (evidence / 'published_comparison.json').write_text('new comparisons')
            manifest = evidence / 'MANIFEST.json'
            manifest.write_text(json.dumps({'platform': 'earlier toolchain', 'files_sha256': {'replay.json': 'old hash', 'fig9c_digitized.json': hashlib.sha256(digitization).hexdigest()}}))
            runner = folder / 'run'
            runner.write_text('#!/bin/sh\nif [ "$1" != cargo ]; then exec "$@"; fi\n'
                              'if [ -n "$FEHER_BUILD_RECORD" ]; then printf "%s\\n" "rustc configured, cross-target" > "$FEHER_BUILD_RECORD"; fi\n')
            runner.chmod(0o755)
            compiler = folder / 'rustc'
            compiler.write_text('#!/bin/sh\nprintf "%s\\n" "rustc fixture" "host: fixture-host"\n')
            compiler.chmod(0o755)
            env = {**os.environ, 'PATH': str(folder) + ':' + os.environ['PATH']}
            today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
            subprocess.run(['make', '-s', 'evidence.research.feher', f'FEHER_DIR={folder}', f'NIX_RUN={runner}'],
                           cwd=root.parent, env=env, check=True, capture_output=True)
            data = json.loads(manifest.read_text())
            self.assertIn('rustc configured', data['platform'])
            self.assertIn('cross-target', data['platform'])
            self.assertIn(today, data['platform'])

    def test_shape_control_catalog_count_matches_the_paper_comparisons(self):
        papers = json.loads((root / 'papers.json').read_text())['papers']
        entry = next(p for p in papers if p['id'] == 'feher-sipos-varkonyi-2026')
        rows = json.loads((root / entry['implementation'] / 'reference-results/published_comparison.json').read_text())['checks']
        self.assertIn(f"{len(rows)} comparisons", entry['relevance'])
        self.assertIn(f"{sum(r['passed'] for r in rows)} pass", entry['relevance'])

    def test_roundoff_cannot_certify_an_out_of_tolerance_scalar(self):
        for delta, expected in [(0, True), (5e-10, False)]:
            self.assertEqual(catalog.valid_checks([{**row, 'reference': 1, 'computed': 1 + delta}], published=True), expected)

    def test_a_point_count_alone_cannot_certify_a_curve(self):
        for data in [{}, {'samples': [[0, 0]]}, {'samples': [[0, 0], [1, 2]]}]:
            with self.subTest(data=data):
                self.assertFalse(catalog.valid_checks([{**row, 'points': 2, **data}], published=True))
        self.assertTrue(catalog.valid_checks([{**row, 'points': 2, 'samples': [[0, 0], [1, 1]]}], published=True))

    def test_fig5_records_the_ten_eta_values_used_for_error_bars(self):
        evidence = json.loads((root / 'metamaterials/grossman-2026/reference-results/published_comparison.json').read_text())
        curve = next(r for r in evidence['checks'] if r['id'] == 'fig5-periodic')
        self.assertEqual([p[0] for p in curve.get('samples', [])], [i / 20 for i in range(10)])
        self.assertEqual(curve['points'], len(curve['samples']))

    def test_secondary_comparisons_do_not_certify_heymans_own_paper(self):
        papers = json.loads((root / 'papers.json').read_text())['papers']
        paper = next(p for p in papers if p['id'] == 'heyman-1966')
        self.assertEqual(paper['status'], 'numerically-validated')
        self.assertFalse(paper['reproduced_published_results'])


if __name__ == '__main__':
    unittest.main()
