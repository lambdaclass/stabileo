"""check-self-hosted-workspace.py: a self-hosted job clears sparse checkout state before it checks out."""
import importlib.util
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('check', ROOT / '.github/scripts/check-self-hosted-workspace.py')
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)

RESET = '''      - name: {name}
        working-directory: ${{{{ github.workspace }}}}
        run: {run}
'''.format(name=check.NAME, run=check.RUN)
PATH_RUN = f'if [ -d "$GITHUB_WORKSPACE/route-main" ]; then cd "$GITHUB_WORKSPACE/route-main" && {check.RUN}; fi'
PATH_RESET = RESET.replace(check.RUN, PATH_RUN)
CHECKOUT = '''      - uses: actions/checkout@abc # v7
        with:
          persist-credentials: false
'''
PATH_CHECKOUT = CHECKOUT + '          path: route-main\n'
WORKFLOW = '''name: x
on: [push]
jobs:
  build:
    runs-on: {runs_on}
    steps:
{steps}      - run: make test.engine.suite
'''
SELF_HOSTED = "${{ vars.STABILEO_SELF_HOSTED == 'true' && fromJSON('[\"self-hosted\",\"stabileo\"]') || 'ubuntu-24.04' }}"


def violations(steps, runs_on=SELF_HOSTED, edit=lambda text: text):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / '.github/workflows').mkdir(parents=True)
        (root / '.github/workflows/x.yml').write_text(edit(WORKFLOW.format(runs_on=runs_on, steps=steps)))
        return check.violations(root)


