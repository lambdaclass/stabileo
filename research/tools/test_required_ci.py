import hashlib
import os
import pathlib
import re
import subprocess
import tempfile
import unittest
import yaml

root = pathlib.Path(__file__).resolve().parents[2]
workflow = yaml.safe_load((root / '.github/workflows/ci.yml').read_text())
research = yaml.safe_load((root / '.github/workflows/research.yml').read_text())
jobs = workflow['jobs']
assert 'research' in jobs['ci-ok']['needs']
assert jobs['ci-ok']['if'] == "${{ always() && needs.superseded.outputs.newer != 'true' }}"
assert jobs['ci-ok']['needs'][0] == 'superseded'
assert jobs['research']['uses'] == './.github/workflows/research.yml'
assert jobs['research']['needs'] == 'changes'
assert jobs['research']['if'] == "needs.changes.outputs.research == 'true'"
path_filter = next(step for step in jobs['changes']['steps'] if step.get('id') == 'filter')
filters = yaml.safe_load(path_filter['with']['filters'])
assert {'research/**', 'web/**', '.github/workflows/research.yml'} <= set(x for x in filters['research'] if isinstance(x, str))
triggers = research.get('on', research.get(True))
assert 'workflow_call' in triggers
assert triggers['push']['branches'] == ['main']
assert set(triggers['push']['paths']) == {
    'research/**', '.github/workflows/research.yml', 'engine/**', 'web/**',
    'Cargo.lock', 'Cargo.toml', 'flake.*', 'rust-toolchain*', 'Makefile',
}
assert '.github/workflows/research.yml' in filters['ci_scripts']
assert 'actionlint .github/workflows/ci.yml .github/workflows/research.yml' in (root / 'Makefile').read_text()
assert 'pkgs.actionlint' in (root / 'flake.nix').read_text()
for job in research['jobs'].values():
    assert job['runs-on'] == 'ubuntu-24.04' or job['runs-on'].endswith("|| 'ubuntu-24.04' }}")
assert {'phasefield', 'catalog', 'isolation', 'route-size'} <= research['jobs'].keys()
# Network checks never run inside the required CI OK (the caller's workflow name is CI there).
assert workflow['name'] == 'CI'
for name, job in research['jobs'].items():
    online = any('--online' in step.get('run', '') or '--links' in step.get('run', '') for step in job['steps'])
    assert not online or job.get('if') == "github.workflow == 'Research'", name
    # A catalogue check without --offline contacts Crossref, so it counts as online too.
    for step in job['steps']:
        run = step.get('run', '')
        if 'catalog.py check' in run and job.get('if') != "github.workflow == 'Research'":
            assert '--offline' in run, (name, run)
for job, tests in {
    'isolation': ['test_asset_identity.py', 'test_docker_context.py', 'test_compare_evidence.py'],
    'catalog': ['test_grossman_catalog.py'],
}.items():
    assert research['jobs'][job]['if'] == "${{ !inputs.route_only && (github.workflow != 'Research' || github.event_name == 'schedule') }}"
    commands = [step.get('run', '') for step in research['jobs'][job]['steps']]
    for test in tests:
        assert any(f'-I research/tools/{test}' in command for command in commands), (job, test)
# Research changes use isolation; other changes use the separate product budget.
route = research['jobs']['route-size']['steps']
scope = next(step for step in route if step.get('id') == 'scope')
shipped = re.compile(scope['env']['RESEARCH_PATHS'])
not_shipped = re.compile(scope['env']['NOT_SHIPPED'])
class pattern:
    search = staticmethod(lambda path: shipped.search(path) and not not_shipped.search(path))
for path in ['research/papers.json', 'research/fracture/shauer-2025/reference-results/ex2_steps.csv', 'web/src/components/research/ResearchPage.svelte', 'web/public/research-wasm/x.wasm',
             'web/vite.research-viewer.config.ts']:
    assert pattern.search(path), path
for path in ['web/src/components/blog/ChangelogView.svelte', 'web/src/lib/changelog/index.ts', 'web/scripts/prerender.ts',
             'web/src/components/site/site-nav.ts', 'engine/src/lib.rs', 'research/tools/test_required_ci.py', 'research/README.md', 'research/CLAUDE.md',
             '.github/workflows/research.yml']:
    assert not pattern.search(path), path
