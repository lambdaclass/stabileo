"""Soundness guards for CI memory and concurrency budgets on self-hosted and hosted runners.

Prevents the OOM fan-out regressions that killed runners on stabileo-ci-1:
1. Unbounded RESEARCH_BUILD_JOBS on self-hosted runners (launching all research wasm-pack +
   wasm-opt builds at once, multiplying CARGO_BUILD_JOBS and BINARYEN_CORES).
2. Unbounded PRERENDER_CONCURRENCY or PRECOMPRESS_CONCURRENCY (6 headless Chromium pages and
   8 Brotli-Q11 threads + all dist files buffered at once per job).
3. Multi-pass 8 GB Node heap builds (research.yml:route-size) scheduled onto shared self-hosted
   runners instead of dedicated ubuntu-24.04 runners.
"""
import importlib.util
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
RUNNERS_SPEC = importlib.util.spec_from_file_location('ci_runners_test', ROOT / 'scripts/tests/test_ci_runners.py')
ci_runners = importlib.util.module_from_spec(RUNNERS_SPEC)
RUNNERS_SPEC.loader.exec_module(ci_runners)

PER_RUNNER_CAPS = {
    'CARGO_BUILD_JOBS': 4,
    'RUST_TEST_THREADS': 4,
    'NEXTEST_TEST_THREADS': 4,
    'RAYON_NUM_THREADS': 4,
    'BINARYEN_CORES': 4,
    'GOMAXPROCS': 4,
    'VITEST_MAX_THREADS': 3,
    'VITEST_MAX_FORKS': 3,
    'PRERENDER_CONCURRENCY': 3,
    'PRECOMPRESS_CONCURRENCY': 3,
}
MAX_RESEARCH_BUILD_JOBS = 4
SELF_HOSTED_MAX_OLD_SPACE_MB = 4096
SCRIPT_DIRS = ('web/scripts', 'scripts', '.github/scripts', 'testing/scripts')
SCRIPT_SUFFIXES = ('.js', '.mjs', '.cjs', '.ts', '.py', '.sh')
AUDITED_CPU_SCALING_SCRIPTS = {
    'web/scripts/precompress.mjs',
    'web/scripts/prerender-pool.ts',
    '.github/scripts/build-research-wasm.sh',
}


