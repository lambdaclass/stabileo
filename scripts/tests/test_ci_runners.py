import itertools
import os
import subprocess
import tempfile
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / '.github/workflows'
SAME_REPO = 'github.event.pull_request.head.repo.full_name == github.repository'
NOT_DEPENDABOT = "github.event.pull_request.user.login != 'dependabot[bot]'"
TRUSTED = "(github.event_name == 'merge_group' || (github.ref == 'refs/heads/main' && github.event_name != 'schedule'))"
HEAVY = '${{ fromJSON(needs.plan.outputs.heavy_runs_on) }}'
POST_MERGE = ("${{ vars.STABILEO_SELF_HOSTED == 'true' && (github.event_name == 'merge_group' && fromJSON('[\"self-hosted\",\"stabileo\"]') "
              "|| (github.ref == 'refs/heads/main' && github.event_name != 'schedule') && (vars.STABILEO_PR_POOL == 'true' "
              "&& fromJSON('[\"self-hosted\",\"stabileo-pr\"]') || fromJSON('[\"self-hosted\",\"stabileo\"]'))) || 'ubuntu-24.04' }}")
QUEUE_POOL = {'stabileo', 'stabileo-pr', 'stabileo-e2e', 'stabileo-timing'}
TOKEN = re.compile(r"\s*(==|!=|&&|\|\||\(|\)|,|'[^']*'|[\w.-]+)")


def parse(text):
    body = text.split('\njobs:\n', 1)[1]
    out = {}
    for name, block in re.findall(r'^  ([\w-]+):\n((?:(?:    .*|\s*)\n)*)', body + '\n', re.M):
        job = {key: value.strip() for key, value in re.findall(r'^    ([\w-]+):(.*)$', block, re.M)}
        job['block'] = block
        out[name] = job
    return out


def jobs(name):
    return parse((WORKFLOWS / name).read_text())


def runner_jobs(workflow, prefix='', visited=()):
    if workflow in visited:
        raise AssertionError(f'reusable workflow cycle at {workflow}')
    for name, job in jobs(workflow).items():
        qualified = prefix + name
        if 'runs-on' in job:
            yield qualified, job
            continue
        target = re.fullmatch(r'\./\.github/workflows/([\w-]+\.ya?ml)', job.get('uses', ''))
        if target is None:
            raise AssertionError(f'unresolved runner for {workflow}: {qualified}')
        yield from runner_jobs(target[1], qualified + '/', (*visited, workflow))


def concurrency(name):
    text = (WORKFLOWS / name).read_text()
    block = text.split('\nconcurrency:\n', 1)[1].split('\n\n', 1)[0]
    return dict((k, v.strip()) for k, v in re.findall(r'^  ([\w-]+):(.*)$', block, re.M))


def evaluate(expression, context):
    tokens = TOKEN.findall(expression)
    assert ''.join(tokens) == re.sub(r'\s', '', expression), expression
    pos = 0

    def peek():
        return tokens[pos] if pos < len(tokens) else None

    def take():
        nonlocal pos
        pos += 1
        return tokens[pos - 1]

    def truthy(value):
        return value not in (None, '', False, 0)

    def primary():
        token = take()
        if token == '(':
            value = either()
            assert take() == ')', expression
            return value
        if token == 'fromJSON':
            assert take() == '(', expression
            value = json.loads(take()[1:-1])
            assert take() == ')', expression
            return value
        if token.startswith("'"):
            return token[1:-1]
        if token in ('true', 'false'):
            return token == 'true'
        return context.get(token)

    def compare():
        left = primary()
        while peek() in ('==', '!='):
            op, right = take(), primary()
            left = (left == right) if op == '==' else (left != right)
        return left

    def both():
        left = compare()
        while peek() == '&&':
            take()
            right = compare()
            left = right if truthy(left) else left
        return left

    def either():
        left = both()
        while peek() == '||':
            take()
            right = both()
            left = left if truthy(left) else right
        return left

    value = either()
    assert pos == len(tokens), expression
    return value


