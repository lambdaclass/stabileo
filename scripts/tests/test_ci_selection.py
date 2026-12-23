"""Selection contract and workflow wiring; no engine, node or browser work."""
import importlib.util
import json
import re
import os
import runpy
from unittest.mock import patch
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('selection', ROOT / '.github/scripts/select-ci.py')
selection = importlib.util.module_from_spec(spec)
spec.loader.exec_module(selection)


class Selection(unittest.TestCase):
    def test_exact_frozen_results_run_for_engine_gallery_and_baseline_changes(self):
        paths = ['engine/src/solver/ssi.rs', 'engine/src/solver/arc_length.rs',
                 'web/src/components/examples/slab.ts', 'web/results-frozen/gallery-slab-walls.json',
                 'web/src/lib/results-snapshot/frozen-inputs.json',
                 'web/src/lib/results-snapshot/frozen-exclusions.json',
                 'web/scripts/results-snapshot/frozen.mjs',
                 'web/src/lib/provenance/result-changes/ssi-support-reactions.json']
        for event in ['pull_request', 'merge_group']:
            for path in paths:
                with self.subTest(event=event, path=path):
                    self.assertEqual(selection.select(event, [path])['results'], 'true')

    def test_categories(self):
        for paths, scope, enabled in [
            (['docs/a.md', 'README.md', 'changelog.d/a.md'], 'docs', set()),
            (['research/a.rs', 'web/src/components/research/a.svelte', 'web/e2e/research-new.spec.ts', 'changelog.d/a.md'], 'research', {'docker', 'web', 'web_build', 'research'}),
            (['web/src/components/tools/a.svelte'], 'tools', {'docker', 'web', 'web_build', 'research', 'research_route_only'}),
            (['engine/src/lib.rs', 'README.md'], 'engine', {'docker', 'web', 'web_build', 'engine', 'ai_backend', 'research', 'determinism', 'results'}),
        ]:
            with self.subTest(scope=scope):
                result = selection.select('pull_request', paths)
                self.assertEqual(result['scope'], scope)
                self.assertEqual(result['retest'], 'true')
                self.assertEqual({k for k, v in result.items() if v == 'true'} - {'retest'}, enabled)
                expected_shards = list(range(1, selection.RESEARCH_E2E_SHARDS + 1)) if scope == 'research' else [1]
                self.assertEqual(json.loads(result['e2e_shards']), expected_shards)
                self.assertEqual(result['e2e_total'], str(len(expected_shards)))
                self.assertEqual(json.loads(result['e2e_specs']), selection.SPECS.get(scope, []))

    def test_a_pull_request_builds_docker_from_source_only_when_its_recipe_or_pins_change(self):
        for paths in [['Dockerfile'], ['.dockerignore'], ['Cargo.lock'], ['engine/Cargo.toml'], ['rust-toolchain.toml'],
                      ['web/package-lock.json'], ['.nvmrc'], ['engine/.cargo/config.toml'],
                      ['research/fracture/shauer-2025/wasm/build.sh'], ['research/tools/publish_assets.py'],
                      ['web/scripts/check-research-springs.mjs'], ['web/src/App.svelte', 'Cargo.lock']]:
            with self.subTest(paths=paths):
                self.assertEqual(selection.select('pull_request', paths)['docker_source'], 'true')
        for paths in [['web/src/App.svelte'], ['engine/src/lib.rs'], ['research/fracture/shauer-2025/src/lib.rs'],
                      ['.github/workflows/ci.yml'], ['ai-backend/src/main.rs']]:
            with self.subTest(paths=paths):
                result = selection.select('pull_request', paths)
                self.assertEqual((result['docker'], result['docker_source']), ('true', 'false'))
        self.assertEqual(selection.select('pull_request', ['docs/a.md'])['docker_source'], 'false')
        self.assertEqual(selection.select('pull_request', ['web/src/App.svelte'], force_full=True)['docker_source'], 'true')
        for paths in [None, [], [None]]:
            with self.subTest(paths=paths):
                self.assertEqual(selection.select('pull_request', paths)['docker_source'], 'true')
        for event in ['push', 'schedule', 'workflow_dispatch']:
            self.assertEqual(selection.select(event, ['web/src/App.svelte'])['docker_source'], 'true')
        self.assertEqual(selection.select('merge_group', [])['docker_source'], 'false')
        smoke = (ROOT / '.github/workflows/ci.yml').read_text().split('\n  docker-smoke:\n', 1)[1].split('\n  lint-repo:', 1)[0]
        source = smoke.split('docker build --tag stabileo-source-smoke .', 1)[0].rsplit('      - ', 1)[1]
        self.assertIn("if: needs.changes.outputs.docker_source == 'true'", source)
        self.assertNotIn('if:', smoke.split('docker build --build-arg FRONTEND_STAGE=web-prebuilt', 1)[0].rsplit('      - ', 1)[1])

    def test_every_web_scope_runs_typechecking(self):
        for path in ['docs/a.md', 'research/a.rs', 'web/src/components/tools/a.svelte',
                     'engine/src/lib.rs', 'web/src/App.svelte', 'research/fracture/shauer-2025/NOTES.md']:
            result = selection.select('pull_request', [path])
            self.assertEqual(result['web_build'], result['web'])
            self.assertEqual(result['docker'], result['web'])
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        typecheck = workflow.split('  web-typecheck:', 1)[1].split('  web-build:', 1)[0]
        self.assertIn("if: needs.changes.outputs.web_build == 'true'", typecheck)
        self.assertIn('make typecheck.web', typecheck)

    def test_a_failed_fast_check_stops_the_rest_of_a_pull_request_run(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        jobs = dict(re.findall(r'(?ms)^  ([a-z0-9-]+):\n(.*?)(?=^  [a-z0-9-]+:\n|\Z)', workflow.split('\njobs:\n', 1)[1]))
        fast = {'lint-repo', 'test-ci-scripts', 'lint-engine', 'lint-backend', 'web-typecheck', 'web-unit'}
        stopping = {name for name, body in jobs.items() if 'stop-failed-run.yml' in body}
        self.assertEqual(stopping, fast)
        for name in fast:
            body = jobs[name]
            self.assertIn("      - name: Stop the rest of this run\n        if: failure() && github.event_name == 'pull_request'\n"
                          "        continue-on-error: true\n", body, name)
            self.assertIn('    permissions:\n      contents: read\n      actions: write\n', body, name)
            steps = [line for line in body.splitlines() if line.strip() and not line.lstrip().startswith('#')]
            self.assertEqual(steps[-1].strip(), 'run: gh workflow run stop-failed-run.yml --ref main -f run_id="$RUN_ID"', name)
            self.assertNotIn('gh run cancel', body, 'a job cancelling its own run ends as cancelled, hiding its failure')
        stop = (ROOT / '.github/workflows/stop-failed-run.yml').read_text()
        self.assertIn('"pull_request .github/workflows/ci.yml "*) ;;', stop)
        self.assertIn('select(.conclusion == "failure")', stop)
        self.assertLess(stop.index('select(.conclusion == "failure")'), stop.index('gh run cancel "$RUN_ID"'))
        self.assertIn("BAIL=${{ github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository && '1' || '' }}", jobs['web-unit'])
        self.assertIn('needs: [changes, wasm]\n', jobs['web-typecheck'])
        self.assertNotIn('free-disk', jobs['web-typecheck'])

    def test_the_stop_workflow_cancels_only_a_running_pull_request_run_with_a_failed_job(self):
        stop = (ROOT / '.github/workflows/stop-failed-run.yml').read_text()
        script = '\n'.join(line[10:] for line in stop.split('        run: |\n', 1)[1].splitlines())
        script = script.replace('sleep 5', 'true')
        cases = [('pull_request .github/workflows/ci.yml in_progress', 'Web Typecheck', True),
                 ('pull_request .github/workflows/ci.yml in_progress', '', False),
                 ('pull_request .github/workflows/ci.yml completed', 'Web Typecheck', False),
                 ('merge_group .github/workflows/ci.yml in_progress', 'Web Typecheck', False),
                 ('pull_request .github/workflows/research.yml in_progress', 'Web Typecheck', False)]
        for run, failed, cancels in cases:
            with self.subTest(run=run, failed=failed), tempfile.TemporaryDirectory() as directory:
                log = Path(directory) / 'calls'
                gh = Path(directory) / 'gh'
                gh.write_text(f"""#!/bin/sh
echo "$@" >> {log}
case "$*" in
  "api repos/o/r/actions/runs/7 --jq"*) echo "{run}" ;;
  "api --paginate"*) [ -n "{failed}" ] && echo "{failed}" ;;
esac
exit 0
""")
                gh.chmod(0o755)
                result = subprocess.run(['bash', '-c', script], capture_output=True, text=True, timeout=60,
                                        env={**os.environ, 'PATH': f"{directory}:{os.environ['PATH']}", 'GH_REPO': 'o/r', 'RUN_ID': '7'})
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual('run cancel 7' in log.read_text(), cancels, log.read_text())
        result = subprocess.run(['bash', '-c', script], capture_output=True, text=True, env={**os.environ, 'RUN_ID': '7; rm'})
        self.assertNotEqual(result.returncode, 0)

    def test_ci_runs_research_on_every_push_the_standalone_workflow_used_to(self):
        workflow = (ROOT / '.github/workflows/research.yml').read_text()
        paths = re.findall(r"^      - '([^']+)'$", workflow.split('\n  push:\n', 1)[1].split('\n  schedule:', 1)[0], re.M)
        self.assertIn('engine/**', paths)
        for pattern in paths:
            path = pattern.replace('**', 'a/b.rs').replace('*', 'x')
            self.assertEqual(selection.select('push', [path])['research'], 'true', path)

    def test_product_only_pr_and_merge_queue_do_not_select_research_isolation(self):
        workflow = (ROOT / '.github/workflows/research.yml').read_text()
        scope = workflow.split('        id: scope\n', 1)[1].split('\n      - ', 1)[0]
        script = scope.split('        run: |\n', 1)[1]
        script = '\n'.join(line[10:] for line in script.splitlines())
        patterns = dict(re.findall(r"          (RESEARCH_PATHS|NOT_SHIPPED): (?:&[\w-]+ )?'([^']+)'", scope))
        self.assertEqual(set(patterns), {'RESEARCH_PATHS', 'NOT_SHIPPED'})
        ci = (ROOT / '.github/workflows/ci.yml').read_text()
        self.assertNotIn('force_routes', ci + workflow)
        self.assertIn('github.event.pull_request.base.sha || github.event.merge_group.base_sha', scope)
        self.assertNotIn('github.event_name', scope)
        for event in ['pull_request', 'merge_group']:
            for path, expected in [('web/src/App.svelte', 'false'),
                                   ('web/src/components/research/ResearchPage.svelte', 'true')]:
                with self.subTest(event=event, path=path), tempfile.TemporaryDirectory() as tmp:
                    result = selection.select(event, [path])
                    self.assertEqual(result['research'], 'true')
                    output = Path(tmp) / 'output'
                    # Execute the actual workflow selector, substituting only the read-only diff.
                    script_with_diff = 'git() { printf "%s\\n" "$CHANGED_PATH"; }\n' + script
                    env = {**os.environ, **patterns, 'BASE': 'base', 'CANDIDATE': 'head', 'GITHUB_EVENT_NAME': event,
                           'GITHUB_OUTPUT': str(output), 'CHANGED_PATH': path, 'RUNNER_TEMP': tmp}
                    subprocess.run(['bash', '-eu', '-c', script_with_diff], env=env, check=True, stdout=subprocess.DEVNULL)
                    self.assertEqual(output.read_text().strip(), 'research=' + expected)
        self.assertIn('RESEARCH_ISOLATION: ${{ steps.scope.outputs.research }}', workflow)
        self.assertIn('.github/scripts/route-size-from-base.sh route-main .', workflow)
        self.assertNotIn('product-route-growth-budgets.json', workflow)
        self.assertNotIn('--product-budget', workflow)

    def test_unsure_is_full(self):
        for paths in [None, [], {}, [None], ['../docs/x'], ['package.json'], ['flake.lock'],
                      ['.github/workflows/ci.yml'], ['.github/scripts/select-ci.py'],
                      ['research/x', 'engine/x'], ['research/x', 'web/src/components/tools/x'],
                      ['web/package-lock.json'], ['web/package.json'], ['web/src/lib/wasm/stabileo_engine.js'],
                      ['web/public/research-wasm/x.wasm'], ['web/vite.research-viewer.config.ts'],
                      ['web/src/App.svelte', 'engine/src/lib.rs'], ['web/src/App.svelte', 'research/a.rs'],
                      ['backend/mix.exs', 'web/src/App.svelte'], ['backend/mix.exs', 'engine/src/lib.rs'],
                      ['backend/mix.exs', 'research/DESIGN.md'], ['backend/mix.exs', 'Makefile'],
                      ['backend/mix.exs', 'flake.lock'], ['specs/x.json']]:
            with self.subTest(paths=paths):
                self.assert_full(selection.select('pull_request', paths))

    SITE_SKIPS = ['engine', 'ai_backend', 'backend']
    SITE_RUNS = ['web', 'web_build', 'research', 'research_route_only', 'results', 'retest', 'ci_scripts']

    def assert_site(self, result, queue=False):
        self.assertEqual(result['scope'], 'site')
        for key in self.SITE_SKIPS:
            self.assertEqual(result[key], 'false', key)
        for key in self.SITE_RUNS:
            self.assertEqual(result[key], 'true', key)
        self.assertEqual(json.loads(result['e2e_shards']), list(range(1, selection.E2E_SHARDS + 1)))
        self.assertEqual(result['unit_area'], '')
        for key in ['docker', 'determinism', 'flaky']:
            self.assertEqual(result[key], 'false' if queue else 'true', key)

    def assert_docs(self, result, research='false'):
        self.assertEqual(result['research'], research)
        for key in ['engine', 'web', 'web_build', 'docker', 'ai_backend', 'backend', 'ci_scripts', 'results', 'determinism', 'flaky']:
            self.assertEqual(result[key], 'false', key)

    # PR #1250 (copy/pro-finished, merged 196621a64): locale strings, blog posts and two components.
    PR_1250 = ['README.md', 'changelog.d/pro-mode-no-longer-in-development.md', 'web/e2e/prerender.spec.ts',
               'web/src/App.svelte', 'web/src/components/landing/LandingProCalc.svelte',
               'web/src/components/pro/ProAdvancedTab.svelte', 'web/src/lib/blog/pages/cirsoc.ts',
               'web/src/lib/blog/posts/bars-or-finite-elements.ts',
               'web/src/lib/blog/translations/de/page-cirsoc.ts', 'web/src/lib/i18n/__tests__/pro-copy.test.ts',
               'web/src/lib/i18n/locales/en.ts', 'web/src/lib/i18n/locales/es.ts', 'web/src/lib/i18n/pro-copy.ts']
    # PR #1344's docs-only companion shape: roadmap and changelog fragments only (docs/roadmap-2026-11-03).
    DOCS_ONLY = ['docs/roadmap/PRODUCT_ROADMAP.md', 'changelog.d/ci-infra-auto-retry.md', 'CONTRIBUTING.md']

    def test_site_changes_skip_only_the_engine_side(self):
        for paths in [self.PR_1250, ['web/src/lib/i18n/locales/fr.ts'], ['web/src/lib/blog/posts/x.ts'],
                      ['web/e2e/fixtures.ts'], ['web/scripts/prerender.ts', 'docs/a.md'],
                      ['web/scripts/route-size-ceilings.json']]:
            with self.subTest(paths=paths[:2]):
                self.assert_site(selection.select('pull_request', paths))

    def test_docs_and_research_prose_skip_every_build(self):
        self.assertEqual(selection.select('pull_request', self.DOCS_ONLY)['scope'], 'docs')
        self.assert_docs(selection.select('pull_request', self.DOCS_ONLY))
        prose = ['research/fracture/shauer-2025/README.md', 'research/DESIGN.md', 'changelog.d/a.md']
        self.assertEqual(selection.select('pull_request', prose)['scope'], 'prose')
        self.assert_docs(selection.select('pull_request', prose), research='true')
        self.assertEqual(selection.select('pull_request', ['research/papers.yaml', 'research/DESIGN.md'])['scope'], 'research')

    def test_merge_queue_groups_are_scoped_by_their_combined_changes(self):
        docs = selection.select('merge_group', self.DOCS_ONLY)
        self.assertEqual(docs['scope'], 'docs')
        self.assert_docs(docs)
        self.assertEqual(docs['slow_e2e'], 'false')
        for paths in [self.PR_1250, self.PR_1250 + ['research/fracture/shauer-2025/src/lib.rs'],
                      ['web/src/components/tools/a.svelte', 'research/papers.yaml', 'docs/a.md'],
                      ['research/a.rs']]:
            with self.subTest(paths=paths[-1]):
                result = selection.select('merge_group', paths, ROOT)
                self.assert_site(result, queue=True)
        for paths in [self.PR_1250 + ['engine/src/lib.rs'], self.DOCS_ONLY + ['engine/src/solver/linear.rs'],
                      ['web/src/App.svelte', 'Cargo.lock'], ['web/package-lock.json'], ['backend/mix.lock', 'web/src/App.svelte'],
                      ['.github/workflows/ci.yml'], ['engine/src/lib.rs'], ['backend/mix.lock', 'scripts/x.py'],
                      ['backend/mix.lock', 'ai-backend/src/main.rs'], ['docs/a.md', '.github/scripts/select-ci.py']]:
            with self.subTest(paths=paths[-1]):
                result = selection.select('merge_group', paths, ROOT)
                self.assertEqual(result['scope'], 'full')
                for key in ['engine', 'ai_backend', 'backend', 'ci_scripts', 'web', 'research', 'results']:
                    self.assertEqual(result[key], 'true', key)
                self.assertEqual(result['research_route_only'], 'true')

    BACKEND_ONLY = ['backend/apps/stabileo_web/lib/router.ex', 'backend/mix.lock',
                    'backend/apps/stabileo_repo/priv/repo/migrations/20261108000000_x.exs', 'changelog.d/a.md',
                    'specs/services/accounts.md']

    def test_backend_only_changes_run_only_the_backend_jobs(self):
        for event in ['pull_request', 'merge_group']:
            with self.subTest(event=event):
                result = selection.select(event, self.BACKEND_ONLY, ROOT)
                self.assertEqual(result['scope'], 'backend')
                self.assertEqual({k for k, v in result.items() if v == 'true'} - {'research_route_only'}, {'backend', 'retest'})
                self.assertEqual(json.loads(result['slow_specs']), [])
                self.assertEqual(json.loads(result['e2e_shards']), [1])
        for event in ['push', 'schedule', 'workflow_dispatch']:
            with self.subTest(event=event):
                self.assert_full(selection.select(event, self.BACKEND_ONLY, ROOT))
        self.assertEqual(selection.select('merge_group', self.BACKEND_ONLY, ROOT, force_full=True)['scope'], 'full')

    def test_specs_prose_is_docs(self):
        for event in ['pull_request', 'merge_group']:
            with self.subTest(event=event):
                result = selection.select(event, ['specs/services/admin.md', 'specs/README.md'], ROOT)
                self.assertEqual(result['scope'], 'docs')
                self.assert_docs(result)
                self.assertEqual(result['slow_e2e'], 'false')

    def test_the_backend_jobs_and_ci_ok_read_the_backend_output(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        jobs = dict(re.findall(r'(?ms)^  ([a-z0-9-]+):\n(.*?)(?=^  [a-z0-9-]+:\n|\Z)', workflow.split('\njobs:\n', 1)[1]))
        for name in ['lint-backend', 'test-backend', 'privacy-boot', 'check-migrations']:
            self.assertIn("if: needs.changes.outputs.backend == 'true'", jobs[name])
        for name in ['test-engine-suite', 'test-engine-metamorphic', 'test-engine-quick', 'test-engine-gates', 'lint-engine']:
            self.assertIn("if: needs.changes.outputs.engine == 'true'", jobs[name])
        ci_ok = jobs['ci-ok'].split('    steps:', 1)[0]
        for name in ['lint-backend', 'test-backend', 'privacy-boot', 'check-migrations', 'lint-repo', 'revert-check',
                     'test-engine-suite', 'wasm', 'e2e', 'web-build']:
            self.assertIn(f'      - {name}\n', ci_ok)
        self.assertIn('case "$r" in success|skipped) ;; *) exit 1 ;; esac', jobs['ci-ok'])

    def test_merge_queue_reads_its_diff_and_fails_open(self):
        for diff, expected in [('docs/a.md\0changelog.d/b.md\0', 'docs'), ('web/src/App.svelte\0', 'site'),
                               ('web/src/App.svelte\0engine/src/lib.rs\0', 'full'), ('', 'full'), (None, 'full')]:
            with self.subTest(diff=diff), tempfile.TemporaryDirectory() as tmp:
                output = Path(tmp) / 'outputs'
                env = {'GITHUB_EVENT_NAME': 'merge_group', 'BASE_SHA': 'base', 'HEAD_SHA': 'head',
                       'GITHUB_OUTPUT': str(output)}
                replies = ['base', 'head base\n', diff] if diff is not None else subprocess.CalledProcessError(128, 'git')
                with patch.dict(os.environ, env, clear=True), patch('subprocess.check_output', side_effect=replies) as git:
                    runpy.run_path(str(ROOT / '.github/scripts/select-ci.py'), run_name='__main__')
                self.assertIn(f'scope={expected}\n', output.read_text())
                if diff is not None:
                    self.assertEqual(git.call_args_list[2].args[0][-2:], ['base', 'head'])

    def queue(self, entries):
        with tempfile.TemporaryDirectory() as tmp:
            git = lambda *args: subprocess.run(['git', '-C', tmp, '-c', 'user.name=t', '-c', 'user.email=t@t', *args],
                                               check=True, capture_output=True, text=True).stdout.strip()
            git('init', '-q', '-b', 'main')
            Path(tmp, 'README.md').write_text('x')
            git('add', '-A')
            git('commit', '-qm', 'main')
            main = git('rev-parse', 'HEAD')
            group, scopes = main, []
            for number, paths in enumerate(entries):
                git('checkout', '-q', '-b', f'pr{number}', main)
                for path in paths:
                    Path(tmp, path).parent.mkdir(parents=True, exist_ok=True)
                    Path(tmp, path).write_text(str(number))
                git('add', '-A')
                git('commit', '-qm', f'pr{number}')
                git('checkout', '-q', '--detach', group)
                git('merge', '-q', '--no-ff', '--no-edit', f'pr{number}')
                group = git('rev-parse', 'HEAD')
                output = Path(tmp, '.git', 'outputs')
                output.write_text('')
                env = {'GITHUB_EVENT_NAME': 'merge_group', 'BASE_SHA': main, 'HEAD_SHA': group, 'GITHUB_OUTPUT': str(output),
                       'PATH': os.environ['PATH'], 'HOME': tmp}
                result = subprocess.run([sys.executable, '-I', str(ROOT / '.github/scripts/select-ci.py')], cwd=tmp, env=env,
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                scopes.append(dict(line.split('=', 1) for line in output.read_text().splitlines())['scope'])
            return scopes

    def test_each_merge_queue_entry_is_scoped_by_its_own_change(self):
        self.assertEqual(self.queue([['engine/src/lib.rs'], ['docs/a.md'], ['web/src/routes/a.svelte'], ['changelog.d/b.md']]),
                         ['full', 'docs', 'site', 'docs'])
        self.assertEqual(self.queue([['docs/a.md'], ['engine/src/solver.rs'], ['docs/b.md']]), ['docs', 'full', 'docs'])

    def test_a_queue_head_without_two_parents_falls_back_to_the_whole_group(self):
        with tempfile.TemporaryDirectory() as tmp:
            git = lambda *args: subprocess.run(['git', '-C', tmp, '-c', 'user.name=t', '-c', 'user.email=t@t', *args],
                                               check=True, capture_output=True, text=True).stdout.strip()
            git('init', '-q', '-b', 'main')
            Path(tmp, 'README.md').write_text('x')
            git('add', '-A')
            git('commit', '-qm', 'main')
            main = git('rev-parse', 'HEAD')
            Path(tmp, 'engine/src').mkdir(parents=True)
            Path(tmp, 'engine/src/lib.rs').write_text('x')
            git('add', '-A')
            git('commit', '-qm', 'engine')
            Path(tmp, 'docs').mkdir()
            Path(tmp, 'docs/a.md').write_text('x')
            git('add', '-A')
            git('commit', '-qm', 'docs')
            output = Path(tmp, 'outputs')
            env = {'GITHUB_EVENT_NAME': 'merge_group', 'BASE_SHA': main, 'HEAD_SHA': git('rev-parse', 'HEAD'),
                   'GITHUB_OUTPUT': str(output), 'PATH': os.environ['PATH'], 'HOME': tmp}
            subprocess.run([sys.executable, '-I', str(ROOT / '.github/scripts/select-ci.py')], cwd=tmp, env=env, check=True,
                           capture_output=True)
            self.assertIn('scope=full\n', output.read_text())
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        self.assertIn('BASE_SHA: ${{ steps.base.outputs.sha }}', workflow)
        self.assertIn('HEAD_SHA: ${{ github.event.pull_request.head.sha || github.event.merge_group.head_sha }}', workflow)

    def test_site_scope_runs_the_whole_smoke_suite(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        self.assertIn("if: matrix.suite != 'slow' && (needs.changes.outputs.scope == 'full' || needs.changes.outputs.scope == 'site')", workflow)
        self.assertIn("if: matrix.suite != 'slow' && needs.changes.outputs.scope != 'full' && needs.changes.outputs.scope != 'site'", workflow)

    def assert_full(self, result):
        self.assertEqual(result['scope'], 'full')
        self.assertEqual(json.loads(result['e2e_shards']), list(range(1, selection.E2E_SHARDS + 1)))
        self.assertEqual(result['unit_area'], '')
        for key in ['engine', 'web', 'research', 'docker', 'backend', 'ai_backend', 'ci_scripts', 'web_build', 'flaky', 'determinism', 'results', 'retest']:
            self.assertEqual(result[key], 'true', key)

    def test_trusted_events_and_label_are_always_full(self):
        for event in ['push', 'schedule', 'workflow_dispatch', None]:
            for paths in [[], ['docs/a'], ['research/a'], ['engine/a']]:
                self.assert_full(selection.select(event, paths))
        self.assert_full(selection.select('pull_request', ['research/a'], force_full=True))

    def test_run_e2e_label_read_at_run_start_schedules_full_ci(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        trigger = re.search(r'^  pull_request:\n    types: \[(.*?)\]', workflow, re.MULTILINE)
        self.assertIsNotNone(trigger)
        self.assertEqual({value.strip() for value in trigger[1].split(',')},
                         {'opened', 'synchronize', 'reopened'})
        self.assertIn("FORCE_FULL: ${{ steps.labels.outputs.run_e2e == 'true' }}", workflow)
        event = {'pull_request': {'labels': [{'name': 'run-e2e'}]}}
        for labels, expected in [([], 'docs'), (event['pull_request']['labels'], 'full')]:
            with self.subTest(labels=labels), tempfile.TemporaryDirectory() as tmp:
                output = Path(tmp) / 'outputs'
                env = {'GITHUB_EVENT_NAME': 'pull_request',
                       'BASE_SHA': 'base', 'HEAD_SHA': 'head', 'GITHUB_OUTPUT': str(output),
                       'FORCE_FULL': str(any(label['name'] == 'run-e2e' for label in labels)).lower()}
                with patch.dict(os.environ, env, clear=True), patch('subprocess.check_output', side_effect=['merge-base', 'docs/a.md\0']):
                    runpy.run_path(str(ROOT / '.github/scripts/select-ci.py'), run_name='__main__')
                result = dict(line.split('=', 1) for line in output.read_text().splitlines())
                self.assertEqual(result['scope'], expected)
                if expected == 'full':
                    self.assert_full(result)

    def test_missing_area_tests_fall_back_to_full(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assert_full(selection.select('pull_request', ['web/src/components/tools/x'], root))
            unit = root / 'web/src/components/tools/a.test.ts'
            unit.parent.mkdir(parents=True)
            unit.touch()
            e2e = root / 'web/e2e/tools-new.spec.ts'
            e2e.parent.mkdir(parents=True)
            e2e.touch()
            self.assertEqual(selection.select('pull_request', ['web/src/components/tools/x'], root)['scope'], 'tools')
        self.assertEqual(selection.select('pull_request', ['research/a'], ROOT)['scope'], 'research')

    def test_engine_specs_are_tagged_and_research_globs_exist(self):
        for glob in selection.SPECS['research'] + selection.SPECS['engine']:
            files = list((ROOT / 'web/e2e').glob(glob))
            self.assertTrue(files, glob)
            if glob in selection.SPECS['engine']:
                for file in files:
                    self.assertIn('@engine @smoke', file.read_text())

    def test_rename_and_missing_history_cannot_narrow(self):
        for diff in ['docs/moved.md\0Makefile\0', None]:
            with tempfile.TemporaryDirectory() as tmp:
                output = Path(tmp) / 'outputs'
                env = {'GITHUB_EVENT_NAME': 'pull_request',
                       'BASE_SHA': 'base', 'HEAD_SHA': 'head', 'GITHUB_OUTPUT': str(output)}
                replies = ['merge-base', diff] if diff else subprocess.CalledProcessError(1, 'git')
                with patch.dict(os.environ, env, clear=True), patch('subprocess.check_output', side_effect=replies):
                    runpy.run_path(str(ROOT / '.github/scripts/select-ci.py'), run_name='__main__')
                self.assertIn('scope=full', output.read_text())

    def pull_request(self, before, after):
        with tempfile.TemporaryDirectory() as tmp:
            git = lambda *args: subprocess.run(['git', '-C', tmp, '-c', 'user.name=t', '-c', 'user.email=t@t', *args],
                                               check=True, capture_output=True, text=True).stdout.strip()
            git('init', '-q', '-b', 'main')
            for path, text in {'README.md': 'x', **before}.items():
                Path(tmp, path).parent.mkdir(parents=True, exist_ok=True)
                Path(tmp, path).write_text(text)
            git('add', '-A')
            git('commit', '-qm', 'main')
            main = git('rev-parse', 'HEAD')
            git('checkout', '-q', '-b', 'pr')
            for path, text in after.items():
                if text is None:
                    git('rm', '-q', path)
                elif isinstance(text, tuple):
                    Path(tmp, path).parent.mkdir(parents=True, exist_ok=True)
                    git('mv', text[0], path)
                else:
                    Path(tmp, path).parent.mkdir(parents=True, exist_ok=True)
                    Path(tmp, path).write_text(text)
            git('add', '-A')
            git('commit', '-qm', 'pr')
            output = Path(tmp, '.git', 'outputs')
            env = {'GITHUB_EVENT_NAME': 'pull_request', 'BASE_SHA': main, 'HEAD_SHA': git('rev-parse', 'HEAD'),
                   'GITHUB_OUTPUT': str(output), 'PATH': os.environ['PATH'], 'HOME': tmp}
            result = subprocess.run([sys.executable, '-I', str(ROOT / '.github/scripts/select-ci.py')], cwd=tmp, env=env,
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertLess(sum(len(key) + len(value) for key, value in env.items()), 4096)
            return dict(line.split('=', 1) for line in output.read_text().splitlines())

    def test_a_pull_request_of_any_size_is_selected_from_git_without_the_list_in_env(self):
        names = [f"docs/{'long-chapter-name-' * 6}{number:05}.md" for number in range(2500)]
        self.assertGreater(len('\0'.join(names).encode()), 200 * 1024)
        for extra, scope in [([], 'docs'), (['engine/src/lib.rs'], 'engine')]:
            with self.subTest(extra=extra):
                result = self.pull_request({}, {name: 'x' for name in [*names, *extra]})
                self.assertEqual(result, selection.select('pull_request', [*names, *extra], ROOT))
                self.assertEqual(result['scope'], scope)

    def test_small_pull_requests_select_what_the_path_filter_list_selected(self):
        app = 'web/src/routes/a.svelte'
        for before, after, paths in [
            ({}, {'docs/a.md': 'x', 'changelog.d/b.md': 'x'}, ['changelog.d/b.md', 'docs/a.md']),
            ({}, {app: 'x'}, [app]),
            ({}, {'engine/src/lib.rs': 'x'}, ['engine/src/lib.rs']),
            ({}, {'backend/apps/a.ex': 'x'}, ['backend/apps/a.ex']),
            ({}, {'research/a.md': 'x'}, ['research/a.md']),
            ({'engine/src/lib.rs': 'x'}, {'engine/src/lib.rs': None}, ['engine/src/lib.rs']),
            ({app: 'x'}, {'docs/a.svelte': (app,)}, ['docs/a.svelte', app]),
        ]:
            with self.subTest(after=after):
                self.assertEqual(self.pull_request(before, after), selection.select('pull_request', paths, ROOT))

    def test_no_workflow_step_carries_a_file_list_in_its_environment(self):
        for workflow in sorted((ROOT / '.github/workflows').glob('*.yml')):
            with self.subTest(workflow=workflow.name):
                self.assertNotRegex(workflow.read_text(), r'outputs\.[A-Za-z_]*files\b')

    def test_e2e_runner_passes_real_specs_and_engine_tag(self):
        with patch.dict(os.environ, {'E2E_SPECS': '["basic-pdelta.spec.ts"]', 'CI_SCOPE': 'engine'}), patch('pathlib.Path.glob', return_value=[Path('e2e/basic-pdelta.spec.ts')]), patch('subprocess.run') as run:
            runpy.run_path(str(ROOT / '.github/scripts/run-area-e2e.py'))
        args = run.call_args.args[0]
        self.assertIn('e2e/basic-pdelta.spec.ts', args)
        self.assertIn('@engine', args[args.index('--grep') + 1])
        self.assertIn('@timing', args[args.index('--grep-invert') + 1])
        self.assertNotIn('--pass-with-no-tests', args)

    def test_typecheck_covers_every_selected_web_scope(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        unit = workflow.split('  web-unit:', 1)[1].split('  web-typecheck:', 1)[0]
        self.assertIn("if: needs.changes.outputs.web == 'true'", unit)
        self.assertIn('shard: [1, 2, 3, 4, 5, 6, 7, 8]', unit)
        typecheck = workflow.split('  web-typecheck:', 1)[1].split('  web-build:', 1)[0]
        self.assertIn('needs: [changes, wasm]', typecheck)
        self.assertIn("if: needs.changes.outputs.web_build == 'true'", typecheck)
        self.assertIn('run: make typecheck.web', typecheck)
        self.assertEqual(workflow.count('run: make typecheck.web'), 1)
        for path in ['research/a.rs', 'web/src/components/tools/a.svelte',
                     'engine/src/lib.rs', 'web/src/App.svelte']:
            self.assertEqual(selection.select('pull_request', [path])['web'], 'true')
            self.assertEqual(selection.select('pull_request', [path])['web_build'], 'true')
        self.assertEqual(selection.select('pull_request', ['docs/a.md'])['web'], 'false')
        self.assertEqual(selection.select('merge_group', [])['web'], 'true')

    def test_main_push_of_a_tree_the_queue_tested_runs_only_the_post_merge_additions(self):
        result = selection.select('push', None, tested=True)
        for key in ['backend', 'ci_scripts', 'ai_backend', 'engine', 'results', 'retest']:
            self.assertEqual(result[key], 'false', key)
        for key in ['web', 'web_build', 'docker', 'determinism', 'flaky', 'slow_e2e', 'research']:
            self.assertEqual(result[key], 'true', key)
        self.assertEqual(result['research_route_only'], 'false')
        self.assertEqual(json.loads(result['e2e_shards']), list(range(1, selection.E2E_SHARDS + 1)))

    def test_every_other_main_push_or_event_runs_everything(self):
        self.assert_full(selection.select('push', None))
        for event in ['merge_group', 'pull_request', 'schedule', 'workflow_dispatch']:
            with self.subTest(event=event):
                self.assertEqual(selection.select(event, None, tested=True)['retest'], 'true')
                self.assertEqual(selection.select(event, None, tested=True)['engine'], 'true')

    def test_parallel_e2e_suites_only_for_full_slow_selection_in_queue(self):
        cases = [
            ('merge_group', ['engine/src/lib.rs'], False, ['smoke', 'slow']),
            ('merge_group', ['web/src/App.svelte'], False, ['smoke', 'slow']),
            ('merge_group', ['research/example/model.rs'], False, ['combined']),
            ('merge_group', ['web/src/components/tools/a.svelte'], False, ['combined']),
            ('pull_request', ['engine/src/lib.rs'], True, ['combined']),
            ('push', [], False, ['combined']),
        ]
        for event, paths, force_full, suites in cases:
            with self.subTest(event=event, paths=paths):
                result = selection.select(event, paths, force_full=force_full)
                self.assertEqual(json.loads(result['e2e_suites']), suites)

    def test_workflow_wiring(self):
        text = (ROOT / '.github/workflows/ci.yml').read_text()
        self.assertIn('shard: ${{ fromJSON(needs.changes.outputs.e2e_shards) }}', text)
        self.assertNotIn('CHANGED_FILES', text)
        self.assertNotIn('list-files:', text)
        self.assertIn('suite: ${{ fromJSON(needs.changes.outputs.e2e_suites) }}', text)
        self.assertIn("if: matrix.suite != 'smoke' && (needs.changes.outputs.slow_e2e == 'true' || needs.changes.outputs.run_e2e == 'true')", text)
        for key in selection.select('push', []):
            self.assertIn('${{ steps.select.outputs.' + key + ' }}', text)
        self.assertNotIn('\n  rust:', text)
        self.assertNotIn('\n  npm:', text)
        aggregate = text.split('  ci-ok:', 1)[1]
        script = aggregate.split('        run: |\n', 1)[1].split('\n      - ', 1)[0]
        script = '\n'.join(line[10:] for line in script.splitlines())
        for result, code in [('success skipped', 0), ('failure skipped', 1), ('cancelled success', 1)]:
            self.assertEqual(subprocess.run(['sh', '-c', script], env={'RESULTS': result}, capture_output=True).returncode, code)

    def test_merge_queue_engine_path_selects_design_desk_and_sweep_slow_specs(self):
        for path in [
            'engine/src/postprocess/result_summary.rs',
            'engine/src/solver/linear.rs',
            'web/src/lib/engine/verification-service.ts',
            'web/src/lib/engine/steps/catalog.ts',
            'web/src/lib/store/steel-check.ts',
            'web/src/lib/wasm/stabileo_engine.js',
        ]:
            with self.subTest(path=path):
                result = selection.select('merge_group', [path], ROOT)
                self.assertEqual(result['slow_e2e'], 'true')
                specs = json.loads(result['slow_specs'])
                self.assertIn('design-desk.spec.ts', specs)
                self.assertTrue(any(s.startswith('basic-advanced-sweep-') for s in specs))
                self.assertIn('explained-steps.spec.ts', specs)
                self.assertIn('basic-plastic-course.spec.ts', specs)
                self.assertIn('excel-import.spec.ts', specs)
                self.assertIn('basic-draw-members.spec.ts', specs)
                self.assertEqual(specs, list(selection.ALL_SLOW_SPECS))

    def test_merge_queue_unknown_path_selects_all_slow_specs(self):
        for paths in [
            ['unknown/new-area/file.xyz'],
            ['Makefile'],
            ['flake.nix'],
            ['web/package.json'],
            ['web/src/App.svelte'],
            ['../outside'],
            None,
            [],
            [None],
        ]:
            with self.subTest(paths=paths):
                result = selection.select('merge_group', paths, ROOT)
                self.assertEqual(result['slow_e2e'], 'true')
                self.assertEqual(json.loads(result['slow_specs']), list(selection.ALL_SLOW_SPECS))

    def test_merge_queue_docs_only_selects_no_slow_specs(self):
        for paths in [
            self.DOCS_ONLY,
            ['docs/a.md'],
            ['README.md'],
            ['changelog.d/1519-queue-slow-e2e.md'],
            ['research/DESIGN.md', 'docs/b.md'],
        ]:
            with self.subTest(paths=paths):
                result = selection.select('merge_group', paths, ROOT)
                self.assertEqual(result['slow_e2e'], 'false')
                self.assertEqual(json.loads(result['slow_specs']), [])

    def test_merge_queue_script_error_selects_all_slow_specs(self):
        with patch.object(selection, 'slow_specs_for_path', side_effect=RuntimeError('boom')):
            result = selection.select('merge_group', ['docs/a.md'], ROOT)
        self.assertEqual(result['slow_e2e'], 'true')
        self.assertEqual(json.loads(result['slow_specs']), list(selection.ALL_SLOW_SPECS))
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'outputs'
            env = {'GITHUB_EVENT_NAME': 'merge_group', 'BASE_SHA': 'base', 'HEAD_SHA': 'head',
                   'GITHUB_OUTPUT': str(output)}
            with patch.dict(os.environ, env, clear=True), patch('subprocess.check_output', side_effect=subprocess.CalledProcessError(128, 'git')):
                runpy.run_path(str(ROOT / '.github/scripts/select-ci.py'), run_name='__main__')
            written = dict(line.split('=', 1) for line in output.read_text().splitlines())
            self.assertEqual(written['slow_e2e'], 'true')
            self.assertEqual(json.loads(written['slow_specs']), list(selection.ALL_SLOW_SPECS))

    def test_slow_shard_filters_selected_specs_and_fails_closed(self):
        shard_script = ROOT / 'web/scripts/e2e-shard.mjs'
        subset = ['design-desk.spec.ts', 'basic-advanced-sweep-2d-a.spec.ts']
        assigned = []
        for idx in range(1, selection.E2E_SHARDS + 1):
            proc = subprocess.run(
                ['node', str(shard_script), '--suite', 'slow', str(idx), str(selection.E2E_SHARDS)],
                cwd=ROOT / 'web',
                env={**os.environ, 'E2E_SLOW_SPECS': json.dumps(subset)},
                capture_output=True,
                text=True,
                check=True,
            )
            assigned.append(proc.stdout.split())
        flat = [f for shard in assigned for f in shard]
        self.assertEqual(sorted(flat), ['e2e/basic-advanced-sweep-2d-a.spec.ts', 'e2e/design-desk.spec.ts'])
        self.assertEqual(sum(1 for shard in assigned if not shard), selection.E2E_SHARDS - 2)
        for bad in ['not-json', '[]', '["nonexistent-spec.spec.ts"]', '["design-desk.spec.ts", "missing.spec.ts"]', '["design-desk.spec.ts", 7]']:
            with self.subTest(bad=bad):
                proc = subprocess.run(
                    ['node', str(shard_script), '--suite', 'slow', '1', '1'],
                    cwd=ROOT / 'web',
                    env={**os.environ, 'E2E_SLOW_SPECS': bad},
                    capture_output=True,
                    text=True,
                    check=True,
                )
                self.assertGreater(len(proc.stdout.split()), 100)

    def test_shard_runner_and_playwright_config_select_all_slow_specs(self):
        for path in ['web/scripts/e2e-shard.mjs', 'web/playwright.config.ts', 'web/e2e/shard-timings-slow.json']:
            with self.subTest(path=path):
                self.assertEqual(selection.slow_specs_for_path(path), selection.ALL_SLOW_SPECS)

    def test_slow_discovery_follows_helpers_transitively_and_skips_smoke_only_specs(self):
        with tempfile.TemporaryDirectory() as tmp:
            e2e = Path(tmp)
            (e2e / 'url-title.spec.ts').write_text("test('https://example.test @slow', async () => {});\n")
            (e2e / 'smoke-only.spec.ts').write_text("test('fast @smoke', async () => {});\n")
            (e2e / 'deep.ts').write_text("export const t = (n: string) => `${n} @slow`;\n")
            (e2e / 'mid.ts').write_text("export { t } from './deep';\n")
            (e2e / 'via-helper.spec.ts').write_text("import { t } from './mid.ts';\ntest(t('x'), async () => {});\n")
            (e2e / 'rc-design-visual.spec.ts').write_text("test('visual @slow', async () => {});\n")
            self.assertEqual(selection.discover_slow_specs(e2e), ('url-title.spec.ts', 'via-helper.spec.ts'))

    def test_slow_discovery_follows_import_cycles_to_a_tag_behind_them(self):
        with tempfile.TemporaryDirectory() as tmp:
            e2e = Path(tmp)
            (e2e / 'a.ts').write_text("import { b } from './b';\nimport { t } from './tag.mjs';\nexport const a = 1;\n")
            (e2e / 'b.ts').write_text("import { a } from './a';\nexport const b = 2;\n")
            (e2e / 'tag.mjs').write_text("export const t = '@slow';\n")
            (e2e / 'c.ts').write_text("import { d } from './d';\nexport const c = 3;\n")
            (e2e / 'd.ts').write_text("import { c } from './c';\nexport const d = 4;\n")
            (e2e / 'notes.json').write_text('"@slow"\n')
            (e2e / 'cycle-tagged-a.spec.ts').write_text("import { a } from './a';\ntest('x', async () => {});\n")
            (e2e / 'cycle-tagged-z.spec.ts').write_text("import { b } from './b';\ntest('other', async () => {});\n")
            (e2e / 'cycle-untagged.spec.ts').write_text("import { c } from './c';\ntest('y', async () => {});\n")
            (e2e / 'json-only.spec.ts').write_text("import n from './notes.json';\ntest('z', async () => {});\n")
            self.assertEqual(selection.discover_slow_specs(e2e), ('cycle-tagged-a.spec.ts', 'cycle-tagged-z.spec.ts'))

    def test_slow_discovery_reads_each_file_once_however_many_specs_share_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            e2e = Path(tmp)
            for i in range(30):
                (e2e / f'h{i}.ts').write_text(f"import {{ x }} from './h{i + 1}';\nexport const h{i} = 1;\n")
            (e2e / 'h30.ts').write_text("export const x = 1;\n")
            for i in range(20):
                (e2e / f's{i:02}.spec.ts').write_text("import { h0 } from './h0';\ntest('x', async () => {});\n")
            (e2e / 'tagged.spec.ts').write_text("import { h0 } from './h0';\ntest('x @slow', async () => {});\n")
            reads = []
            original = Path.read_text
            def counted(path, *args, **kwargs):
                reads.append(path)
                return original(path, *args, **kwargs)
            with patch.object(Path, 'read_text', counted):
                self.assertEqual(selection.discover_slow_specs(e2e), ('tagged.spec.ts',))
            self.assertEqual(len(reads), len(set(reads)))
            self.assertEqual(len(reads), 52)

    def test_a_smoke_only_spec_change_selects_no_slow_run(self):
        smoke_only = next(p.name for p in sorted((ROOT / 'web/e2e').glob('*.spec.ts')) if p.name not in selection.ALL_SLOW_SET)
        self.assertEqual(selection.slow_specs_for_path(f'web/e2e/{smoke_only}'), ())

    def test_lean_proofs_narrow_out_of_rust_and_web_while_verify_keeps_full_scope(self):
        for paths in [['lean/FrictionalDuality/Core.lean'], ['lean/lakefile.toml', 'lean/README.md']]:
            with self.subTest(paths=paths):
                for path in paths:
                    self.assertEqual(selection.slow_specs_for_path(path), ())
                for event in ('pull_request', 'merge_group'):
                    result = selection.select(event, paths, ROOT)
                    self.assertEqual(result['scope'], 'docs')
                    self.assert_docs(result)
                    self.assertEqual(result['slow_e2e'], 'false')
                    self.assertEqual(json.loads(result['slow_specs']), [])
        mixed = ['lean/BuildingCodes/Axioms.lean', 'web/src/components/research/codes/CodeAuditPage.svelte',
                 'web/src/components/site/site-nav.ts']
        self.assert_site(selection.select('pull_request', mixed, ROOT))
        self.assert_site(selection.select('merge_group', mixed, ROOT), queue=True)
        for paths in [['verify/Certify.lean'], ['verify/Certify.lean', 'lean/StructLean.lean']]:
            with self.subTest(paths=paths):
                queued = selection.select('merge_group', paths, ROOT)
                self.assertEqual(queued['slow_e2e'], 'false')
                self.assertEqual(json.loads(queued['slow_specs']), [])
                self.assertEqual(selection.select('pull_request', paths, ROOT)['scope'], 'full')

    def test_an_unknown_web_script_selects_every_slow_spec(self):
        self.assertEqual(selection.slow_specs_for_path('web/scripts/new-script.mjs'), selection.ALL_SLOW_SPECS)
        self.assertEqual(selection.slow_specs_for_path('web/scripts/__tests__/x.test.mjs'), ())

    def test_shared_web_paths_select_every_slow_spec(self):
        for path in ['web/src/styles/tokens.css', 'web/src/lib/geometry/plane.ts', 'web/src/components/viewport/Viewport.svelte',
                     'web/src/components/pro/ProShell.svelte', 'web/src/lib/store/model.svelte.ts']:
            with self.subTest(path=path):
                self.assertEqual(selection.slow_specs_for_path(path), selection.ALL_SLOW_SPECS)

    def test_area_runner_falls_back_to_every_spec_when_one_pattern_matches_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'e2e').mkdir()
            for name in ('a.spec.ts', 'b.spec.ts', 'c.spec.ts'):
                (root / 'e2e' / name).write_text('')
            bin_dir = root / 'bin'
            bin_dir.mkdir()
            log = root / 'calls'
            (bin_dir / 'npx').write_text(f'#!/bin/sh\nprintf "%s\\n" "$@" >> {log}\n')
            (bin_dir / 'npx').chmod(0o755)
            env = {**os.environ, 'PATH': f'{bin_dir}{os.pathsep}{os.environ["PATH"]}', 'E2E_SUITE': 'slow'}
            for specs, expected in [('["a.spec.ts"]', ['e2e/a.spec.ts']),
                                    ('["a.spec.ts", "missing.spec.ts"]', ['e2e/a.spec.ts', 'e2e/b.spec.ts', 'e2e/c.spec.ts'])]:
                with self.subTest(specs=specs):
                    log.unlink(missing_ok=True)
                    subprocess.run([sys.executable, '-I', str(ROOT / '.github/scripts/run-area-e2e.py')], cwd=root,
                                   env={**env, 'E2E_SPECS': specs}, check=True)
                    args = log.read_text().splitlines()
                    self.assertEqual([a for a in args if a.startswith('e2e/')], expected)
                    self.assertIn('@timing', args[args.index('--grep-invert') + 1])

    def test_area_runner_shards_matched_specs_disjointly_and_exhaustively(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'e2e').mkdir()
            names = [f'research-{i:02d}.spec.ts' for i in range(10)]
            for name in names:
                (root / 'e2e' / name).write_text('')
            bin_dir = root / 'bin'
            bin_dir.mkdir()
            log = root / 'calls'
            (bin_dir / 'npx').write_text(f'#!/bin/sh\nprintf "%s\\n" "$@" >> {log}\n')
            (bin_dir / 'npx').chmod(0o755)
            base_env = {**os.environ, 'PATH': f'{bin_dir}{os.pathsep}{os.environ["PATH"]}',
                        'E2E_SPECS': '["research*.spec.ts"]', 'CI_SCOPE': 'research'}
            seen = []
            for idx in range(1, 4):
                log.unlink(missing_ok=True)
                subprocess.run([sys.executable, '-I', str(ROOT / '.github/scripts/run-area-e2e.py')], cwd=root,
                               env={**base_env, 'E2E_SHARD': f'{idx}/3'}, check=True)
                shard_files = [a for a in log.read_text().splitlines() if a.startswith('e2e/')]
                self.assertTrue(shard_files)
                seen.extend(shard_files)
            self.assertEqual(sorted(seen), [f'e2e/{n}' for n in names])
            self.assertEqual(len(seen), len(set(seen)))


if __name__ == '__main__':
    unittest.main()
