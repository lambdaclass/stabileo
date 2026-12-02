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
CHECKOUT = '''      - uses: actions/checkout@abc # v7
        with:
          persist-credentials: false
'''
WORKFLOW = '''name: x
on: [push]
jobs:
  build:
    runs-on: {runs_on}
    steps:
{steps}      - run: make test.engine.suite
'''
SELF_HOSTED = "${{ vars.STABILEO_SELF_HOSTED == 'true' && fromJSON('[\"self-hosted\",\"stabileo\"]') || 'ubuntu-24.04' }}"


def violations(steps, runs_on=SELF_HOSTED):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / '.github/workflows').mkdir(parents=True)
        (root / '.github/workflows/x.yml').write_text(WORKFLOW.format(runs_on=runs_on, steps=steps))
        return check.violations(root)


class Workflows(unittest.TestCase):
    def test_the_repository_workflows_pass(self):
        self.assertEqual(check.violations(ROOT), [])

    def test_a_self_hosted_job_without_the_step_fails(self):
        found = violations(CHECKOUT)
        self.assertEqual(len(found), 1)
        self.assertIn('job build has no', found[0])

    def test_a_job_that_resets_after_its_checkout_fails(self):
        found = violations(CHECKOUT + RESET)
        self.assertEqual(len(found), 1)
        self.assertIn('runs actions/checkout before', found[0])

    def test_a_job_that_resets_before_its_checkout_passes(self):
        self.assertEqual(violations(RESET + CHECKOUT), [])

    def test_a_dynamic_runner_needs_the_step(self):
        self.assertEqual(len(violations(CHECKOUT, '${{ fromJSON(needs.plan.outputs.heavy_runs_on) }}')), 1)

    def test_a_github_hosted_job_and_a_job_without_a_checkout_need_nothing(self):
        self.assertEqual(violations(CHECKOUT, 'ubuntu-24.04'), [])
        self.assertEqual(violations(''), [])

    def test_an_edited_step_does_not_count(self):
        self.assertEqual(len(violations(RESET.replace('|| true', '') + CHECKOUT)), 1)


GIT_ENV = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1',
           'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't', 'GIT_COMMITTER_EMAIL': 't@t'}


def git(cwd, *args, ok=True):
    result = subprocess.run(['git', *args], cwd=cwd, env=GIT_ENV, capture_output=True, text=True)
    if ok and result.returncode:
        raise AssertionError(f'git {" ".join(args)}: {result.stderr}')
    return result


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
        subprocess.run(['bash', '-e', '-c', check.RUN], cwd=self.work, env=GIT_ENV, check=True, capture_output=True)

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

    def test_the_step_clears_skip_worktree_bits_left_without_sparse_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            runner = Runner(tmp)
            runner.job('one')
            git(runner.work, 'update-index', '--skip-worktree', 'Cargo.toml')
            (runner.work / 'Cargo.toml').unlink()
            runner.commit('two')
            runner.reset_step()
            runner.job('two')
            self.assertEqual(runner.missing(), [])

    def test_the_step_passes_in_a_workspace_without_a_repository(self):
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['bash', '-e', '-c', check.RUN], cwd=tmp, env=GIT_ENV, check=True, capture_output=True)
            self.assertEqual(os.listdir(tmp), [])


if __name__ == '__main__':
    unittest.main()
