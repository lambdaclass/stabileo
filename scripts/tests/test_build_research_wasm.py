import importlib.util
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import time
import types
import unittest
from concurrent.futures import ThreadPoolExecutor

try:
    import yaml
except ImportError:
    yaml = None

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRIPT = ROOT / '.github/scripts/build-research-wasm.sh'
PARITY = importlib.util.spec_from_file_location('production_parity', ROOT / 'scripts/check-production-parity.py')
parity = importlib.util.module_from_spec(PARITY)
PARITY.loader.exec_module(parity)
ALL = ['shauer-2025', 'andreassen-2011', 'biggins-2026', 'grossman-2026', 'pastrana-2026', 'fairclough-2026']
LOSE_PID_STATUS = ('() { if [[ $0 == */build-research-wasm.sh ]] && (( $# == 1 )) && [[ $1 =~ ^[0-9]+$ ]]; then builtin wait "$1" 2>/dev/null; '
                   'echo "wait $1" >> "$WAIT_STUB_RECORD"; return 127; fi; builtin wait "$@"; }')


def step_env(workflow, step_id):
    live = [line for line in workflow.splitlines() if line.strip() and not line.lstrip().startswith('#')]
    indent = lambda line: len(line) - len(line.lstrip())
    position = next(n for n, line in enumerate(live) if line.strip().removeprefix('- ') == f'id: {step_id}')
    while not live[position].lstrip().startswith('- '):
        position -= 1
    keys = indent(live[position]) + 2
    env, inside = {}, False
    for line in live[position + 1:]:
        if indent(line) < keys:
            break
        if indent(line) == keys:
            inside = line.strip() == 'env:'
        elif inside:
            key, value = line.strip().split(':', 1)
            value = value.strip()
            if len(value) > 1 and value[0] == value[-1] == "'":
                value = value[1:-1].replace("''", "'")
            env[key] = value
    return env