class Workflows(unittest.TestCase):
    def test_the_repository_workflows_pass(self):
        self.assertEqual(check.violations(ROOT), [])

    def test_the_route_main_checkout_is_reset_in_its_own_path(self):
        text = (ROOT / '.github/workflows/research.yml').read_text()
        self.assertEqual(text.count(f'run: {PATH_RUN}\n'), 1)

    def test_a_self_hosted_job_without_the_step_fails(self):
        found = violations(CHECKOUT)
        self.assertEqual(len(found), 1)
        self.assertIn('job build has no', found[0])

    def test_a_job_that_resets_after_its_checkout_fails(self):
        found = violations(CHECKOUT + RESET)
        self.assertEqual(len(found), 1)
        self.assertIn('job build has no', found[0])

    def test_a_job_that_resets_before_its_checkout_passes(self):
        self.assertEqual(violations(RESET + CHECKOUT), [])

    def test_a_dynamic_runner_needs_the_step(self):
        self.assertEqual(len(violations(CHECKOUT, '${{ fromJSON(needs.plan.outputs.heavy_runs_on) }}')), 1)

    def test_a_github_hosted_job_and_a_job_without_a_checkout_need_nothing(self):
        self.assertEqual(violations(CHECKOUT, 'ubuntu-24.04'), [])
        self.assertEqual(violations(''), [])

    def test_an_edited_step_does_not_count(self):
        self.assertEqual(len(violations(RESET.replace('[ $? -eq 5 ]', 'true') + CHECKOUT)), 1)

    def test_a_skipped_or_failure_tolerant_step_does_not_count(self):
        for extra in ('if: ${{ false }}', 'continue-on-error: true', 'shell: sh'):
            with self.subTest(extra=extra):
                self.assertEqual(len(violations(RESET + f'        {extra}\n' + CHECKOUT)), 1)

    def test_a_reset_with_any_condition_fails_and_an_unconditional_reset_covers_a_guarded_checkout(self):
        condition = "        if: github.event_name != 'schedule'\n"
        guarded = CHECKOUT.replace('        with:', condition + '        with:')
        self.assertEqual(violations(RESET + guarded), [])
        for checkout in (guarded, CHECKOUT):
            with self.subTest(checkout=checkout):
                found = violations(RESET + condition + checkout)
                self.assertEqual(len(found), 1)
                self.assertIn('an if:, which it must not have', found[0])

    def test_a_checkout_condition_that_reads_env_fails(self):
        for condition in ("env.RUN == 'true'", "${{ ENV.run }}", "env['RUN'] == 'true'"):
            with self.subTest(condition=condition):
                found = violations(RESET + CHECKOUT.replace('        with:', f'        if: {condition}\n        with:'))
                self.assertEqual(len(found), 1)
                self.assertIn('reads env', found[0])
        self.assertEqual(violations(RESET + CHECKOUT.replace(
            '        with:', "        if: steps.plan.outputs.run == 'true'\n        with:")), [])

    def test_a_checkout_path_must_be_a_literal_path_inside_the_workspace(self):
        for path in ('${{ inputs.dir }}', 'a${{ inputs.dir }}', '-route-main', '/tmp/route-main', '../route-main',
                     'route-main/../../x', './route-main', '.', "''", '"route main"', '5', '[a]',
                     '"route-main\\n"'):
            with self.subTest(path=path):
                found = violations(PATH_RESET + PATH_CHECKOUT.replace('path: route-main', f'path: {path}'))
                self.assertEqual(len(found), 1)
                self.assertIn('self-hosted checkout path must be a literal path inside the workspace', found[0])
        for path in ('route-main/', 'route-main//'):
            with self.subTest(path=path):
                self.assertEqual(violations(PATH_RESET + PATH_CHECKOUT.replace('path: route-main', f'path: {path}')), [])
        nested = PATH_RESET.replace('route-main', 'deps/route_main.v2')
        self.assertEqual(violations(nested + PATH_CHECKOUT.replace('route-main', 'deps/route_main.v2')), [])

    def test_a_mixed_case_checkout_action_needs_the_step(self):
        mixed = CHECKOUT.replace('actions/checkout@abc', 'Actions/Checkout@abc')
        self.assertEqual(len(violations(mixed)), 1)
        self.assertEqual(violations(RESET + mixed), [])

    def test_the_reset_may_name_bash_as_its_shell_and_no_other(self):
        self.assertEqual(violations(RESET + CHECKOUT), [])
        self.assertEqual(violations(RESET + "        shell: bash\n" + CHECKOUT), [])
        for shell in ('bash -n {0}', 'bash -e {0}', 'bash --noprofile --norc -eo pipefail {0}', ' bash', 'pwsh',
                      'cmd', 'python', 'sh', 'bash; rm -rf .', 'Bash', ''):
            with self.subTest(shell=shell):
                found = violations(RESET + f"        shell: '{shell}'\n" + CHECKOUT)
                self.assertEqual(len(found), 1)
                self.assertIn('in a shell other than bash', found[0])

    def test_the_reset_without_a_shell_runs_in_the_job_or_workflow_default(self):
        def defaults(job=None, workflow=None):
            def edit(text):
                if job:
                    text = text.replace('    runs-on:', f'    defaults:\n      run:\n        shell: {job}\n    runs-on:')
                if workflow:
                    text = text.replace('jobs:\n', f'defaults:\n  run:\n    shell: {workflow}\njobs:\n')
                return text
            return edit

        for job, workflow in (('pwsh', None), (None, 'python'), ("'bash -n {0}'", None), ('sh', 'bash')):
            with self.subTest(job=job, workflow=workflow):
                found = violations(RESET + CHECKOUT, edit=defaults(job, workflow))
                self.assertEqual(len(found), 1)
                self.assertIn('in a shell other than bash', found[0])
        for job, workflow in (('bash', None), (None, 'bash'), ('bash', 'pwsh')):
            with self.subTest(job=job, workflow=workflow):
                self.assertEqual(violations(RESET + CHECKOUT, edit=defaults(job, workflow)), [])
        self.assertEqual(violations(RESET + '        shell: bash\n' + CHECKOUT, edit=defaults('pwsh')), [])

    def test_every_self_hosted_runs_on_form_needs_the_step(self):
        for runs_on in ('\n      - self-hosted\n      - stabileo', '[self-hosted, linux]', 'stabileo',
                        '\n      group: stabileo', '\n      group: stabileo\n      labels: [ubuntu-24.04]',
                        '\n      labels:\n        - self-hosted', '[ubuntu-24.04, self-hosted]'):
            with self.subTest(runs_on=runs_on):
                self.assertEqual(len(violations(CHECKOUT, runs_on)), 1)

    def test_hosted_labels_need_nothing(self):
        for runs_on in ('ubuntu-24.04', '[ubuntu-latest]', '\n      - macos-15', 'ubicloud-standard-8'):
            with self.subTest(runs_on=runs_on):
                self.assertEqual(violations(CHECKOUT, runs_on), [])

    def test_a_quoted_checkout_needs_the_step(self):
        for uses in ('"actions/checkout@abc"', "'actions/checkout@abc'"):
            with self.subTest(uses=uses):
                self.assertEqual(len(violations(CHECKOUT.replace('actions/checkout@abc', uses))), 1)
                self.assertEqual(violations(RESET + CHECKOUT.replace('actions/checkout@abc', uses)), [])

    def test_a_reset_after_a_quoted_checkout_fails(self):
        found = violations(CHECKOUT.replace('actions/checkout@abc', '"actions/checkout@abc"') + RESET)
        self.assertEqual(len(found), 1)
        self.assertIn('job build has no', found[0])

    def test_every_checkout_needs_its_own_reset_right_before_it(self):
        found = violations(RESET + CHECKOUT + CHECKOUT)
        self.assertEqual(len(found), 1)
        self.assertIn('step 3, into the workspace', found[0])
        self.assertEqual(violations(RESET + CHECKOUT + RESET + CHECKOUT), [])
        self.assertEqual(len(violations(RESET + '      - run: make wasm\n' + CHECKOUT)), 1)

    def test_a_checkout_into_a_path_needs_a_reset_of_that_path(self):
        for steps in (RESET + CHECKOUT + PATH_CHECKOUT, RESET + CHECKOUT + RESET + PATH_CHECKOUT,
                      RESET + CHECKOUT + PATH_RESET.replace('route-main', 'other') + PATH_CHECKOUT):
            with self.subTest(steps=steps):
                found = violations(steps)
                self.assertEqual(len(found), 1)
                self.assertIn('into route-main', found[0])
        self.assertEqual(violations(RESET + CHECKOUT + PATH_RESET + PATH_CHECKOUT), [])

    def test_a_checkout_condition_that_runs_after_a_failed_reset_fails(self):
        for condition in ('always()', "failure() || github.event_name == 'push'", '${{ !cancelled() }}',
                          "success() || github.event_name == 'push'", 'Always ()'):
            for reset_condition in (None, condition):
                with self.subTest(condition=condition, reset_condition=reset_condition):
                    reset = RESET if reset_condition is None else RESET + f'        if: {reset_condition}\n'
                    checkout = CHECKOUT.replace('        with:', f'        if: {condition}\n        with:')
                    found = violations(reset + checkout)
                    self.assertEqual(len(found), 1)
                    self.assertIn('status function', found[0])

    def test_a_self_hosted_label_with_a_hosted_prefix_needs_the_step(self):
        for runs_on in ('ubuntu-builder', 'macos-runner', 'windows-gpu', 'ubicloud-local',
                        '[ubuntu-24.04, ubuntu-builder]'):
            with self.subTest(runs_on=runs_on):
                self.assertEqual(len(violations(CHECKOUT, runs_on)), 1)

    def test_job_ids_that_yaml_1_1_reads_as_booleans_are_checked(self):
        for job_id in ('on', 'off', 'yes', 'no', 'true', 'Y'):
            with self.subTest(job_id=job_id):
                with tempfile.TemporaryDirectory() as tmp:
                    root = Path(tmp)
                    (root / '.github/workflows').mkdir(parents=True)
                    text = WORKFLOW.format(runs_on=SELF_HOSTED, steps=CHECKOUT).replace('  build:', f'  {job_id}:')
                    (root / '.github/workflows/x.yml').write_text(text)
                    found = check.violations(root)
                self.assertEqual(len(found), 1)
                self.assertIn(f'job {job_id} has no', found[0])