def strip_quotes(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        return value[1:-1]
    return value


def parse_workflow_env(text):
    if '\nenv:\n' not in text:
        return {}
    block = text.split('\nenv:\n', 1)[1].split('\n\n', 1)[0]
    env = {}
    for line in block.splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        if not line.startswith('  ') or line.startswith('    '):
            break
        if ':' in line:
            key, val = line.strip().split(':', 1)
            env[key.strip()] = strip_quotes(val)
    return env


def iter_steps(job_block):
    """Yield (step_text, step_env) for each step in a job block."""
    if '    steps:\n' not in job_block:
        return
    steps_body = job_block.split('    steps:\n', 1)[1]
    parts = re.split(r'\n(?=      - )', '\n' + steps_body)
    for part in parts:
        step = part.lstrip('\n')
        if not step.startswith('      - '):
            continue
        env = {}
        live = [line for line in step.splitlines() if line.strip() and not line.lstrip().startswith('#')]
        in_env = False
        env_indent = None
        for line in live[1:]:
            indent = len(line) - len(line.lstrip())
            if indent <= 8:
                in_env = line.strip() == 'env:'
                env_indent = indent
                continue
            if in_env and indent == env_indent + 2 and ':' in line:
                key, val = line.strip().split(':', 1)
                env[key.strip()] = strip_quotes(val)
        yield step, env


def eval_env_value(raw, runner_env):
    if raw is None:
        return None
    raw = raw.strip()
    if raw.startswith('${{') and raw.endswith('}}'):
        expr = raw[3:-2].strip()
        value = ci_runners.evaluate(expr, {'runner.environment': runner_env})
        return '' if value is None else str(value)
    return strip_quotes(raw)


def parse_positive_int(raw):
    if raw is None or not re.fullmatch(r'[1-9][0-9]*', str(raw)):
        return None
    return int(raw)


def can_run_self_hosted(runs_on):
    if not runs_on:
        return False
    return any(tok in runs_on for tok in ('self-hosted', 'stabileo', 'fromJSON'))


def check_research_build_bounds(root):
    """Every workflow step calling build-research-wasm.sh must bound RESEARCH_BUILD_JOBS on all runners."""
    violations = []
    matched_workflows = set()
    workflows_dir = root / '.github/workflows'
    for path in sorted(workflows_dir.glob('*.yml')):
        text = path.read_text()
        wf_env = parse_workflow_env(text)
        wf_cargo = parse_positive_int(wf_env.get('CARGO_BUILD_JOBS'))
        wf_binaryen = parse_positive_int(wf_env.get('BINARYEN_CORES'))
        for job_name, job in ci_runners.parse(text).items():
            for step, step_env in iter_steps(job['block']):
                if 'build-research-wasm.sh' not in step:
                    continue
                matched_workflows.add(path.name)
                raw_jobs = step_env.get('RESEARCH_BUILD_JOBS')
                if raw_jobs is None:
                    violations.append(f'{path.name}:{job_name} calls build-research-wasm.sh without RESEARCH_BUILD_JOBS')
                    continue
                for runner_env in ('github-hosted', 'self-hosted'):
                    evaluated = eval_env_value(raw_jobs, runner_env)
                    bound = parse_positive_int(evaluated)
                    if bound is None or bound > MAX_RESEARCH_BUILD_JOBS:
                        violations.append(
                            f'{path.name}:{job_name} RESEARCH_BUILD_JOBS on {runner_env} evaluated to '
                            f'{evaluated!r} (must be integer in 1..{MAX_RESEARCH_BUILD_JOBS})'
                        )
                        continue
                    if wf_cargo is not None:
                        step_cargo = parse_positive_int(step_env.get('CARGO_BUILD_JOBS'))
                        effective_cargo_budget = step_cargo if step_cargo is not None else wf_cargo
                        per_bundle_cargo = max(1, effective_cargo_budget // bound)
                        if bound * per_bundle_cargo > PER_RUNNER_CAPS['CARGO_BUILD_JOBS']:
                            violations.append(
                                f'{path.name}:{job_name} on {runner_env} exceeds cargo concurrency budget: '
                                f'{bound} * {per_bundle_cargo} > {PER_RUNNER_CAPS["CARGO_BUILD_JOBS"]}'
                            )
                    if wf_binaryen is not None:
                        step_bin = parse_positive_int(step_env.get('BINARYEN_CORES'))
                        effective_bin_budget = step_bin if step_bin is not None else wf_binaryen
                        per_bundle_bin = max(1, effective_bin_budget // bound)
                        if bound * per_bundle_bin > PER_RUNNER_CAPS['BINARYEN_CORES']:
                            violations.append(
                                f'{path.name}:{job_name} on {runner_env} exceeds binaryen concurrency budget: '
                                f'{bound} * {per_bundle_bin} > {PER_RUNNER_CAPS["BINARYEN_CORES"]}'
                            )
    for required in ('ci.yml', 'deploy.yml'):
        if required not in matched_workflows:
            violations.append(f'expected {required} to invoke build-research-wasm.sh')
    return violations


def check_workflow_concurrency_caps(root):
    """ci.yml and research.yml must cap every compiler/browser/compression pool within runner limits."""
    violations = []
    workflows_dir = root / '.github/workflows'
    for workflow in ('ci.yml', 'research.yml'):
        text = (workflows_dir / workflow).read_text()
        wf_env = parse_workflow_env(text)
        for key, maximum in PER_RUNNER_CAPS.items():
            raw = wf_env.get(key)
            val = parse_positive_int(raw)
            if val is None or val > maximum:
                violations.append(f'{workflow}: env.{key}={raw!r} must be an integer in 1..{maximum}')
        for job_name, job in ci_runners.parse(text).items():
            for key, maximum in PER_RUNNER_CAPS.items():
                for match in re.finditer(rf'^\s+{key}:(.*)$', job['block'], re.M):
                    override = strip_quotes(match.group(1))
                    val = parse_positive_int(override)
                    if val is None or val > maximum:
                        violations.append(
                            f'{workflow}:{job_name} overrides {key}={override!r} above cap 1..{maximum}'
                        )
    return violations


def check_self_hosted_heap_and_routing(root):
    """Multi-pass 8 GB Node heap jobs must run on GitHub-hosted runners, never on shared self-hosted runners."""
    violations = []
    workflows_dir = root / '.github/workflows'
    research_jobs = ci_runners.parse((workflows_dir / 'research.yml').read_text())
    route_size_runs_on = research_jobs.get('route-size', {}).get('runs-on')
    if route_size_runs_on != 'ubuntu-24.04':
        violations.append(f'research.yml:route-size must run on ubuntu-24.04, got {route_size_runs_on!r}')
    for path in sorted(workflows_dir.glob('*.yml')):
        for job_name, job in ci_runners.parse(path.read_text()).items():
            runs_on = job.get('runs-on', '')
            if not can_run_self_hosted(runs_on):
                continue
            for match in re.finditer(r'--max-old-space-size=(\d+)', job['block']):
                mb = int(match.group(1))
                if mb > SELF_HOSTED_MAX_OLD_SPACE_MB:
                    violations.append(
                        f'{path.name}:{job_name} targets self-hosted ({runs_on}) with '
                        f'--max-old-space-size={mb} > {SELF_HOSTED_MAX_OLD_SPACE_MB} MB'
                    )
    return violations


def check_precompress_bounded(root):
    """precompress.mjs and prerender-pool.ts must honor their workflow concurrency caps."""
    violations = []
    source = (root / 'web/scripts/precompress.mjs').read_text()
    if 'process.env.PRECOMPRESS_CONCURRENCY' not in source or 'precompressConcurrency' not in source:
        violations.append('web/scripts/precompress.mjs must read process.env.PRECOMPRESS_CONCURRENCY via precompressConcurrency')
    if 'Promise.all(files.map(' in source:
        violations.append('web/scripts/precompress.mjs must not fan out unbounded Promise.all(files.map(...))')
    for match in re.finditer(r"UV_THREADPOOL_SIZE\s*\?\?=\s*['\"](\d+)['\"]", source):
        if int(match.group(1)) > PER_RUNNER_CAPS['CARGO_BUILD_JOBS']:
            violations.append(f'web/scripts/precompress.mjs defaults UV_THREADPOOL_SIZE to {match.group(1)} > 4')
    prerender = (root / 'web/scripts/prerender-pool.ts').read_text()
    if 'process.env.PRERENDER_CONCURRENCY' not in prerender:
        violations.append('web/scripts/prerender-pool.ts must read process.env.PRERENDER_CONCURRENCY')
    return violations


def iter_non_test_scripts(root):
    for rel_dir in SCRIPT_DIRS:
        base = root / rel_dir
        if not base.is_dir():
            continue
        for path in sorted(base.rglob('*')):
            if not path.is_file() or path.suffix not in SCRIPT_SUFFIXES:
                continue
            rel = path.relative_to(root).as_posix()
            parts = path.relative_to(base).parts
            if any(part in ('__tests__', 'tests', 'fixtures', 'node_modules') for part in parts):
                continue
            if '.test.' in path.name or path.name.startswith('test_'):
                continue
            yield rel, path


def check_script_concurrency_hygiene(root):
    """Newly added build/CI scripts may not silently scale to host CPU count or open unbounded pools."""
    violations = []
    cpu_re = re.compile(r'\bcpus\s*\(\)|\bavailableParallelism\s*\(\)|\bos\.cpu_count\s*\(\)|\$\(\s*nproc\s*\)|`nproc`')
    uv_re = re.compile(r"UV_THREADPOOL_SIZE\s*(?:\?\?=|=)\s*['\"]?(\d+)['\"]?")
    unbounded_pool_re = re.compile(r'\b(?:ThreadPoolExecutor|ProcessPoolExecutor|Pool)\s*\(\s*\)')
    proc_pool_re = re.compile(r'\b(?:ProcessPoolExecutor|multiprocessing\.Pool)\s*\(')
    thread_literal_re = re.compile(r'\bThreadPoolExecutor\s*\(\s*(?:max_workers\s*=\s*)?(\d+)\s*\)')
    for rel, path in iter_non_test_scripts(root):
        text = path.read_text(errors='ignore')
        if rel not in AUDITED_CPU_SCALING_SCRIPTS and cpu_re.search(text):
            violations.append(
                f'{rel} reads host CPU count outside AUDITED_CPU_SCALING_SCRIPTS; '
                f'cap via a workflow env var and audit it in test_ci_memory_budget.py'
            )
        for match in uv_re.finditer(text):
            if int(match.group(1)) > PER_RUNNER_CAPS['CARGO_BUILD_JOBS']:
                violations.append(f'{rel} sets UV_THREADPOOL_SIZE={match.group(1)} > 4')
        if unbounded_pool_re.search(text):
            violations.append(f'{rel} creates an unbounded ThreadPoolExecutor/ProcessPoolExecutor/Pool()')
        if proc_pool_re.search(text):
            violations.append(f'{rel} spawns a ProcessPoolExecutor/multiprocessing.Pool without explicit memory-budget audit')
        for match in thread_literal_re.finditer(text):
            if int(match.group(1)) > 8:
                violations.append(f'{rel} creates ThreadPoolExecutor with {match.group(1)} > 8 workers')
    return violations


def all_violations(root):
    return (
        check_research_build_bounds(root)
        + check_workflow_concurrency_caps(root)
        + check_self_hosted_heap_and_routing(root)
        + check_precompress_bounded(root)
        + check_script_concurrency_hygiene(root)
    )


class CiMemoryBudget(unittest.TestCase):
    def test_repository_satisfies_all_ci_memory_and_concurrency_invariants(self):
        self.assertEqual(all_violations(ROOT), [])

    def test_live_research_wasm_script_respects_per_job_budget_on_64_core_host(self):
        script = ROOT / '.github/scripts/build-research-wasm.sh'
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            retry = root / '.github/scripts/retry-infra.sh'
            retry.parent.mkdir(parents=True)
            retry.write_text('#!/usr/bin/env bash\nexec "$@"\n')
            retry.chmod(0o755)
            record = root / 'record'
            fake = root / 'fake'
            fake.write_text(f'''#!/usr/bin/env bash
if [[ $1 == cargo ]]; then exit 0; fi
shift
cargo_val=${{CARGO_BUILD_JOBS-none}}
bin_val=${{BINARYEN_CORES-none}}
while [[ $1 == *=* ]]; do
  [[ $1 == CARGO_BUILD_JOBS=* ]] && cargo_val=${{1#*=}}
  [[ $1 == BINARYEN_CORES=* ]] && bin_val=${{1#*=}}
  shift
done
echo "run $1 cargo=$cargo_val binaryen=$bin_val" >> {record}
''')
            fake.chmod(0o755)
            bin_dir = root / 'bin'
            bin_dir.mkdir()
            (bin_dir / 'nproc').write_text('#!/usr/bin/env bash\necho 64\n')
            (bin_dir / 'nproc').chmod(0o755)
            env = {
                **os.environ,
                'PATH': f'{bin_dir}:{os.environ["PATH"]}',
                'BUILD_PREFIX': str(fake),
                'RETRY_INFRA_DELAY_SECONDS': '0',
                'RESEARCH_BUILD_JOBS': '2',
                'CARGO_BUILD_JOBS': '4',
                'BINARYEN_CORES': '4',
            }
            env.pop('CARGO_TARGET_DIR', None)
            env.pop('GITHUB_OUTPUT', None)
            result = subprocess.run(
                [str(script), 'shauer-2025', 'grossman-2026', 'biggins-2026'],
                cwd=root, env=env, capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            lines = record.read_text().splitlines()
            self.assertEqual(len(lines), 3)
            for line in lines:
                self.assertIn('cargo=2 binaryen=2', line)

    def copy_tree(self, tmp):
        root = pathlib.Path(tmp)
        shutil.copytree(ROOT / '.github/workflows', root / '.github/workflows')
        (root / '.github/scripts').mkdir(parents=True)
        shutil.copy2(ROOT / '.github/scripts/build-research-wasm.sh', root / '.github/scripts/build-research-wasm.sh')
        (root / 'web/scripts').mkdir(parents=True)
        shutil.copy2(ROOT / 'web/scripts/precompress.mjs', root / 'web/scripts/precompress.mjs')
        shutil.copy2(ROOT / 'web/scripts/prerender-pool.ts', root / 'web/scripts/prerender-pool.ts')
        return root

    def test_rejects_unbounded_self_hosted_research_build_jobs_regression(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.copy_tree(tmp)
            ci = root / '.github/workflows/ci.yml'
            ci.write_text(ci.read_text().replace(
                "RESEARCH_BUILD_JOBS: '2'",
                "RESEARCH_BUILD_JOBS: ${{ runner.environment == 'github-hosted' && '2' || '' }}",
                1,
            ))
            found = check_research_build_bounds(root)
            self.assertEqual(len(found), 1, found)
            self.assertIn('self-hosted', found[0])

    def test_rejects_research_build_jobs_above_cap_or_missing(self):
        for replacement in ("RESEARCH_BUILD_JOBS: '5'", ''):
            with self.subTest(replacement=replacement), tempfile.TemporaryDirectory() as tmp:
                root = self.copy_tree(tmp)
                ci = root / '.github/workflows/ci.yml'
                ci.write_text(ci.read_text().replace("RESEARCH_BUILD_JOBS: '2'", replacement, 1))
                found = check_research_build_bounds(root)
                self.assertTrue(found, replacement)

    def test_rejects_missing_or_oversized_prerender_and_precompress_caps(self):
        for key, bad in [('PRERENDER_CONCURRENCY', '6'), ('PRECOMPRESS_CONCURRENCY', '8')]:
            with self.subTest(key=key, bad=bad), tempfile.TemporaryDirectory() as tmp:
                root = self.copy_tree(tmp)
                ci = root / '.github/workflows/ci.yml'
                ci.write_text(ci.read_text().replace(f'  {key}: 3', f'  {key}: {bad}', 1))
                found = check_workflow_concurrency_caps(root)
                self.assertTrue(any(key in msg for msg in found), found)

    def test_rejects_moving_route_size_back_to_self_hosted_or_large_self_hosted_node_heap(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.copy_tree(tmp)
            research = root / '.github/workflows/research.yml'
            research.write_text(research.read_text().replace(
                '  route-size:\n    needs: [route-candidate]\n    if: github.workflow != \'Research\' || github.event_name == \'schedule\'\n    name: Landing and app route byte budgets\n    runs-on: ubuntu-24.04',
                '  route-size:\n    needs: [route-candidate]\n    if: github.workflow != \'Research\' || github.event_name == \'schedule\'\n    name: Landing and app route byte budgets\n    runs-on: ${{ vars.STABILEO_SELF_HOSTED == \'true\' && fromJSON(\'["self-hosted","stabileo"]\') || \'ubuntu-24.04\' }}',
                1,
            ))
            found = check_self_hosted_heap_and_routing(root)
            self.assertGreaterEqual(len(found), 2, found)
            self.assertTrue(any('route-size must run on ubuntu-24.04' in msg for msg in found), found)
            self.assertTrue(any('--max-old-space-size=8192' in msg for msg in found), found)

    def test_rejects_unbounded_precompress_regression(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.copy_tree(tmp)
            target = root / 'web/scripts/precompress.mjs'
            target.write_text("process.env.UV_THREADPOOL_SIZE ??= '8';\nPromise.all(files.map(() => {}));\n")
            found = check_precompress_bounded(root)
            self.assertEqual(len(found), 3, found)

    def test_rejects_unbounded_new_script_concurrency(self):
        cases = [
            ('web/scripts/new-tool.mjs', 'import { cpus } from "node:os";\nconst n = cpus().length;\n', 'AUDITED_CPU_SCALING_SCRIPTS'),
            ('web/scripts/new-uv.mjs', "process.env.UV_THREADPOOL_SIZE = '16';\n", 'UV_THREADPOOL_SIZE=16'),
            ('scripts/new-pool.py', 'from concurrent.futures import ThreadPoolExecutor\nwith ThreadPoolExecutor() as p: pass\n', 'unbounded'),
            ('scripts/new-procs.py', 'from concurrent.futures import ProcessPoolExecutor\nwith ProcessPoolExecutor(max_workers=4) as p: pass\n', 'ProcessPoolExecutor'),
            ('scripts/new-threads.py', 'from concurrent.futures import ThreadPoolExecutor\nwith ThreadPoolExecutor(max_workers=16) as p: pass\n', '> 8 workers'),
            ('.github/scripts/new-build.sh', '#!/usr/bin/env bash\nmake -j$(nproc)\n', 'AUDITED_CPU_SCALING_SCRIPTS'),
        ]
        for rel, body, needle in cases:
            with self.subTest(rel=rel), tempfile.TemporaryDirectory() as tmp:
                root = self.copy_tree(tmp)
                target = root / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(body)
                found = check_script_concurrency_hygiene(root)
                self.assertTrue(any(needle in msg for msg in found), (rel, found))


if __name__ == '__main__':
    unittest.main()