class BuildResearchWasm(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stub_root = tempfile.mkdtemp()
        retry = pathlib.Path(cls.stub_root) / '.github/scripts/retry-infra.sh'
        retry.parent.mkdir(parents=True)
        retry.write_text('#!/usr/bin/env bash\nexec "$@"\n')
        retry.chmod(0o755)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.stub_root)

    def run_script(self, bundles, **options):
        run = self.launch(bundles, **options)
        self.outputs, self.waits, self.moves, self.parent_cargo_jobs = run.outputs, run.waits, run.moves, run.parent_cargo_jobs
        return run.result, run.record

    def concurrently(self, calls):
        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            return list(pool.map(lambda call: self.launch(**call), calls))

    def launch(self, bundles, fail=(), target=None, jobs=None, cargo_jobs=None, binaryen_cores=None, seconds=0, nproc=None, first_fails_late=False, lose_pid_status=False, fail_status_write=False, corrupt_status=None, overlap=False, real_fetch=False, fail_fetch=None):
        with tempfile.TemporaryDirectory() as directory:
            record = pathlib.Path(directory) / 'record'
            fake = pathlib.Path(directory) / 'fake'
            first = pathlib.Path(directory) / 'first'
            started = pathlib.Path(directory) / 'started'
            ended = pathlib.Path(directory) / 'ended'
            started.mkdir()
            ended.mkdir()
            late = f'mkdir {first} 2>/dev/null && {{ sleep 1; echo "end $(date +%s.%N) $1" >> {record}; echo "boom late"; exit 1; }}' if first_fails_late else ''
            total = len(set(bundles))
            wait = f'''key=$(tr / _ <<< "$1")
touch {started}/$key
for _ in $(seq 600); do
  begun=$(ls {started} | wc -l)
  running=$(( begun - $(ls {ended} | wc -l) ))
  (( running >= 2 || (begun == {total} && running == 1) )) && break
  sleep 0.05
done''' if overlap else f'sleep {seconds}'
            finish = f'touch {ended}/$key' if overlap else ''
            fetch_failure = f'[[ $* == *{fail_fetch}* ]] && {{ echo "fetch failed"; exit 1; }};' if fail_fetch else ''
            fake.write_text(f'''#!/usr/bin/env bash
if [[ $1 == cargo ]]; then echo "fetch $*" >> {record}; {fetch_failure} exit 0; fi
shift
target=
jobs=${{CARGO_BUILD_JOBS-none}}
binaryen=${{BINARYEN_CORES-none}}
while [[ $1 == *=* ]]; do [[ $1 == CARGO_TARGET_DIR=* ]] && target=${{1#*=}}; [[ $1 == CARGO_BUILD_JOBS=* ]] && jobs=${{1#*=}}; [[ $1 == BINARYEN_CORES=* ]] && binaryen=${{1#*=}}; shift; done
jobs=${{jobs:-empty}}
binaryen=${{binaryen:-empty}}
echo "build $(date +%s.%N) $1 $target" >> {record}
echo "jobs $1 $jobs" >> {record}
echo "binaryen $1 $binaryen" >> {record}
{late}
{wait}
echo "end $(date +%s.%N) $1" >> {record}
{finish}
for f in {' '.join(fail)}; do [[ $1 == *$f* ]] && {{ echo "boom $f"; exit 1; }}; done
echo "built $1"
''')
            fake.chmod(0o755)
            outputs = pathlib.Path(directory) / 'outputs'
            env = {**os.environ, 'BUILD_PREFIX': str(fake), 'RETRY_INFRA_DELAY_SECONDS': '0', 'GITHUB_OUTPUT': str(outputs)}
            if nproc is not None:
                stubs = pathlib.Path(directory) / 'bin'
                stubs.mkdir()
                (stubs / 'nproc').write_text(f'#!/usr/bin/env bash\necho {nproc}\n')
                (stubs / 'nproc').chmod(0o755)
                env['PATH'] = f'{stubs}:{env["PATH"]}'
            moves = pathlib.Path(directory) / 'moves'
            if fail_status_write:
                stubs = pathlib.Path(directory) / 'mv-stub'
                stubs.mkdir()
                (stubs / 'mv').write_text(f'#!/usr/bin/env bash\n[[ ${{@: -1}} == *.status ]] && {{ echo "mv ${{@: -1}}" >> {moves}; exit 1; }}\nexec {shutil.which("mv")} "$@"\n')
                (stubs / 'mv').chmod(0o755)
                env['PATH'] = f'{stubs}:{env["PATH"]}'
            if corrupt_status:
                stubs = pathlib.Path(directory) / 'corrupt-stub'
                stubs.mkdir()
                corrupt = {'directory': 'mkdir "${@: -1}"', 'garbled': 'echo "0x" > "${@: -1}"'}[corrupt_status]
                (stubs / 'mv').write_text(f'#!/usr/bin/env bash\n[[ ${{@: -1}} == *.status ]] && {{ echo "mv ${{@: -1}}" >> {moves}; {corrupt}; exit 0; }}\nexec {shutil.which("mv")} "$@"\n')
                (stubs / 'mv').chmod(0o755)
                env['PATH'] = f'{stubs}:{env["PATH"]}'
            waits = pathlib.Path(directory) / 'waits'
            if lose_pid_status:
                env['BASH_FUNC_wait%%'] = LOSE_PID_STATUS
                env['WAIT_STUB_RECORD'] = str(waits)
            for name in ('CARGO_TARGET_DIR', 'RESEARCH_BUILD_JOBS', 'CARGO_BUILD_JOBS', 'BINARYEN_CORES'):
                env.pop(name, None)
            if target:
                env['CARGO_TARGET_DIR'] = target
            if jobs is not None:
                env['RESEARCH_BUILD_JOBS'] = jobs
            if cargo_jobs is not None:
                env['CARGO_BUILD_JOBS'] = cargo_jobs
            if binaryen_cores is not None:
                env['BINARYEN_CORES'] = binaryen_cores
            result = subprocess.run([str(SCRIPT), *bundles], cwd=ROOT if real_fetch else self.stub_root, env=env, capture_output=True, text=True)
            lines = lambda path: path.read_text().splitlines() if path.exists() else []
            return types.SimpleNamespace(result=result, record=lines(record), outputs=lines(outputs), waits=lines(waits), moves=lines(moves),
                                         parent_cargo_jobs=env.get('CARGO_BUILD_JOBS'))

    def test_ci_registers_every_research_bundle_built_by_make(self):
        makefile = (ROOT / 'Makefile').read_text().split('\nresearch.wasm:', 1)[1].split('\n\n', 1)[0]
        expected = set(re.findall(r'\$\(NIX_RUN\) (research/\S+/build.sh)', makefile))
        listed = subprocess.run([str(SCRIPT), '--list'], cwd=ROOT, capture_output=True, text=True, check=True)
        self.assertTrue(expected)
        self.assertEqual({line.split()[1] for line in listed.stdout.splitlines()}, expected)

    def test_ci_restores_and_publishes_every_research_bundle_built_by_make(self):
        makefile = (ROOT / 'Makefile').read_text().split('\nresearch.wasm:', 1)[1].split('\n\n', 1)[0]
        scripts = re.findall(r'\$\(NIX_RUN\) (research/\S+/build.sh)', makefile)
        expected = {next(part for part in reversed(pathlib.Path(script).parts[:-1]) if part != 'wasm') for script in scripts}
        job = (ROOT / '.github/workflows/ci.yml').read_text().split('\n  research-wasm:', 1)[1].split('\n  site-e2e:', 1)[0]
        self.assertTrue(expected)
        self.assertEqual(set(re.findall(r'id: research-([a-z0-9-]+)', job)), expected)
        restore = job.split('id: host-cache', 1)[1].split('run:', 1)[0]
        save = job.split("Save research compiled assets (this host's cache)", 1)[1].split('run:', 1)[0]
        for name in expected:
            self.assertIn(f'{name}=${{{{ (steps.research-{name}.outputs.cache-hit', restore)
            self.assertIn(f'{name}=${{{{ steps.build-research.outputs.{name}', save)
            self.assertIn(f'Save research compiled assets ({name})', job)

    def run_barrier(self, jobs):
        with tempfile.TemporaryDirectory() as directory:
            record = pathlib.Path(directory) / 'record'
            started = pathlib.Path(directory) / 'started'
            started.mkdir()
            fake = pathlib.Path(directory) / 'fake'
            fake.write_text(f'''#!/usr/bin/env bash
[[ $1 == cargo ]] && exit 0
shift
while [[ $1 == *=* ]]; do shift; done
name=${{1%/build.sh}}
name=${{name%/wasm}}
name=${{name##*/}}
touch {started}/$name
for _ in $(seq 600); do
  (( $(ls {started} | wc -l) >= {len(ALL)} )) && {{ echo "met $name" >> {record}; exit 0; }}
  [[ -e {directory}/gave-up ]] && break
  sleep 0.1
done
touch {directory}/gave-up
echo "serialized $name" >> {record}
exit 1
''')
            fake.chmod(0o755)
            outputs = pathlib.Path(directory) / 'outputs'
            env = {**os.environ, 'BUILD_PREFIX': str(fake), 'RETRY_INFRA_DELAY_SECONDS': '0', 'GITHUB_OUTPUT': str(outputs)}
            for name in ('CARGO_TARGET_DIR', 'RESEARCH_BUILD_JOBS', 'CARGO_BUILD_JOBS'):
                env.pop(name, None)
            if jobs is not None:
                env['RESEARCH_BUILD_JOBS'] = jobs
            result = subprocess.run([str(SCRIPT), *ALL], cwd=self.stub_root, env=env, capture_output=True, text=True)
            lines = record.read_text().splitlines() if record.exists() else []
            self.assertEqual(sorted(lines), sorted(f'met {name}' for name in ALL), (jobs, lines))
            self.assertEqual(result.returncode, 0, (jobs, result.stdout + result.stderr))
            self.assertEqual([line for line in self.groups(result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} (ok)' for name in ALL], jobs)
            self.assertEqual(sorted(outputs.read_text().splitlines()), sorted(f'{name}=ok' for name in ALL), jobs)

    def test_every_bundle_builds_at_once(self):
        self.run_barrier(None)

    def peak(self, record):
        events = sorted([(float(line.split()[1]), 1) for line in record if line.startswith('build ')]
                        + [(float(line.split()[1]), -1) for line in record if line.startswith('end ')])
        running = peak = 0
        for _, change in events:
            running += change
            peak = max(peak, running)
        return peak

    def groups(self, stdout):
        return [line for line in stdout.splitlines() if line.startswith('::')]

    def test_a_bound_never_runs_more_bundles_than_it_allows_and_builds_every_one(self):
        result, record = self.run_script(ALL, jobs='2', overlap=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.peak(record), 2)
        self.assertEqual(sorted(line.split()[2] for line in record if line.startswith('build ')),
                         sorted(f'research/{part}/build.sh' for part in [
                             'fracture/shauer-2025/wasm', 'optimization/andreassen-2011/wasm', 'mechanics/biggins-2026',
                             'metamaterials/grossman-2026/wasm', 'form-finding/pastrana-2026/wasm', 'optimisation/fairclough-2026/wasm']))
        self.assertEqual(sorted(self.outputs), sorted(f'{name}=ok' for name in ALL))

    def test_a_bound_of_one_builds_strictly_one_at_a_time(self):
        result, record = self.run_script(ALL[:3], jobs='1', seconds=1)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(self.peak(record), 1)
        self.assertEqual(len([line for line in record if line.startswith('build ')]), 3)

    def test_a_bound_keeps_the_log_groups_and_outputs_of_the_unbounded_build(self):
        unbounded, _ = self.run_script(ALL, fail=['biggins-2026'], overlap=True)
        unbounded_outputs = sorted(self.outputs)
        bounded, _ = self.run_script(ALL, fail=['biggins-2026'], jobs='2', overlap=True)
        self.assertEqual(bounded.returncode, unbounded.returncode)
        self.assertEqual(bounded.returncode, 1)
        self.assertEqual(self.groups(bounded.stdout), self.groups(unbounded.stdout))
        self.assertEqual(bounded.stdout, unbounded.stdout)
        self.assertEqual(sorted(self.outputs), unbounded_outputs)
        self.assertEqual([line for line in self.groups(bounded.stdout) if line.startswith('::group::')],
                         [f'::group::{name} ({"FAILED" if name == "biggins-2026" else "ok"})' for name in ALL])

    def test_a_bounded_build_with_a_failed_bundle_fails_the_step_and_still_builds_the_rest(self):
        result, record = self.run_script(ALL, fail=['shauer-2025'], jobs='2', overlap=True)
        self.assertEqual(result.returncode, 1)
        self.assertIn('::group::shauer-2025 (FAILED)', result.stdout)
        self.assertIn('boom shauer-2025', result.stdout)
        self.assertIn('::error title=Research WASM::shauer-2025 failed to build', result.stdout)
        self.assertEqual(len([line for line in record if line.startswith('build ')]), len(ALL))
        self.assertEqual(sorted(self.outputs), sorted(f'{name}=ok' for name in ALL if name != 'shauer-2025'))

    def test_a_bound_queues_the_slowest_bundles_first_in_the_parity_order(self):
        listed = subprocess.run([str(SCRIPT), '--list'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        names = [line.split()[0] for line in listed.splitlines()]
        self.assertNotEqual(names[:3], list(parity.RESEARCH_SLOW_FIRST))
        result, record = self.run_script(names, jobs='1')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        paths = {line.split()[0]: line.split()[1] for line in listed.splitlines()}
        started = [line.split()[2] for line in record if line.startswith('build ')]
        self.assertEqual(started, [paths[name] for name in parity.research_bundles(listed)])

    def test_a_bound_splits_cargo_and_binaryen_budgets_across_the_bundles(self):
        nproc_cases = (('8', '2', '4'), ('8', '3', '2'), ('1', '2', '1'), ('4', '64', '1'), ('4', '1', '4'))
        env_cases = (
            # (nproc, jobs, cargo_jobs, binaryen_cores, expected_cargo, expected_binaryen)
            ('64', '2', '4', '4', '2', '2'),
            ('64', '2', '3', '3', '1', '1'),
            ('64', '4', '4', '4', '1', '1'),
            ('64', '2', '1', '1', '1', '1'),
            ('8', '2', '6', None, '3', '4'),
        )
        runs = self.concurrently(
            [dict(bundles=ALL[:2], jobs=jobs, nproc=nproc) for nproc, jobs, _ in nproc_cases]
            + [dict(bundles=ALL[:2], jobs=jobs, cargo_jobs=cj, binaryen_cores=bc, nproc=nproc)
               for nproc, jobs, cj, bc, _, _ in env_cases]
        )
        for (nproc, jobs, expected), run in zip(nproc_cases, runs[:len(nproc_cases)]):
            self.assertEqual(run.result.returncode, 0, run.result.stderr)
            self.assertEqual({line.split()[2] for line in run.record if line.startswith('jobs ')}, {expected}, (nproc, jobs))
            self.assertEqual({line.split()[2] for line in run.record if line.startswith('binaryen ')}, {expected}, (nproc, jobs))
        for (nproc, jobs, cj, bc, exp_cargo, exp_bin), run in zip(env_cases, runs[len(nproc_cases):]):
            self.assertEqual(run.result.returncode, 0, run.result.stderr)
            self.assertEqual({line.split()[2] for line in run.record if line.startswith('jobs ')}, {exp_cargo}, (nproc, jobs, cj, bc))
            self.assertEqual({line.split()[2] for line in run.record if line.startswith('binaryen ')}, {exp_bin}, (nproc, jobs, cj, bc))

    def test_an_invalid_cargo_or_binaryen_budget_is_refused_before_anything_builds(self):
        for bad in ('0', '-1', '04', 'four'):
            result, record = self.run_script(['shauer-2025'], jobs='2', cargo_jobs=bad)
            self.assertEqual(result.returncode, 2, bad)
            self.assertIn('CARGO_BUILD_JOBS', result.stderr)
            self.assertEqual(record, [], bad)
            result, record = self.run_script(['shauer-2025'], jobs='2', binaryen_cores=bad)
            self.assertEqual(result.returncode, 2, bad)
            self.assertIn('BINARYEN_CORES', result.stderr)
            self.assertEqual(record, [], bad)

    def test_a_repeated_bundle_is_fetched_and_built_once(self):
        bounds = (None, '1', '2')
        runs = self.concurrently([dict(bundles=['biggins-2026', 'pastrana-2026', 'biggins-2026'], jobs=jobs) for jobs in bounds])
        for jobs, run in zip(bounds, runs):
            self.assertEqual(run.result.returncode, 0, run.result.stdout + run.result.stderr)
            self.assertEqual(len([line for line in run.record if line.startswith('build ') and 'biggins-2026' in line]), 1, jobs)
            self.assertEqual(len([line for line in run.record if line.startswith('fetch ') and 'biggins-2026' in line]), 1, jobs)
            self.assertEqual([line for line in self.groups(run.result.stdout) if line.startswith('::group::')],
                             ['::group::biggins-2026 (ok)', '::group::pastrana-2026 (ok)'], jobs)
            self.assertEqual(sorted(run.outputs), ['biggins-2026=ok', 'pastrana-2026=ok'], jobs)

    def test_a_repeated_failing_bundle_fails_the_step_once(self):
        bounds = (None, '1', '2')
        runs = self.concurrently([dict(bundles=['biggins-2026', 'biggins-2026'], fail=['biggins-2026'], jobs=jobs) for jobs in bounds])
        for jobs, run in zip(bounds, runs):
            self.assertEqual(run.result.returncode, 1, jobs)
            self.assertEqual(self.groups(run.result.stdout), ['::group::biggins-2026 (FAILED)', '::endgroup::',
                                                              '::error title=Research WASM::biggins-2026 failed to build (log above)'], jobs)
            self.assertEqual(run.outputs, [], jobs)

    def test_a_repeated_bundle_whose_build_fails_is_never_hidden_by_a_later_success(self):
        bounds = (None, '2')
        runs = self.concurrently([dict(bundles=['biggins-2026', 'biggins-2026'], jobs=jobs, first_fails_late=True) for jobs in bounds])
        for jobs, run in zip(bounds, runs):
            self.assertEqual(run.result.returncode, 1, (jobs, run.result.stdout))
            self.assertIn('::group::biggins-2026 (FAILED)', run.result.stdout)
            self.assertNotIn('::group::biggins-2026 (ok)', run.result.stdout)
            self.assertEqual(run.outputs, [], jobs)

    def judged_by_build_exit(self, clean=ALL[:3], **options):
        failing = ('grossman-2026', 'fairclough-2026')
        bounds = (None, '1', '2')
        runs = self.concurrently([dict(bundles=ALL, fail=failing, jobs=jobs, **options) for jobs in bounds]
                                 + [dict(bundles=clean, jobs=jobs, **options) for jobs in bounds])
        return failing, list(zip(bounds, runs[:3], runs[3:]))

    def test_builds_that_finish_before_they_are_reaped_keep_their_status(self):
        failing, cases = self.judged_by_build_exit(clean=ALL)
        for jobs, failed, clean in cases:
            self.assertEqual(failed.result.returncode, 1, (jobs, failed.result.stdout + failed.result.stderr))
            self.assertEqual([line for line in self.groups(failed.result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} ({"FAILED" if name in failing else "ok"})' for name in ALL], jobs)
            self.assertEqual(sorted(failed.outputs), sorted(f'{name}=ok' for name in ALL if name not in failing), jobs)
            self.assertEqual(clean.result.returncode, 0, (jobs, clean.result.stdout + clean.result.stderr))
            self.assertEqual(sorted(clean.outputs), sorted(f'{name}=ok' for name in ALL), jobs)

    def test_a_build_whose_pid_wait_loses_its_status_keeps_the_status_it_recorded(self):
        failing, cases = self.judged_by_build_exit(lose_pid_status=True)
        for jobs, failed, clean in cases:
            self.assertEqual(len(failed.waits), len(ALL), (jobs, failed.waits))
            self.assertEqual(len(set(failed.waits)), len(ALL), (jobs, failed.waits))
            self.assertEqual(failed.result.returncode, 1, (jobs, failed.result.stdout + failed.result.stderr))
            self.assertEqual([line for line in self.groups(failed.result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} ({"FAILED" if name in failing else "ok"})' for name in ALL], jobs)
            self.assertEqual(len([line for line in failed.record if line.startswith('build ')]), len(ALL), jobs)
            self.assertEqual(sorted(failed.outputs), sorted(f'{name}=ok' for name in ALL if name not in failing), jobs)
            self.assertEqual(len(clean.waits), 3, (jobs, clean.waits))
            self.assertEqual(clean.result.returncode, 0, (jobs, clean.result.stdout + clean.result.stderr))
            self.assertEqual([line for line in self.groups(clean.result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} (ok)' for name in ALL[:3]], jobs)
            self.assertEqual(sorted(clean.outputs), sorted(f'{name}=ok' for name in ALL[:3]), jobs)

    def test_a_bundle_whose_status_cannot_be_recorded_is_judged_by_its_build_exit(self):
        failing, cases = self.judged_by_build_exit(fail_status_write=True)
        for jobs, failed, clean in cases:
            self.assertEqual(len(set(failed.moves)), len(ALL), (jobs, failed.moves))
            self.assertEqual(failed.result.returncode, 1, (jobs, failed.result.stdout + failed.result.stderr))
            self.assertEqual([line for line in self.groups(failed.result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} ({"FAILED" if name in failing else "ok"})' for name in ALL], jobs)
            self.assertEqual(sorted(failed.outputs), sorted(f'{name}=ok' for name in ALL if name not in failing), jobs)
            self.assertEqual(len(set(clean.moves)), 3, (jobs, clean.moves))
            self.assertEqual(clean.result.returncode, 0, (jobs, clean.result.stdout + clean.result.stderr))
            self.assertEqual(sorted(clean.outputs), sorted(f'{name}=ok' for name in ALL[:3]), jobs)

    def test_a_status_record_that_cannot_be_read_as_a_code_leaves_the_build_exit_in_charge(self):
        for corrupt in ('directory', 'garbled'):
            failing, cases = self.judged_by_build_exit(corrupt_status=corrupt)
            for jobs, failed, clean in cases:
                self.assertEqual(len(set(failed.moves)), len(ALL), (corrupt, jobs, failed.moves))
                self.assertEqual(failed.result.returncode, 1, (corrupt, jobs, failed.result.stdout + failed.result.stderr))
                self.assertEqual([line for line in self.groups(failed.result.stdout) if line.startswith('::group::')],
                                 [f'::group::{name} ({"FAILED" if name in failing else "ok"})' for name in ALL], (corrupt, jobs))
                self.assertEqual(sorted(failed.outputs), sorted(f'{name}=ok' for name in ALL if name not in failing), (corrupt, jobs))
                self.assertEqual(len(set(clean.moves)), 3, (corrupt, jobs, clean.moves))
                self.assertEqual(clean.result.returncode, 0, (corrupt, jobs, clean.result.stdout + clean.result.stderr))
                self.assertEqual([line for line in self.groups(clean.result.stdout) if line.startswith('::group::')],
                                 [f'::group::{name} (ok)' for name in ALL[:3]], (corrupt, jobs))
                self.assertEqual(sorted(clean.outputs), sorted(f'{name}=ok' for name in ALL[:3]), (corrupt, jobs))

    def test_a_bundle_with_neither_a_status_record_nor_a_wait_status_fails_and_is_never_published(self):
        bounds = (None, '1', '2')
        runs = self.concurrently([dict(bundles=ALL[:3], jobs=jobs, fail_status_write=True, lose_pid_status=True) for jobs in bounds])
        for jobs, run in zip(bounds, runs):
            self.assertEqual(len(set(run.moves)), 3, (jobs, run.moves))
            self.assertEqual(len(set(run.waits)), 3, (jobs, run.waits))
            self.assertEqual(run.result.returncode, 1, (jobs, run.result.stdout + run.result.stderr))
            self.assertEqual([line for line in self.groups(run.result.stdout) if line.startswith('::group::')],
                             [f'::group::{name} (FAILED)' for name in ALL[:3]], jobs)
            self.assertEqual(run.outputs, [], jobs)

    def test_a_bound_reuses_a_freed_slot_while_a_slow_bundle_still_builds(self):
        others = ['pastrana-2026', 'biggins-2026', 'fairclough-2026']
        for lose in (False, True):
            with tempfile.TemporaryDirectory() as directory:
                record = pathlib.Path(directory) / 'record'
                fake = pathlib.Path(directory) / 'fake'
                fake.write_text(f'''#!/usr/bin/env bash
[[ $1 == cargo ]] && exit 0
shift
while [[ $1 == *=* ]]; do shift; done
name=${{1%/build.sh}}
name=${{name%/wasm}}
name=${{name##*/}}
echo "start $name" >> {record}
if [[ $name == shauer-2025 ]]; then
  for _ in $(seq 600); do
    [[ -e {directory}/done-pastrana-2026 && -e {directory}/done-biggins-2026 && -e {directory}/done-fairclough-2026 ]] && {{ echo "end $name saw-all" >> {record}; exit 0; }}
    sleep 0.1
  done
  echo "end $name gave-up" >> {record}
  exit 0
fi
echo "end $name" >> {record}
touch {directory}/done-$name
''')
                fake.chmod(0o755)
                outputs = pathlib.Path(directory) / 'outputs'
                env = {**os.environ, 'BUILD_PREFIX': str(fake), 'RETRY_INFRA_DELAY_SECONDS': '0', 'GITHUB_OUTPUT': str(outputs), 'RESEARCH_BUILD_JOBS': '2'}
                env.pop('CARGO_TARGET_DIR', None)
                waits = pathlib.Path(directory) / 'waits'
                if lose:
                    env['BASH_FUNC_wait%%'] = LOSE_PID_STATUS
                    env['WAIT_STUB_RECORD'] = str(waits)
                result = subprocess.run([str(SCRIPT), 'shauer-2025', *others], cwd=self.stub_root, env=env, capture_output=True, text=True)
                lines = record.read_text().splitlines()
                self.assertEqual(len(waits.read_text().splitlines()) if waits.exists() else 0, 4 if lose else 0, lose)
                self.assertEqual(result.returncode, 0, (lose, result.stdout + result.stderr))
                self.assertIn('end shauer-2025 saw-all', lines, (lose, lines))
                running = peak = 0
                for line in lines:
                    running += 1 if line.startswith('start ') else -1
                    peak = max(peak, running)
                self.assertEqual(peak, 2, (lose, lines))
                self.assertEqual(sorted(line.split()[1] for line in lines if line.startswith('start ')), sorted(['shauer-2025', *others]))
                self.assertEqual([line for line in self.groups(result.stdout) if line.startswith('::group::')],
                                 [f'::group::{name} (ok)' for name in ['shauer-2025', *others]], lose)
                self.assertEqual(sorted(outputs.read_text().splitlines()), sorted(f'{name}=ok' for name in ['shauer-2025', *others]), lose)

    def test_without_a_bound_cargo_keeps_its_own_job_count(self):
        for run in self.concurrently([dict(bundles=ALL[:2], jobs=jobs) for jobs in (None, '')]):
            self.assertEqual(run.result.returncode, 0, run.result.stdout + run.result.stderr)
            self.assertIsNone(run.parent_cargo_jobs)
            self.assertEqual([line.split()[2] for line in run.record if line.startswith('jobs ')], ['none', 'none'])

    def test_a_given_cargo_job_count_reaches_every_build_with_or_without_an_empty_bound(self):
        bounds = (None, '')
        for jobs, run in zip(bounds, self.concurrently([dict(bundles=ALL[:3], jobs=jobs, cargo_jobs='3', nproc='8') for jobs in bounds])):
            self.assertEqual(run.result.returncode, 0, run.result.stdout + run.result.stderr)
            self.assertEqual([line.split()[2] for line in run.record if line.startswith('jobs ')], ['3'] * 3, jobs)

    def test_an_empty_bound_builds_every_bundle_at_once(self):
        self.run_barrier('')

    def test_an_invalid_bound_is_refused_before_anything_builds(self):
        for jobs in ('0', '-1', 'two', '2 '):
            result, record = self.run_script(['shauer-2025'], jobs=jobs)
            self.assertEqual(result.returncode, 2, jobs)
            self.assertIn('RESEARCH_BUILD_JOBS', result.stderr)
            self.assertEqual(record, [], jobs)

    def test_a_zero_padded_bound_is_refused_before_anything_builds(self):
        for jobs in ('08', '010'):
            result, record = self.run_script(['shauer-2025'], jobs=jobs)
            self.assertEqual(result.returncode, 2, jobs)
            self.assertIn('RESEARCH_BUILD_JOBS', result.stderr)
            self.assertEqual(record, [], jobs)

    def test_ci_bounds_the_build_to_two_on_every_runner(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        env = step_env(workflow, 'build-research')
        self.assertEqual(env.get('RESEARCH_BUILD_JOBS'), '2')
        self.assertNotIn('CARGO_BUILD_JOBS', env)
        self.assertNotIn('BINARYEN_CORES', env)
        self.assertEqual(parity.RESEARCH_BUILD_JOBS, 2)
        if yaml is not None:
            steps = [step for job in yaml.safe_load(workflow)['jobs'].values() for step in job.get('steps', [])]
            self.assertEqual([step.get('env') for step in steps if step.get('id') == 'build-research'], [env])

    def test_the_ci_wiring_check_ignores_a_commented_out_bound(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        line = "          RESEARCH_BUILD_JOBS: '2'\n"
        self.assertEqual(workflow.count(line), 1)
        for variant in ('#' + line[1:], '          # ' + line.lstrip(), ''):
            env = step_env(workflow.replace(line, variant), 'build-research')
            self.assertNotIn('RESEARCH_BUILD_JOBS', env, variant)
            self.assertEqual(env.get('RESEARCH_SKIP_VIEWER'), '1', variant)
        moved = workflow.replace(line, '').replace("        run: .github/scripts/build-research-wasm.sh", line.replace('          ', '        ', 1) + "        run: .github/scripts/build-research-wasm.sh", 1)
        self.assertNotIn('RESEARCH_BUILD_JOBS', step_env(moved, 'build-research'))

    def test_a_failed_bundle_fails_the_step_and_is_named_after_the_others_finish(self):
        result, record = self.run_script(ALL, fail=['grossman-2026'])
        self.assertEqual(result.returncode, 1)
        self.assertIn('::group::grossman-2026 (FAILED)', result.stdout)
        self.assertIn('boom grossman-2026', result.stdout)
        self.assertIn('::error title=Research WASM::grossman-2026 failed to build', result.stdout)
        self.assertIn('::group::fairclough-2026 (ok)', result.stdout)

    def test_only_the_bundles_that_built_are_marked_for_saving(self):
        result, _ = self.run_script(ALL, fail=['grossman-2026'])
        self.assertEqual(result.returncode, 1)
        self.assertEqual(sorted(self.outputs), sorted(f'{name}=ok' for name in ALL if name != 'grossman-2026'))

    def test_a_bundle_is_marked_for_saving_while_a_slow_one_still_builds(self):
        with tempfile.TemporaryDirectory() as directory:
            fake = pathlib.Path(directory) / 'fake'
            fake.write_text('''#!/usr/bin/env bash
[[ $1 == cargo ]] && exit 0
shift
while [[ $1 == *=* ]]; do shift; done
[[ $1 == *grossman-2026* ]] && sleep 60
exit 0
''')
            fake.chmod(0o755)
            outputs = pathlib.Path(directory) / 'outputs'
            env = {**os.environ, 'BUILD_PREFIX': str(fake), 'RETRY_INFRA_DELAY_SECONDS': '0', 'GITHUB_OUTPUT': str(outputs)}
            env.pop('CARGO_TARGET_DIR', None)
            process = subprocess.Popen([str(SCRIPT), 'pastrana-2026', 'grossman-2026', 'shauer-2025'], cwd=self.stub_root, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            try:
                deadline = time.monotonic() + 20
                while time.monotonic() < deadline and len(outputs.read_text().splitlines() if outputs.exists() else []) < 2:
                    time.sleep(0.2)
                self.assertIsNone(process.poll())
                self.assertEqual(sorted(outputs.read_text().splitlines()), ['pastrana-2026=ok', 'shauer-2025=ok'])
            finally:
                os.killpg(process.pid, 9)
                process.wait()

    def test_only_the_named_bundles_build(self):
        result, record = self.run_script(['pastrana-2026'])
        self.assertEqual(result.returncode, 0)
        builds = [line for line in record if line.startswith('build ')]
        self.assertEqual(len(builds), 1)
        self.assertEqual(builds[0].split()[2], 'research/form-finding/pastrana-2026/wasm/build.sh')

    def test_no_bundle_is_a_no_op(self):
        result, record = self.run_script([])
        self.assertEqual(result.returncode, 0)
        self.assertEqual(record, [])

    def test_each_bundle_gets_its_own_target_directory_under_the_runners(self):
        result, record = self.run_script(ALL, target='/warm')
        self.assertEqual(result.returncode, 0)
        targets = sorted(line.split()[-1] for line in record if line.startswith('build '))
        self.assertEqual(targets, sorted(f'/warm/research-{name}' for name in ALL))

    def test_without_a_runner_target_each_crate_keeps_its_own(self):
        result, record = self.run_script(['grossman-2026'])
        self.assertEqual([line.split() for line in record if line.startswith('build ')][0][-1].endswith('build.sh'), True)

    def test_the_real_fetch_wrapper_fetches_every_manifest_before_any_build_and_a_failed_fetch_builds_nothing(self):
        listed = subprocess.run([str(SCRIPT), '--list'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        manifests = {line.split()[0]: line.split()[2:] for line in listed.splitlines()}
        bundles = ['shauer-2025', 'pastrana-2026']
        fetched, refused = self.concurrently([dict(bundles=bundles, jobs='2', real_fetch=True),
                                              dict(bundles=['pastrana-2026', 'shauer-2025'], real_fetch=True, fail_fetch='fracture/shauer-2025/wasm')])
        self.assertEqual(fetched.result.returncode, 0, fetched.result.stdout + fetched.result.stderr)
        fetches = [line for line in fetched.record if line.startswith('fetch ')]
        self.assertEqual(fetches, [f'fetch cargo fetch --locked --manifest-path {m}' for name in bundles for m in manifests[name]])
        self.assertEqual(fetched.record[:len(fetches)], fetches)
        self.assertEqual(len([line for line in fetched.record if line.startswith('build ')]), len(bundles))
        self.assertEqual(sorted(fetched.outputs), sorted(f'{name}=ok' for name in bundles))
        self.assertEqual(refused.result.returncode, 1, refused.result.stdout + refused.result.stderr)
        self.assertIn('fetch failed', refused.result.stdout + refused.result.stderr)
        self.assertEqual([line.split()[-1] for line in refused.record if line.startswith('fetch ')],
                         ['research/form-finding/pastrana-2026/wasm/Cargo.toml', 'research/fracture/shauer-2025/wasm/Cargo.toml'])
        self.assertEqual([line for line in refused.record if not line.startswith('fetch ')], [])
        self.assertEqual(refused.outputs, [])

    def test_an_unknown_bundle_is_refused_before_anything_builds(self):
        result, record = self.run_script(['shauer-2025', 'nope'])
        self.assertEqual(result.returncode, 2)
        self.assertEqual(record, [])


if __name__ == '__main__':
    unittest.main()