GIT_ENV = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1',
           'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't', 'GIT_COMMITTER_EMAIL': 't@t'}


def git(cwd, *args, ok=True):
    result = subprocess.run(['git', *args], cwd=cwd, env=GIT_ENV, capture_output=True, text=True)
    if ok and result.returncode:
        raise AssertionError(f'git {" ".join(args)}: {result.stderr}')
    return result


def step(cwd, shell='bash -e -c'):
    return subprocess.run([*shell.split(), check.RUN], cwd=cwd, env=GIT_ENV, capture_output=True, text=True)


class Runner:
    def __init__(self, tmp):
        self.origin = Path(tmp) / 'origin'
        self.work = Path(tmp) / 'work'
        self.origin.mkdir()
        git(self.origin, 'init', '-q', '-b', 'main')
        for path in ('.github/scripts/retry-infra.sh', 'Cargo.toml', 'web/src/main.ts', 'changelog.d/a.md'):
            (self.origin / path).parent.mkdir(parents=True, exist_ok=True)
            (self.origin / path).write_text(path)
        self.commit('one')
        self.work.mkdir()
        git(self.work, 'init', '-q')
        git(self.work, 'remote', 'add', 'origin', str(self.origin))

    def commit(self, name):
        (self.origin / 'changelog.d' / f'{name}.md').write_text(name)
        git(self.origin, 'add', '.')
        git(self.origin, 'commit', '-q', '-m', name)
        git(self.origin, 'branch', '-f', name)

    def reset_step(self):
        result = step(self.work)
        if result.returncode:
            raise AssertionError(result.stderr)

    def job(self, ref, sparse=None):
        if git(self.work, 'rev-parse', '--verify', '--quiet', 'HEAD', ok=False).returncode == 0:
            git(self.work, 'checkout', '--detach')
            for branch in git(self.work, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').stdout.split():
                git(self.work, 'branch', '--delete', '--force', branch)
            git(self.work, 'clean', '-ffdx')
            git(self.work, 'reset', '--hard', 'HEAD')
        git(self.work, 'fetch', '-q', 'origin', f'+refs/heads/{ref}:refs/remotes/origin/{ref}')
        if sparse:
            git(self.work, 'config', 'core.sparseCheckout', 'true')
            path = self.work / git(self.work, 'rev-parse', '--git-path', 'info/sparse-checkout').stdout.strip()
            with path.open('a') as f:
                f.write(f'\n{sparse}\n')
        else:
            git(self.work, 'sparse-checkout', 'disable')
            git(self.work, 'config', '--local', '--unset-all', 'extensions.worktreeConfig', ok=False)
        git(self.work, 'checkout', '--force', '-B', ref, f'refs/remotes/origin/{ref}')

    def missing(self):
        tracked = git(self.work, 'ls-files').stdout.split()
        return [p for p in tracked if not (self.work / p).exists()]


class ReusedWorkspace(unittest.TestCase):
    def poisoned(self, tmp, reset):
        runner = Runner(tmp)
        runner.job('one')
        runner.commit('two')
        runner.job('two', sparse='/web/src/')
        runner.commit('three')
        if reset:
            runner.reset_step()
        runner.job('three')
        return runner

    def test_a_non_cone_sparse_job_leaves_later_full_checkouts_without_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIn('.github/scripts/retry-infra.sh', self.poisoned(tmp, reset=False).missing())

    def test_the_step_gives_the_next_job_every_file_of_its_commit(self):
        with tempfile.TemporaryDirectory() as tmp:
            runner = self.poisoned(tmp, reset=True)
            self.assertEqual(runner.missing(), [])
            self.assertTrue((runner.work / 'changelog.d/three.md').exists())

    def test_actions_checkout_itself_clears_skip_worktree_bits_left_without_sparse_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            runner = Runner(tmp)
            runner.job('one')
            git(runner.work, 'update-index', '--skip-worktree', 'Cargo.toml')
            (runner.work / 'Cargo.toml').unlink()
            runner.commit('two')
            runner.job('two')
            self.assertEqual(runner.missing(), [])

    def test_a_stale_lock_fails_the_next_checkout_and_the_step_removes_it(self):
        for lock in ('index.lock', 'config.lock'):
            for reset in (False, True):
                with self.subTest(lock=lock, reset=reset), tempfile.TemporaryDirectory() as tmp:
                    runner = Runner(tmp)
                    runner.job('one')
                    git(runner.work, 'config', 'core.sparseCheckout', 'true')
                    (runner.work / '.git' / lock).write_text('')
                    runner.commit('two')
                    if not reset:
                        with self.assertRaises(AssertionError):
                            runner.job('two')
                        continue
                    runner.reset_step()
                    runner.job('two')
                    self.assertEqual(runner.missing(), [])
                    self.assertFalse((runner.work / '.git' / lock).exists())

    def test_the_step_passes_in_a_repository_without_the_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            runner = Runner(tmp)
            runner.job('one')
            self.assertEqual(step(runner.work).returncode, 0)

    def test_the_step_fails_when_git_cannot_rewrite_the_config(self):
        for shell in ('bash -e -c', 'sh -c'):
            with self.subTest(shell=shell), tempfile.TemporaryDirectory() as tmp:
                runner = Runner(tmp)
                runner.job('one')
                config = runner.work / '.git/config'
                config.write_text(config.read_text() + '[core\n\tsparseCheckout = true\n')
                self.assertNotEqual(step(runner.work, shell).returncode, 0)

    def test_the_path_step_passes_without_the_directory_and_clears_it_when_present(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = {**GIT_ENV, 'GITHUB_WORKSPACE': tmp}
            for shell in ('bash -e -c', 'sh -c'):
                with self.subTest(shell=shell):
                    result = subprocess.run([*shell.split(), PATH_RUN], cwd=tmp, env=env, capture_output=True)
                    self.assertEqual(result.returncode, 0)
                    self.assertEqual(os.listdir(tmp), [])
            runner = Runner(tmp)
            runner.work = runner.work.rename(Path(tmp) / 'route-main')
            runner.job('one')
            git(runner.work, 'config', 'core.sparseCheckout', 'true')
            (runner.work / '.git/config.lock').write_text('')
            elsewhere = Path(tmp) / 'elsewhere' / 'route-main'
            elsewhere.mkdir(parents=True)
            result = subprocess.run(['bash', '-e', '-c', PATH_RUN], cwd=elsewhere.parent, env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(git(runner.work, 'config', 'core.sparseCheckout', ok=False).returncode, 1)
            self.assertFalse((runner.work / '.git/config.lock').exists())

    def test_the_step_passes_in_a_workspace_without_a_repository(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(step(tmp).returncode, 0)
            self.assertEqual(os.listdir(tmp), [])


if __name__ == '__main__':
    unittest.main()