def scheduled_events(text):
    events = ['schedule'] if re.search(r'^  schedule:', text, re.M) else []
    if re.search(r'^name: Nightly verification$', text, re.M):
        events.append('workflow_dispatch')
    return events


def labels(runs_on):
    return set(re.findall(r'"(stabileo[\w-]*)"', runs_on))


class CiRunners(unittest.TestCase):
    def test_every_job_has_a_timeout(self):
        for path in WORKFLOWS.glob('*.yml'):
            for name, job in parse(path.read_text()).items():
                if 'uses' not in job:
                    self.assertIn('timeout-minutes', job, f'{path.name}: {name}')

    def test_ci_jobs_fall_back_to_github_and_keep_forks_off_the_host(self):
        for workflow in ['ci.yml', 'research.yml', 'supply-chain.yml']:
            for name, job in jobs(workflow).items():
                runs_on = job.get('runs-on')
                if runs_on is None:
                    continue
                self.assertTrue(runs_on == 'ubuntu-24.04' or runs_on.endswith("|| 'ubuntu-24.04' }}"), name)
                self.assertNotIn('stabileo-nightly', labels(runs_on), name)
                if runs_on == POST_MERGE:
                    continue
                if 'stabileo-pr' in labels(runs_on):
                    self.assertIn(SAME_REPO, runs_on, name)
                    self.assertIn(NOT_DEPENDABOT, runs_on, name)
                    self.assertIn("vars.STABILEO_PR_POOL == 'true'", runs_on, name)
                if labels(runs_on) & {'stabileo', 'stabileo-timing'}:
                    self.assertIn(TRUSTED, runs_on, name)
                    self.assertNotIn("github.event_name != 'pull_request'", runs_on, name)
                if labels(runs_on):
                    self.assertIn("vars.STABILEO_SELF_HOSTED == 'true'", runs_on, name)

    def test_routing(self):
        ci = jobs('ci.yml')
        hosted = {name for name, job in ci.items() if job.get('runs-on') == 'ubuntu-24.04'}
        self.assertEqual(hosted, {'changes', 'caddy-routing', 'sql-dump', 'docker-smoke', 'determinism', 'timing-budgets-alert', 'e2e', 'e2e-flaky', 'e2e-timings', 'ci-ok', 'superseded', 'web-typecheck',
                                  'test-ci-scripts', 'lint-backend', 'check-migrations-immutable', 'check-migrations', 'results-snapshot', 'revert-check', 'code-evidence',
                                  'wasm-switch-on', 'web-unit-switch-on', 'e2e-switch-on', 'production-parity-research', 'production-parity-build', 'production-parity'})
        self.assertEqual({name for name, job in jobs('research.yml').items() if job.get('runs-on') == 'ubuntu-24.04'}, {'isolation', 'catalog', 'route-candidate', 'route-size', 'route-tests'})
        for name in ['test-engine-gates', 'web-unit', 'timing-budgets']:
            self.assertEqual(labels(ci[name]['runs-on']), {'stabileo-timing'})
        self.assertEqual(labels(jobs('research.yml')['engine-benchmarks']['runs-on']), {'stabileo-timing'})
        self.assertEqual(labels(ci['wasm']['runs-on']), {'stabileo', 'stabileo-pr'})

    def test_a_same_repo_pull_request_on_github_while_the_pool_is_on_warns(self):
        lint = jobs('ci.yml')['wasm']
        self.assertEqual(lint['if'], "needs.changes.outputs.web == 'true'")
        self.assertIn('stabileo-pr', labels(lint['runs-on']))
        first = lint['block'].split('    steps:\n', 1)[1].split('\n      - ', 1)[0]
        self.assertIn('name: Pull request pool in use', first)
        for term in ["vars.STABILEO_PR_POOL == 'true'", "github.event_name == 'pull_request'", SAME_REPO, NOT_DEPENDABOT, "runner.environment != 'self-hosted'"]:
            self.assertIn(term, first)
        self.assertIn('::warning ', first)

    def test_pull_requests_take_the_host_only_for_their_critical_path_builds(self):
        pr = set()
        for workflow in ['ci.yml', 'research.yml']:
            for name, job in jobs(workflow).items():
                if 'stabileo-pr' in labels(job.get('runs-on', '')) and job.get('runs-on') != POST_MERGE:
                    pr.add(f'{workflow}:{name}')
        self.assertEqual(pr, {'ci.yml:wasm', 'ci.yml:research-wasm', 'ci.yml:site-e2e'})

    def test_the_standalone_research_workflow_runs_on_push_only_what_ci_does_not(self):
        for name, job in jobs('research.yml').items():
            with self.subTest(job=name):
                if name == 'catalog-online':
                    self.assertEqual(job['if'], "github.workflow == 'Research'")
                else:
                    self.assertIn("github.workflow != 'Research' || github.event_name == 'schedule'", job['if'])
        ci = (WORKFLOWS / 'ci.yml').read_text()
        self.assertIn('    uses: ./.github/workflows/research.yml\n', ci)
        self.assertIn("    if: needs.changes.outputs.research == 'true'\n    uses: ./.github/workflows/research.yml", ci)

    def test_post_merge_research_leaves_the_queue_only_runners_to_the_queue(self):
        research = jobs('research.yml')
        post_merge = {name for name, job in research.items() if job.get('runs-on') == POST_MERGE}
        self.assertEqual(post_merge, {name for name, job in research.items() if labels(job.get('runs-on', ''))} - {'engine-benchmarks'})
        self.assertNotIn('pull_request', POST_MERGE.split('stabileo-pr', 1)[0].split("'merge_group'", 1)[1])

    def test_jobs_use_a_github_runners_threads_wherever_they_run(self):
        caps = {'CARGO_BUILD_JOBS': '4', 'RUST_TEST_THREADS': '4', 'NEXTEST_TEST_THREADS': '4', 'RAYON_NUM_THREADS': '4',
                'VITEST_MAX_THREADS': '3', 'VITEST_MAX_FORKS': '3', 'PRERENDER_CONCURRENCY': '3',
                'PRECOMPRESS_CONCURRENCY': '3', 'BINARYEN_CORES': '4', 'GOMAXPROCS': '4'}
        for workflow in ['ci.yml', 'research.yml']:
            text = (WORKFLOWS / workflow).read_text()
            block = text.split('\nenv:\n', 1)[1].split('\n\n', 1)[0]
            env = dict((k, v.strip()) for k, v in re.findall(r'^  ([A-Z_]+):(.*)$', block, re.M))
            for key, value in caps.items():
                with self.subTest(workflow=workflow, key=key):
                    self.assertEqual(env.get(key), value)
            for name, job in parse(text).items():
                with self.subTest(workflow=workflow, job=name):
                    self.assertIsNone(re.search(r'^\s+(%s):' % '|'.join(caps), job['block'], re.M))

    def test_nightly_fuzz_never_takes_a_ci_runner(self):
        fuzz = jobs('nightly.yml')['fuzz']['runs-on']
        self.assertEqual(labels(fuzz), {'stabileo-nightly'})
        self.assertIn("vars.STABILEO_NIGHTLY_POOL == 'true'", fuzz)
        for name, job in jobs('nightly.yml').items():
            self.assertNotIn('stabileo-pr', labels(job.get('runs-on', '')), name)

    def test_browser_jobs_can_be_capped_to_the_e2e_pool(self):
        ci = jobs('ci.yml')
        browser = {name for name, job in ci.items() if 'stabileo-e2e' in labels(job.get('runs-on', ''))}
        self.assertEqual(browser, {'site-e2e'})
        for name in browser:
            runs_on = ci[name]['runs-on']
            self.assertIn("(vars.STABILEO_E2E_POOL == 'true' && fromJSON('[\"self-hosted\",\"stabileo-e2e\"]') || fromJSON('[\"self-hosted\",\"stabileo\"]'))", runs_on, name)
            self.assertLess(runs_on.index(TRUSTED), runs_on.index('STABILEO_E2E_POOL'), name)
        for workflow in ['research.yml', 'supply-chain.yml', 'nightly.yml']:
            for name, job in jobs(workflow).items():
                self.assertNotIn('stabileo-e2e', labels(job.get('runs-on', '')), name)

    def test_the_engine_suite_leaves_the_queue_critical_path_runners_free(self):
        ci = jobs('ci.yml')
        engine = {name for name, job in ci.items() if 'stabileo-engine' in labels(job.get('runs-on', ''))}
        self.assertEqual(engine, {'test-engine-suite', 'test-engine-metamorphic', 'test-engine-quick'})
        for name in engine:
            runs_on = ci[name]['runs-on']
            self.assertEqual(labels(runs_on), {'stabileo-engine', 'stabileo'})
            self.assertIn("(vars.STABILEO_ENGINE_POOL == 'true' && fromJSON('[\"self-hosted\",\"stabileo-engine\"]') || fromJSON('[\"self-hosted\",\"stabileo\"]'))", runs_on, name)
            self.assertIn(TRUSTED, runs_on, name)
        for name in ['wasm', 'research-wasm', 'site-e2e', 'web-build']:
            self.assertNotIn('stabileo-engine', labels(ci[name]['runs-on']), name)

    def test_free_disk_deletes_in_the_background_after_a_space_floor(self):
        action = (ROOT / '.github/actions/free-disk/action.yml').read_text()
        command = action.split('run: |\n', 1)[1]
        self.assertIn('sudo nohup rm -rf "$trash" > /dev/null 2>&1 &', command)
        self.assertIn('sudo mv "$dir"', command)
        self.assertIn("df --output=avail -BG / | tail -1 | tr -dc 0-9)\" -ge 15 ] && break", command)
        self.assertIn('sudo kill -0 "$cleaner"', command)
        for path in ['/usr/share/dotnet', '/usr/local/lib/android', '"$AGENT_TOOLSDIRECTORY"', '/opt/hostedtoolcache/CodeQL',
                     '/opt/ghc', '/usr/local/share/boost', '/usr/local/share/powershell', '/usr/share/swift', '/usr/local/.ghcup']:
            self.assertIn(path, command)

    def test_nightly_self_hosted_jobs_take_only_the_nightly_pool(self):
        for name, job in runner_jobs('nightly.yml'):
            runs_on = job['runs-on']
            if runs_on not in ('ubuntu-24.04', HEAVY):
                self.assertEqual(labels(runs_on), {'stabileo-nightly'}, name)
                self.assertTrue(runs_on.endswith("|| 'ubuntu-24.04' }}"), name)

    def test_the_nightly_pool_is_taken_only_at_night(self):
        text = (WORKFLOWS / 'nightly.yml').read_text()
        self.assertIn('    - cron: "0 0 * * *"', text)
        pooled = {name: job for name, job in runner_jobs('nightly.yml') if 'stabileo-nightly' in job['runs-on']}
        self.assertGreaterEqual(len(pooled), 9)
        for name, job in pooled.items():
            self.assertTrue(job['runs-on'].startswith("${{ (needs.plan.outputs.night == 'true' && vars.STABILEO_SELF_HOSTED == 'true' && "), name)
            self.assertRegex(job['block'], r'(^|\n)    needs: plan\n', name)

    def plan_night(self, event, hour):
        text = (WORKFLOWS / 'nightly.yml').read_text()
        script = re.search(r'\n        run: \|\n(.*?)\n(?:\n|      - )', text.split('\n  plan:\n', 1)[1], re.S).group(1)
        script = '\n'.join(line[10:] for line in script.split('\n'))
        with tempfile.TemporaryDirectory() as directory:
            fake = pathlib.Path(directory) / 'date'
            fake.write_text(f'#!/bin/sh\ncase "$*" in *%H*) echo {hour:02d} ;; *) exec /bin/date "$@" ;; esac\n')
            fake.chmod(0o755)
            output = pathlib.Path(directory) / 'output'
            env = {**os.environ, 'PATH': f'{directory}:{os.environ["PATH"]}', 'GITHUB_OUTPUT': str(output), 'EVENT': event,
                   'NIGHT_END_HOUR': '7', 'ONLY': '', 'SHARDS': '', 'TOTAL': '', 'MUTANTS_TOTAL': '2560', 'MUTANTS_SLOTS': '160',
                   'FORCE_FAILURE': 'false'}
            result = subprocess.run(['bash', '-e', '-c', script], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            values = dict(line.split('=', 1) for line in output.read_text().splitlines() if '=' in line)
            return values['night'], result.stdout

    def test_a_daytime_dispatch_runs_hosted_and_says_so(self):
        for hour, night in [(0, 'true'), (6, 'true'), (7, 'false'), (9, 'false'), (14, 'false'), (23, 'false')]:
            value, stdout = self.plan_night('workflow_dispatch', hour)
            self.assertEqual(value, night, hour)
            self.assertEqual('Daytime dispatch' in stdout, night == 'false', hour)
        for hour in [0, 5, 9, 14]:
            self.assertEqual(self.plan_night('schedule', hour)[0], 'true', hour)

    def test_scheduled_jobs_never_match_the_merge_queue_pool(self):
        checked = 0
        for path in sorted(WORKFLOWS.glob('*.yml')):
            text = path.read_text()
            for event in scheduled_events(text):
                for name, job in runner_jobs(path.name):
                    runs_on = job['runs-on']
                    if not runs_on.startswith('${{') or runs_on == HEAVY:
                        continue
                    variables = sorted(set(re.findall(r'vars\.\w+', runs_on)))
                    for values in itertools.product(['true', None], repeat=len(variables)):
                        context = dict(zip(variables, values))
                        context.update({'github.event_name': event, 'github.ref': 'refs/heads/main', 'github.repository': 'lambdaclass/stabileo'})
                        target = evaluate(runs_on[3:-2], context)
                        target = set(target) if isinstance(target, list) else {target}
                        with self.subTest(workflow=path.name, job=name, event=event, vars=context):
                            self.assertFalse(target & QUEUE_POOL)
                        checked += 1
        self.assertGreater(checked, 50)

    def test_the_expression_evaluator(self):
        context = {'vars.A': 'true', 'github.event_name': 'schedule'}
        self.assertEqual(evaluate("vars.A == 'true' && fromJSON('[\"x\"]') || 'h'", context), ['x'])
        self.assertEqual(evaluate("vars.B == 'true' && fromJSON('[\"x\"]') || 'h'", context), 'h')
        self.assertEqual(evaluate("(github.event_name == 'merge_group' || (vars.A == 'true' && github.event_name != 'schedule')) && 'x' || 'h'", context), 'h')
        self.assertEqual(evaluate("github.event_name == 'merge_group' || vars.A == 'true' && 'x' || 'h'", context), 'x')

    def test_micromamba_installs_into_the_job_temp_directory(self):
        found = 0
        for path in sorted(WORKFLOWS.glob('*.yml')):
            for name, job in parse(path.read_text()).items():
                for step in re.split(r'\n      - ', job['block']):
                    if 'mamba-org/setup-micromamba@' not in step:
                        continue
                    found += 1
                    with self.subTest(workflow=path.name, job=name):
                        self.assertIn('micromamba-binary-path: ${{ runner.temp }}/', step)
                        self.assertIn('micromamba-root-path: ${{ runner.temp }}/', step)
        self.assertGreater(found, 0)

    def test_pull_requests_never_write_nix_store_paths_to_the_actions_cache(self):
        found = 0
        for path in sorted(WORKFLOWS.glob('*.yml')):
            text = path.read_text()
            if not re.search(r'^  (pull_request|workflow_call):', text, re.M):
                continue
            lines = text.split('\n')
            for index, line in enumerate(lines):
                if 'magic-nix-cache-action' not in line:
                    continue
                found += 1
                start = index
                while not lines[start].lstrip().startswith('- '):
                    start -= 1
                step = '\n'.join(lines[start:index + 1])
                with self.subTest(workflow=path.name, line=index + 1):
                    condition = re.search(r'(?:- )?if: (.*)', step)
                    self.assertIsNotNone(condition)
                    self.assertIn("github.event_name != 'pull_request'", condition.group(1))
                    self.assertNotIn('||', condition.group(1))
        self.assertGreater(found, 20)

    def test_the_deploy_build_does_not_start_magic_nix_cache(self):
        self.assertNotIn('magic-nix-cache-action', (WORKFLOWS / 'deploy.yml').read_text())

    def test_superseded_runs_cancel_but_the_merge_queue_never_does(self):
        for workflow in ['research.yml', 'supply-chain.yml']:
            group = concurrency(workflow)
            self.assertIn("github.event_name == 'pull_request' && github.ref || github.run_id", group['group'])
            self.assertEqual(group['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}")
        self.assertEqual(concurrency('nightly.yml')['cancel-in-progress'], 'false')
        ci, verify = concurrency('ci.yml'), concurrency('verify.yml')
        self.assertEqual(ci['group'], "${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref || github.event_name == 'push' && 'push-main' || github.run_id }}")
        self.assertEqual(ci['cancel-in-progress'], "${{ github.event_name == 'pull_request' || github.event_name == 'push' }}")
        self.assertEqual(verify['group'], "${{ github.workflow }}-${{ github.event_name == 'push' && 'push-main' || github.run_id }}")
        self.assertEqual(verify['cancel-in-progress'], "${{ github.event_name == 'push' }}")
        for name, block in [('ci.yml', ci), ('verify.yml', verify)]:
            for event in ['merge_group', 'schedule', 'workflow_dispatch']:
                expression = block['group'].split('-${{ ', 1)[1].rsplit(' }}', 1)[0]
                context = {'github.event_name': event, 'github.ref': 'refs/heads/main', 'github.run_id': '7'}
                self.assertEqual(evaluate(expression, context), '7', (name, event))
                self.assertFalse(evaluate(block['cancel-in-progress'][4:-3], context), (name, event))
            context = {'github.event_name': 'push', 'github.ref': 'refs/heads/main', 'github.run_id': '7'}
            self.assertEqual(evaluate(block['group'].split('-${{ ', 1)[1].rsplit(' }}', 1)[0], context), 'push-main', name)
        for workflow in ['ci.yml', 'verify.yml']:
            self.assertEqual(re.findall(r'^  push:\n    branches: \[main\]$', (WORKFLOWS / workflow).read_text(), re.M), ['  push:\n    branches: [main]'], workflow)
        for workflow in ['deploy.yml', 'post-merge.yml']:
            self.assertNotIn('push-main', (WORKFLOWS / workflow).read_text())

    def test_self_hosted_backend_tests_use_a_port_of_their_own(self):
        block = jobs('ci.yml')['test-backend']['block']
        port = block.split("- name: A PostgreSQL port of this runner's own\n", 1)[1].split('- name:', 1)[0]
        self.assertIn('PGPORT=', port)
        stop = block.split('- name: Stop PostgreSQL\n', 1)[1]
        self.assertIn('if: always()', stop)
        self.assertLess(block.index('make test.backend'), block.index('- name: Stop PostgreSQL'))
        self.assertIn('PG_PORT = $(or $(PGPORT),5452)', (ROOT / 'Makefile').read_text())


if __name__ == '__main__':
    unittest.main()