assert '[ -z "$BASE" ]' in scope['run']
main_checkout = next(step for step in route if step.get('with', {}).get('path') == 'route-main')
assert route.index(main_checkout) < route.index(scope)
assert main_checkout['with']['ref'] == "${{ github.event.merge_group.base_sha || github.event.pull_request.base.sha || 'main' }}"
assert main_checkout['with']['fetch-depth'] == 0
assert 'if' not in main_checkout
assert scope['env']['CANDIDATE'] == '${{ github.event.pull_request.head.sha || github.sha }}'

assert scope['shell'] == 'bash'

def git(cwd, *args):
    return subprocess.run(['git', *args], cwd=cwd, check=True, capture_output=True, text=True,
                          env={**os.environ, 'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't',
                               'GIT_COMMITTER_EMAIL': 't@t', 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1'}).stdout.strip()

def commit(repo, paths, message):
    for path in paths:
        file = repo / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(message)
    git(repo, 'add', '-A')
    git(repo, 'commit', '--quiet', '--allow-empty', '-m', message)
    return git(repo, 'rev-parse', 'HEAD')

def check_scope(paths, expected, base='stale-event-base', main_checkout=True, rename=None):
    with tempfile.TemporaryDirectory() as directory:
        directory = pathlib.Path(directory)
        origin = directory / 'origin'
        origin.mkdir()
        git(origin, 'init', '--quiet', '--initial-branch=main')
        commit(origin, ['README.md', *([rename[0]] if rename else [])], 'base')
        git(origin, 'checkout', '--quiet', '-b', 'pr')
        if rename:
            (origin / rename[1]).parent.mkdir(parents=True, exist_ok=True)
            git(origin, 'mv', *rename)
        candidate = commit(origin, paths, 'pr')
        primary = directory / 'primary'
        git(directory, 'clone', '--quiet', str(origin), str(primary))
        git(origin, 'checkout', '--quiet', 'main')
        commit(origin, ['engine/src/lib.rs'], 'main moved after the PR checkout')
        if main_checkout:
            git(directory, 'clone', '--quiet', '--branch', 'main', str(origin), str(primary / 'route-main'))
        output = directory / 'output'
        run = subprocess.run(['bash', '--noprofile', '--norc', '-eo', 'pipefail', '-c', scope['run']], cwd=primary,
                             env={**os.environ, **scope['env'], 'BASE': base, 'CANDIDATE': candidate,
                                  'GITHUB_OUTPUT': str(output)}, capture_output=True, text=True)
        if expected is None:
            assert run.returncode != 0, run
            assert '::error::' in run.stderr, run
            assert not output.exists(), run
        else:
            assert run.returncode == 0, (run.stdout, run.stderr)
            assert output.read_text() == f'research={expected}\n', output.read_text()

check_scope(['web/src/lib/provenance/result-changes.json'], 'false')
check_scope(['web/src/components/research/ResearchPage.svelte'], 'true')
check_scope(['research/papers.json'], 'true')
check_scope([], 'true', rename=('web/src/components/research/component.ts', 'web/src/components/archived/component.ts'))
check_scope(['research/tools/fixture.json'], 'false')
check_scope([], 'false')
check_scope([], 'true', base='')
check_scope(['research/papers.json'], None, main_checkout=False)
check_scope([f'web/src/components/research/page{i}.svelte' for i in range(2000)], 'true')

def check_stacked_group(paths, expected):
    with tempfile.TemporaryDirectory() as directory:
        directory = pathlib.Path(directory)
        origin = directory / 'origin'
        origin.mkdir()
        git(origin, 'init', '--quiet', '--initial-branch=main')
        commit(origin, ['README.md'], 'main')
        git(origin, 'checkout', '--quiet', '-b', 'group-ahead')
        group_base = commit(origin, ['research/papers.json'], 'the group queued ahead touches research')
        git(origin, 'checkout', '--quiet', '-b', 'group')
        candidate = commit(origin, paths, 'this group')
        primary = directory / 'primary'
        git(directory, 'clone', '--quiet', str(origin), str(primary))
        git(directory, 'clone', '--quiet', str(origin), str(primary / 'route-main'))
        git(primary / 'route-main', 'checkout', '--quiet', group_base)
        output = directory / 'output'
        run = subprocess.run(['bash', '--noprofile', '--norc', '-eo', 'pipefail', '-c', scope['run']], cwd=primary,
                             env={**os.environ, **scope['env'], 'BASE': group_base, 'CANDIDATE': candidate,
                                  'GITHUB_OUTPUT': str(output)}, capture_output=True, text=True)
        assert run.returncode == 0, (run.stdout, run.stderr)
        assert output.read_text() == f'research={expected}\n', output.read_text()

check_stacked_group(['web/src/lib/provenance/result-changes.json'], 'false')
check_stacked_group(['research/papers.json'], 'true')

measured = [step for step in route if re.search(r'\bnode\s+[^\s]*check-research-route-size\.mjs\b', step.get('run', ''))]
def pinned_transition_script():
    revision = next(s['env']['METER_REV'] for s in route if 'METER_REV' in s.get('env', {}))
    return subprocess.check_output(['git', 'show', revision + ':.github/scripts/check-initial-locale-budget.sh'], cwd=root, text=True)

def check_transition_meter():
    producer = next(s for s in route if 'METER_REV' in s.get('env', {}))
    verifier = next(s for s in research['jobs']['transition-size']['steps'] if 'METER_REV' in s.get('env', {}))
    assert re.fullmatch(r'[0-9a-f]{40}', verifier['env']['METER_REV'])
    assert verifier['env']['METER_REV'] == producer['env']['METER_REV']
    for step, mode in [(producer, 'capture'), (verifier, 'verify')]:
        assert 'git show "$METER_REV:.github/scripts/check-initial-locale-budget.sh"' in step['run']
        assert f'bash "$RUNNER_TEMP/transition-meter.sh" {mode} . "$RUNNER_TEMP/route-build"' in step['run']
    script = pinned_transition_script()
    assert 'git -C "$checkout" archive "$METER_REV" web/scripts' in script
    assert script.count('node "$meter"') == 3


def check_meter_dependencies():
    script = pinned_transition_script()
    assert 'web/package.json web/package-lock.json' in script
    assert 'node --test "$scratch/web/scripts/research-route-meter.test.mjs"' in script
    assert 'npm ci --prefix "$scratch/web"' in script


check_transition_meter()
check_meter_dependencies()
catalog_checkout = next(step for step in research['jobs']['catalog']['steps'] if step.get('uses', '').startswith('actions/checkout@'))
assert catalog_checkout['with']['fetch-depth'] == 0, 'the catalog job reads the pinned METER_REV with git show'
assert measured and all('if' not in step for step in measured)
for step in measured:
    for invocation in re.findall(r'\bnode\s+([^\s]*check-research-route-size\.mjs)\b', step['run']):
        if invocation == 'scripts/check-research-route-size.mjs':
            assert 'cd route-main/web && node ' + invocation in step['run']
        else:
            assert invocation == '.route-base/check-research-route-size.mjs'
assert measured[0]['env']['RESEARCH_ISOLATION'] == '${{ steps.scope.outputs.research }}'
assert not any(line.strip().startswith('cp ') for line in measured[0]['run'].splitlines())
assert '.github/scripts/route-size-from-base.sh route-main .' in measured[0]['run']
assert 'node .route-base/check-research-route-size.mjs' in measured[0]['run']
assert 'product-route-growth-budgets.json' not in measured[0]['run']
assert 'force_routes' not in jobs['research'].get('with', {})
assert 'FORCE_ROUTES' not in scope['env']
triggers = research.get('on', research.get(True))
assert set(triggers['pull_request']['paths']) == {
    'research/**', 'web/src/components/research/**', '.github/workflows/research.yml'}
for name, job in research['jobs'].items():
    if name != 'catalog-online':
        assert "github.workflow != 'Research' || github.event_name == 'schedule'" in job['if'], name
script = jobs['ci-ok']['steps'][0]['run']
for result, expected in [('success', 0), ('skipped', 0), ('failure', 1), ('cancelled', 1)]:
    run = subprocess.run(['sh', '-c', script], env={'RESULTS': f'success skipped {result}'}, capture_output=True)
    assert run.returncode == expected, (result, run.stdout)
print('ok required research CI propagates failures and accepts skipped jobs')

koiter = research["jobs"]["koiter"]
assert koiter["runs-on"].endswith("|| 'ubuntu-24.04' }}") and koiter["if"] == "${{ !inputs.route_only && (github.workflow != 'Research' || github.event_name == 'schedule') }}"
assert any("cargo test --release --locked" in step.get("run", "") for step in koiter["steps"])
for job, evidence in {'engine-benchmarks': ['research/benchmarks/cqc-1981/VALIDATION.json', 'research/benchmarks/newmark-1959/VALIDATION.json'],
                      'koiter': ['VALIDATION.json', 'reference-results/published_comparison.json']}.items():
    commands = [line.strip() for step in research["jobs"][job]["steps"] for line in step.get("run", "").splitlines()]
    for path in evidence:
        copied = next(i for i, c in enumerate(commands) if f"cp {path} " in c)
        writer = 'cargo test' if job == 'koiter' else ('cqc' if '/cqc-' in path else 'newmark')
        regenerated = next(i for i, c in enumerate(commands) if 'cargo test' in c and writer in c and (job != 'koiter' or i > copied))
        compared = next(i for i, c in enumerate(commands) if "compare_evidence.py" in c and f" {path}" in c)
        assert copied < regenerated < compared, (job, path, copied, regenerated, compared)

assert set(triggers['pull_request']['paths']) == {'research/**', 'web/src/components/research/**', '.github/workflows/research.yml'}
for caller, event, route_only, expected in [
    ('Research', 'pull_request', False, {'catalog-online'}),
    ('CI', 'pull_request', False, set(research['jobs']) - {'catalog-online'}),
    ('CI', 'merge_group', False, set(research['jobs']) - {'catalog-online'}),
    ('CI', 'pull_request', True, {'route-size', 'transition-size'}),
    ('Research', 'push', False, {'catalog-online'}),
    ('CI', 'push', False, set(research['jobs']) - {'catalog-online'}),
    ('Research', 'schedule', False, set(research['jobs'])),
]:
    selected = set()
    for name, job in research['jobs'].items():
        condition = job.get('if', 'True').removeprefix('${{').removesuffix('}}').strip()
        condition = condition.replace('github.workflow', repr(caller)).replace('github.event_name', repr(event))
        condition = condition.replace('inputs.route_only', repr(route_only))
        condition = condition.replace('&&', ' and ').replace('||', ' or ')
        condition = re.sub(r'!(?!=)', 'not ', condition)
        if eval(condition, {'__builtins__': {}}, {}):
            selected.add(name)
    assert selected == expected, (caller, event, route_only, selected)
print('ok online audit runs on research PRs without duplicating required jobs')

class EvidenceExportTests(unittest.TestCase):
    def test_cqc_rejects_a_stale_mode_shape(self):
        import json
        import shutil
        command = next(s['run'] for s in research['jobs']['engine-benchmarks']['steps']
                       if 'CQC_VALIDATION_OUT=' in s.get('run', ''))
        for stale in (False, True):
            with self.subTest(stale=stale), tempfile.TemporaryDirectory() as tmp:
                base = pathlib.Path(tmp)
                folder = pathlib.Path('research/benchmarks/cqc-1981')
                replay = folder / 'results/stabileo_results.json'
                (base / replay.parent).mkdir(parents=True)
                validation = folder / 'VALIDATION.json'
                for path in (replay, validation):
                    shutil.copy(root / path, base / path)
                (base / 'research/tools').symlink_to(root / 'research/tools')
                runner = base / 'nix'
                runner.write_text('#!/bin/sh\ncp "$ORIGINAL/VALIDATION.json" "$CQC_VALIDATION_OUT"\n'
                                  'if test -n "$CQC_REPLAY_OUTPUT"; then cp "$ORIGINAL/results/stabileo_results.json" "$CQC_REPLAY_OUTPUT"; fi\n')
                runner.chmod(0o755)
                if stale:
                    stored = json.loads((base / replay).read_text())
                    stored['results']['modal']['modes'][0]['displacements'][-1]['ux'] += 1
                    (base / replay).write_text(json.dumps(stored))
                attempt = subprocess.run(['bash', '-ec', command], cwd=base, capture_output=True,
                                         env={**os.environ, 'RUNNER_TEMP': tmp, 'ORIGINAL': str(root / folder),
                                              'PATH': tmp + ':' + os.environ['PATH']})
                self.assertEqual(attempt.returncode == 0, not stale, attempt.stderr)

    def test_native_assertion_steps_detect_missing_tests(self):
        cases = {
            'Plastic collapse native assertions': ['plastic_collapse_benchmark::portal_combined_mechanism'],
            'Mattiasson elliptic-integral accuracy and mesh refinement': [
                'research_benchmarks::mattiasson_' + name for name in ['1', '2', '5', '10', 'original_area_extensible', 'load_step_independence']
            ],
        }
        steps = research['jobs']['engine-benchmarks']['steps']
        for name, names in cases.items():
            command = next(s['run'] for s in steps if s.get('name') == name)
            with tempfile.TemporaryDirectory() as tmp:
                for missing in [None, *names]:
                    with self.subTest(name=name, missing=missing):
                        lines = ['test ' + n + ' ... ok' for n in names if n != missing]
                        runner = pathlib.Path(tmp) / 'nix'
                        runner.write_text("#!/bin/sh\ncat <<'OUTPUT'\n" + '\n'.join(lines) + '\nOUTPUT\n')
                        runner.chmod(0o755)
                        run = subprocess.run(['bash', '-eo', 'pipefail', '-c', command], capture_output=True,
                                             env={**os.environ, 'RUNNER_TEMP': tmp, 'PATH': tmp + ':' + os.environ['PATH']})
                        self.assertEqual(run.returncode == 0, missing is None)

    def test_documented_cqc_reproduction_requires_both_fresh_outputs(self):
        import shutil
        study = pathlib.Path('research/benchmarks/cqc-1981')
        readme = (root / study / 'README.md').read_text()
        command = readme.split('## Reproduce', 1)[1].split('```sh\n', 1)[1].split('```', 1)[0]
        for omitted in ['', 'validation', 'replay']:
            with self.subTest(omitted=omitted), tempfile.TemporaryDirectory() as tmp:
                base = pathlib.Path(tmp)
                shutil.copytree(root / study, base / study)
                (base / 'research/tools').symlink_to(root / 'research/tools')
                (base / 'engine').symlink_to(root / 'engine')
                stub = base / 'make'
                stub.write_text('#!/bin/sh\nset -eu\n'
                                'if test -n "${CQC_VALIDATION_OUT:-}" && test "$OMITTED" != validation; then cp "$SOURCE/VALIDATION.json" "$CQC_VALIDATION_OUT"; fi\n'
                                'if test -n "${CQC_REPLAY_OUTPUT:-}" && test "$OMITTED" != replay; then cp "$SOURCE/results/stabileo_results.json" "$CQC_REPLAY_OUTPUT"; fi\n')
                stub.chmod(0o755)
                (base / 'nix').symlink_to(stub)
                result = subprocess.run(['bash', '-c', command], cwd=base, capture_output=True,
                                        env={**os.environ, 'PATH': tmp + ':' + os.environ['PATH'], 'TMPDIR': tmp,
                                             'SOURCE': str(root / study), 'OMITTED': omitted})
                self.assertEqual(result.returncode == 0, omitted == '', result.stderr)

    def test_omitted_export_probe_observes_an_intervening_stale_restore(self):
        from unittest.mock import patch
        command = next(step for step in research['jobs']['engine-benchmarks']['steps']
                       if step.get('name', '').startswith('CQC 1981 production modal'))
        amended = command['run'].replace('          ', '').splitlines()
        exporter = next(i for i, line in enumerate(amended) if 'CQC_VALIDATION_OUT=' in line)
        amended.insert(exporter + 1, 'cp "$RUNNER_TEMP/cqc-committed.json" research/benchmarks/cqc-1981/VALIDATION.json')
        probe = type(self)('test_missing_export_cannot_certify_committed_results')
        with patch.dict(command, run='\n'.join(amended)):
            verdict = probe.run()
        self.assertTrue(verdict.failures, 'a stale restore went undetected by the omitted-export probe')

    def test_missing_export_cannot_certify_committed_results(self):
        import shutil
        for name in ('cqc-1981', 'newmark-1959', 'ferrari-sigmund-2025'):
            koiter = name == 'ferrari-sigmund-2025'
            folder = pathlib.Path('research', 'stability' if koiter else 'benchmarks', name)
            outputs = ['VALIDATION.json']
            if koiter:
                outputs.append('reference-results/published_comparison.json')
                steps = research['jobs']['koiter']['steps']
                first = next(i for i, s in enumerate(steps) if s.get('name') == 'Keep the committed evidence for comparison')
                steps = steps[first:]
            else:
                prefix = name.split('-')[0].upper()
                steps = [next(s for s in research['jobs']['engine-benchmarks']['steps'] if prefix + '_VALIDATION_OUT=' in s.get('run', ''))]
                if prefix == 'CQC':
                    outputs.append('results/stabileo_results.json')
            for omitted in [None, *outputs]:
                with self.subTest(name=name, omitted=omitted), tempfile.TemporaryDirectory() as tmp:
                    base = pathlib.Path(tmp)
                    study = base / folder
                    study.mkdir(parents=True)
                    for output in outputs:
                        target = study / output
                        target.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(root / folder / output, target)
                    (base / 'research/tools').symlink_to(root / 'research/tools')
                    executable = base / ('cargo' if koiter else 'nix')
                    stub = ['#!/bin/sh', 'set -eu']
                    if koiter:
                        stub.append('test "${UPDATE_FERRARI:-}" = 1 || exit 0')
                    for output in outputs:
                        dest = output if koiter else ('$CQC_REPLAY_OUTPUT' if output.startswith('results/') else '$' + prefix + '_VALIDATION_OUT')
                        stub.append(f'if test "$OMITTED" != "{output}"; then cp "$SOURCE/{output}" "{dest}"; fi')
                    executable.write_text('\n'.join(stub) + '\n')
                    executable.chmod(0o755)
                    env = {**os.environ, 'SOURCE': str(root / folder), 'OMITTED': omitted or '',
                           'RUNNER_TEMP': tmp, 'GITHUB_WORKSPACE': tmp, 'PATH': tmp + ':' + os.environ['PATH']}
                    for step in steps:
                        attempt = subprocess.run(['bash', '-eo', 'pipefail', '-c', step['run']], cwd=study if koiter else base,
                                                 capture_output=True, env={**env, **step.get('env', {})})
                        if attempt.returncode:
                            break
                    self.assertEqual(attempt.returncode == 0, omitted is None, attempt.stderr)


class ResearchCacheTests(unittest.TestCase):
    def test_registered_bundles_and_cache_invalidation(self):
        steps = jobs['research-wasm']['steps']
        caches = {step['id'].removeprefix('research-'): step for step in steps if step.get('id', '').startswith('research-')}
        assert set(caches) == {'shauer-2025', 'andreassen-2011', 'biggins-2026', 'grossman-2026', 'pastrana-2026', 'fairclough-2026', 'gay-neto-2014', 'feher-sipos-varkonyi-2026', 'heyman-1966', 'vella-2024'}, sorted(caches)
        for name, cache in caches.items():
            assert cache['with']['path'] == f'web/public/research-wasm/{name}', name
        build = next(step for step in steps if step.get('name') == 'Build research WASM (cache misses, in parallel)')
        assert 'if' not in build and build['id'] == 'build-research'
        assert build['timeout-minutes'] + 10 <= jobs['research-wasm']['timeout-minutes'], 'the build step must stop early enough for the saves to run'
        host = next(step for step in steps if step.get('id') == 'host-cache')
        assert build['run'] == '.github/scripts/build-research-wasm.sh ${{ steps.host-cache.outputs.build }}', build['run']
        assert steps.index(host) < steps.index(build) and host['run'] == '.github/scripts/research-host-cache.sh restore'
        assert re.findall(r"([\w-]+)=\$\{\{ \(steps\.research-([\w-]+)\.outputs\.cache-hit == 'true' \|\| steps\.retry-([\w-]+)\.outputs\.cache-hit == 'true'\) && 'hit'", host['env']['BUNDLES']) == [(name, name, name) for name in caches], host['env']['BUNDLES']
        listed = subprocess.run(['.github/scripts/build-research-wasm.sh', '--list'], capture_output=True, text=True, check=True).stdout.split('\n')
        assert sorted(line.split()[0] for line in listed if line) == sorted(caches)
        for name, cache in caches.items():
            retry = next(step for step in steps if step.get('id') == f'retry-{name}')
            assert retry['if'] == f"steps.research-{name}.outputs.cache-hit != 'true'" and retry['with'] == cache['with'], name
            saves = [step for step in steps if step.get('name') == f'Save research compiled assets ({name})']
            assert len(saves) == 1 and saves[0]['if'] == f"always() && steps.build-research.outputs.{name} == 'ok'", name
            assert saves[0]['with']['path'] == cache['with']['path'], name
            assert saves[0]['with']['key'] == f"${{{{ steps.research-{name}.outputs.cache-primary-key || steps.retry-{name}.outputs.cache-primary-key }}}}", name
            assert steps.index(build) < steps.index(saves[0]), name
            for step in (cache, retry):
                assert step['uses'].startswith('actions/cache/restore@') and step.get('continue-on-error') is True, name
            assert saves[0]['uses'].startswith('actions/cache/save@') and saves[0].get('continue-on-error') is True, name
        print('ok each research bundle is cached on its own, rebuilt only on its own miss, and saved as soon as the parallel build finishes it')

        def patterns_of(cache):
            return re.findall(r"'([^']+)'", re.search(r'hashFiles\((.*?)\)', cache['with']['key']).group(1))

        with tempfile.TemporaryDirectory() as directory:
            checkout = pathlib.Path(directory)
            def cache_digest(patterns):
                files = set()
                for glob in patterns:
                    matched = checkout.glob(glob + '/*' if glob.endswith('/**') else glob)
                    files.update(path for path in matched if path.is_file())
                return hashlib.sha256(b''.join(hashlib.sha256(path.read_bytes()).digest() for path in sorted(files))).hexdigest()

            def invalidated(path):
                path.parent.mkdir(parents=True, exist_ok=True)
                before = {name: cache_digest(patterns_of(cache)) for name, cache in caches.items()}
                path.write_text('changed input')
                after = {name: cache_digest(patterns_of(cache)) for name, cache in caches.items()}
                path.unlink()
                assert {name: cache_digest(patterns_of(cache)) for name, cache in caches.items()} == before, path
                return {name for name in caches if after[name] != before[name]}

            engine = set(caches)
            for relative in ['engine/src/lib.rs', 'engine/Cargo.toml', 'engine/build.rs', 'engine/.cargo/config.toml']:
                assert invalidated(checkout / relative) == engine, relative
            for crate in ['research/fracture/shauer-2025', 'research/optimization/andreassen-2011', 'research/mechanics/biggins-2026',
                          'research/metamaterials/grossman-2026', 'research/form-finding/pastrana-2026', 'research/optimisation/fairclough-2026',
                          'research/stability/feher-sipos-varkonyi-2026']:
                assert 'dedaliano-engine' in pathlib.Path(crate, 'Cargo.toml').read_text(), crate
            for relative in ['flake.lock', 'Cargo.lock', 'rust-toolchain.toml', 'research/tools/asset_identity.py']:
                assert invalidated(checkout / relative) == set(caches), relative
            assert invalidated(checkout / 'research/fracture/shauer-2025/wasm/trim_exports.py') == {'shauer-2025', 'biggins-2026'}
            for name, crate in [('shauer-2025', 'research/fracture/shauer-2025'), ('grossman-2026', 'research/metamaterials/grossman-2026'),
                                ('andreassen-2011', 'research/optimization/andreassen-2011'), ('pastrana-2026', 'research/form-finding/pastrana-2026'),
                                ('biggins-2026', 'research/mechanics/biggins-2026'), ('fairclough-2026', 'research/optimisation/fairclough-2026'),
                                ('feher-sipos-varkonyi-2026', 'research/stability/feher-sipos-varkonyi-2026'),
                                ('heyman-1966', 'research/mechanics/heyman-1966'),
                                ('vella-2024', 'research/mechanics/vella-2024')]:
                for relative in ['src/lib.rs', 'Cargo.toml', 'Cargo.lock', 'build.sh', 'build.rs', 'wasm/build.rs', 'build/linker.ld', 'wasm/build/memory-limits.json', '.cargo/config.toml', 'wasm/build.sh']:
                    assert invalidated(checkout / crate / relative) == {name}, (crate, relative)
        print('ok research caches invalidate for their own inputs, and every engine change for all of them')



class TransitionMeterTest(unittest.TestCase):
    def test_transition_evaluates_base_in_a_separate_job(self):
        job = research['jobs']['transition-size']
        self.assertEqual(job['runs-on'], 'ubuntu-24.04')
        self.assertEqual(job['needs'], 'route-size')
        self.assertTrue(any('download-artifact@' in step.get('uses', '') for step in job['steps']))
        self.assertTrue(any('git show HEAD:web/scripts/check-research-route-size.mjs' in step.get('run', '') for step in job['steps']))

    def test_partitioned_base_without_pr_revision(self):
        job = research['jobs']['transition-size']
        step = next(s for s in job['steps'] if s.get('id') == 'base')
        with tempfile.TemporaryDirectory() as scratch:
            work = pathlib.Path(scratch)
            scripts = work / 'web/scripts'
            scripts.mkdir(parents=True)
            meter = scripts / 'check-research-route-size.mjs'
            git(work, 'init', '-q')
            commit(work, [meter], 'version: 3, routes: measured')
            meter.write_text('')
            output = work / 'output'
            output.touch()
            env = {**os.environ, 'RUNNER_TEMP': scratch, 'GITHUB_OUTPUT': str(output), 'CANDIDATE': 'missing'}
            result = subprocess.run(['bash', '-eu', '-c', step['run']], cwd=work, env=env)
            self.assertEqual(result.returncode, 0)
            self.assertEqual(output.read_text(), '')
            commit(work, [meter], 'legacy')
            meter.write_text('version: 3, routes: measured')
            result = subprocess.run(['bash', '-eu', '-c', step['run']], cwd=work, env=env, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(output.read_text(), 'transition=true\n')

    def test_candidate_cannot_update_the_baseline(self):
        step = next(s for s in research['jobs']['transition-size']['steps'] if 'METER_REV' in s.get('env', {}))
        runner = subprocess.check_output(['git', 'show', step['env']['METER_REV'] + ':.github/scripts/check-initial-locale-budget.sh'], cwd=root, text=True)
        with tempfile.TemporaryDirectory() as scratch:
            work = pathlib.Path(scratch)
            base = work / 'base'
            candidate = work / 'candidate'
            for checkout in [base, candidate]:
                (checkout / 'web/scripts').mkdir(parents=True)
            (base / 'web/scripts/check-research-route-size.mjs').write_text('')
            (base / 'web/size').write_text('100')
            scripts = candidate / 'web/scripts'
            (scripts / 'check-research-route-size.mjs').write_text("""
import { readFileSync, writeFileSync } from 'node:fs';
const baseline = process.argv[process.argv.indexOf('--baseline') + 1];
const artifact = process.argv.includes('--from-artifact') ? process.argv[process.argv.indexOf('--from-artifact') + 1] : '.';
const size = Number(readFileSync(artifact + '/size'));
if (process.argv.includes('--update')) writeFileSync(baseline, String(size));
else {
  const before = readFileSync(baseline, 'utf8');
  writeFileSync(artifact + '/observed-baseline', before);
  if (size > Number(before)) process.exitCode = 1;
}
""")
            (scripts / 'research-route-meter.test.mjs').write_text('')
            (candidate / 'web/src').mkdir()
            (candidate / 'web/src/fixture.js').touch()
            for name in ['package.json', 'package-lock.json']:
                (candidate / 'web' / name).write_text('{}')
            retry = candidate / '.github/scripts/retry-infra.sh'
            retry.parent.mkdir(parents=True)
            retry.write_text('#!/bin/sh\nexit 0\n')
            retry.chmod(0o755)
            subprocess.run(['git', 'init', '-q'], cwd=candidate, check=True)
            subprocess.run(['git', 'add', '.'], cwd=candidate, check=True)
            tree = subprocess.check_output(['git', 'write-tree'], cwd=candidate, text=True).strip()
            (scripts / 'check-research-route-size.mjs').write_text('process.exitCode = 0')
            subprocess.run(['git', 'init', '-q', '--shared', str(base)], check=True)
            alternates = base / '.git/objects/info/alternates'
            alternates.write_text(str(candidate / '.git/objects') + '\n')
            for size, status in [('1000', 1), ('100', 0)]:
                (candidate / 'web/size').write_text(size)
                result = subprocess.run(['bash', '-c', runner, 'runner', 'verify', str(base), str(candidate / 'web')],
                                        env={**os.environ, 'METER_REV': tree})
                self.assertEqual(result.returncode, status)
                self.assertEqual((candidate / 'web/observed-baseline').read_text(), '100')


if __name__ == '__main__':
    unittest.main()
