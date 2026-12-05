"""Every actions/checkout of a job that can run on a self-hosted runner is preceded by a sparse state reset of its destination.

A non-cone sparse checkout leaves core.sparseCheckout=true in the reused workspace's .git/config, which
actions/checkout's `sparse-checkout disable` does not undo, so later full checkouts get the sparse set alone.
A job counts as hosted (a fresh VM per job) only when every runs-on label is in HOSTED.
"""
from pathlib import Path
import posixpath
import re
import sys

import yaml

NAME = 'Clear sparse checkout state from earlier jobs'
RUN = ('rm -f .git/index.lock .git/config.lock .git/info/sparse-checkout .git/config.worktree && '
       'if [ -f .git/config ]; then git config --file .git/config --unset-all core.sparseCheckout || [ $? -eq 5 ]; fi')
HOSTED = frozenset({
    'ubuntu-latest', 'ubuntu-24.04', 'ubuntu-22.04', 'ubuntu-slim', 'ubuntu-24.04-arm', 'ubuntu-22.04-arm',
    'windows-latest', 'windows-2025', 'windows-2022', 'windows-11-arm',
    'macos-latest', 'macos-26', 'macos-15', 'macos-14', 'macos-13', 'macos-15-intel',
    'macos-latest-large', 'macos-15-large', 'macos-14-large', 'macos-13-large',
    'macos-latest-xlarge', 'macos-15-xlarge', 'macos-14-xlarge', 'macos-13-xlarge',
    'ubicloud-standard-2', 'ubicloud-standard-4', 'ubicloud-standard-8', 'ubicloud-standard-16',
    'ubicloud-standard-30', 'ubicloud-standard-2-arm', 'ubicloud-standard-4-arm', 'ubicloud-standard-8-arm',
    'ubicloud-standard-16-arm', 'ubicloud-standard-30-arm',
})
STATUS_FUNCTION = re.compile(r'\b(always|failure|cancelled|success)\b', re.IGNORECASE)
ENV_REFERENCE = re.compile(r'\benv\b', re.IGNORECASE)
LITERAL_PATH = re.compile(r'[A-Za-z0-9_][A-Za-z0-9._/-]*')
BOOL = 'tag:yaml.org,2002:bool'


class Loader(yaml.SafeLoader):
    yaml_implicit_resolvers = {
        first: [(tag, regexp) for tag, regexp in resolvers if tag != BOOL]
        for first, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
    }


Loader.add_implicit_resolver(BOOL, re.compile(r'^(?:true|True|TRUE|false|False|FALSE)$'), list('tTfF'))


def jobs(text):
    loader = Loader(text)
    try:
        root = loader.get_single_node()
        if not isinstance(root, yaml.MappingNode):
            return {}, []
        defaults = next((v for k, v in root.value if k.value == 'defaults'), None)
        workflow = {} if defaults is None else {'defaults': loader.construct_document(defaults)}
        node = next((v for k, v in root.value if k.value == 'jobs'), None)
        if not isinstance(node, yaml.MappingNode):
            return workflow, []
        return workflow, [(k.value, k.start_mark.line + 1, loader.construct_document(v)) for k, v in node.value]
    finally:
        loader.dispose()


def effective_shell(step, job, workflow):
    if 'shell' in step:
        return step['shell']
    for container in (job, workflow):
        defaults = container.get('defaults', {})
        run = defaults.get('run', {}) if isinstance(defaults, dict) else None
        if not isinstance(run, dict):
            return None
        if 'shell' in run:
            return run['shell']
    return 'bash'


def hosted(runs_on):
    labels = [runs_on] if isinstance(runs_on, str) else runs_on
    return isinstance(labels, list) and bool(labels) and all(isinstance(label, str) and label in HOSTED for label in labels)


def destination(checkout):
    options = checkout.get('with')
    if options is None:
        return ''
    if not isinstance(options, dict):
        return None
    if 'path' not in options:
        return ''
    path = options['path']
    if not isinstance(path, str) or not LITERAL_PATH.fullmatch(path) or '..' in path.split('/'):
        return None
    return posixpath.normpath(path)


def reset_step(dest):
    run = RUN if not dest else f'if [ -d "$GITHUB_WORKSPACE/{dest}" ]; then cd "$GITHUB_WORKSPACE/{dest}" && {RUN}; fi'
    return {'name': NAME, 'working-directory': '${{ github.workspace }}', 'run': run}


def is_checkout(step):
    return isinstance(step, dict) and str(step.get('uses', '')).strip().lower().startswith('actions/checkout@')


def violation(steps, i, job, workflow):
    checkout = steps[i]
    dest = destination(checkout)
    if dest is None:
        return 'self-hosted checkout path must be a literal path inside the workspace', None
    expected = reset_step(dest)
    if 'if' in checkout:
        condition = str(checkout['if'])
        if STATUS_FUNCTION.search(condition):
            return f'gives an actions/checkout a status function in its if:, so it can run after a failed "{NAME}"', expected
        if ENV_REFERENCE.search(condition):
            return 'gives an actions/checkout an if: that reads env, which a step before it can change', expected
    previous = steps[i - 1] if i > 0 else None
    if isinstance(previous, dict) and previous.get('name') == NAME:
        if 'if' in previous:
            return f'gives "{NAME}" an if:, which it must not have', expected
        if effective_shell(previous, job, workflow) != 'bash':
            return f'runs "{NAME}" in a shell other than bash', expected
        previous = {k: v for k, v in previous.items() if k != 'shell'}
    if previous != expected:
        return f'has no "{NAME}" step for its destination right before an actions/checkout', expected
    return None


def violations(root, expected_steps=None):
    root = Path(root)
    out = []
    for wf in sorted((root / '.github/workflows').glob('*.y*ml')):
        workflow, found_jobs = jobs(wf.read_text())
        for name, line, job in found_jobs:
            if not isinstance(job, dict) or hosted(job.get('runs-on')):
                continue
            steps = job.get('steps') or []
            for i, step in enumerate(steps):
                if not is_checkout(step):
                    continue
                found = violation(steps, i, job, workflow)
                if found:
                    problem, expected = found
                    target = destination(step)
                    target = 'the workspace' if target == '' else target or 'an unproven path'
                    out.append(f'{wf.relative_to(root).as_posix()}:{line} job {name} {problem} '
                               f'(step {i + 1}, into {target})')
                    if expected_steps is not None:
                        expected_steps.append(expected)
    return out


if __name__ == '__main__':
    expected = []
    found = violations(Path(__file__).resolve().parents[2], expected)
    for v, step in zip(found, expected):
        print(v)
        if step is not None:
            print(yaml.safe_dump([step], sort_keys=False, width=1000))
    if found:
        print('a self-hosted runner reuses the workspace: put the step above right before each actions/checkout, '
              'with no if: and no other keys except shell: bash; the checkout\'s if: may not use a status function or env')
        sys.exit(1)
