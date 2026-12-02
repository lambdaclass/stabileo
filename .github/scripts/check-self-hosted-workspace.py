"""Every job that can run on a self-hosted runner clears sparse checkout state before its first checkout.

A non-cone sparse checkout leaves core.sparseCheckout=true in the reused workspace's .git/config, which
actions/checkout's `sparse-checkout disable` does not undo, so later full checkouts get the sparse set alone.
A job counts as hosted (a fresh VM per job) only when every runs-on label is a literal GitHub or Ubicloud one.
"""
from pathlib import Path
import re
import sys

import yaml

NAME = 'Clear sparse checkout state from earlier jobs'
RUN = ('rm -f .git/index.lock .git/config.lock .git/info/sparse-checkout .git/config.worktree && '
       'if [ -f .git/config ]; then git config --file .git/config --unset-all core.sparseCheckout || [ $? -eq 5 ]; fi')
STEP = {'name': NAME, 'working-directory': '${{ github.workspace }}', 'run': RUN}
HOSTED = re.compile(r'(ubuntu|windows|macos|ubicloud)-[A-Za-z0-9._-]+')


def jobs(text):
    root = yaml.compose(text)
    if not isinstance(root, yaml.MappingNode):
        return []
    node = next((v for k, v in root.value if k.value == 'jobs'), None)
    if not isinstance(node, yaml.MappingNode):
        return []
    data = yaml.safe_load(text)['jobs']
    return [(k.value, k.start_mark.line + 1, data[k.value]) for k, _ in node.value]


def hosted(runs_on):
    labels = [runs_on] if isinstance(runs_on, str) else runs_on
    return (isinstance(labels, list) and bool(labels)
            and all(isinstance(label, str) and HOSTED.fullmatch(label) for label in labels))


def violation(job):
    steps = job.get('steps') or []
    checkout = next((i for i, s in enumerate(steps)
                     if isinstance(s, dict) and str(s.get('uses', '')).strip().startswith('actions/checkout@')), None)
    if checkout is None:
        return None
    allowed = [STEP]
    if 'if' in steps[checkout]:
        allowed.append({**STEP, 'if': steps[checkout]['if']})
    reset = next((i for i, s in enumerate(steps) if s in allowed), None)
    if reset is None:
        return 'has no'
    if reset > checkout:
        return 'runs actions/checkout before its'
    return None


def violations(root):
    root = Path(root)
    out = []
    for wf in sorted((root / '.github/workflows').glob('*.y*ml')):
        for name, line, job in jobs(wf.read_text()):
            if not isinstance(job, dict) or hosted(job.get('runs-on')):
                continue
            found = violation(job)
            if found:
                out.append(f'{wf.relative_to(root).as_posix()}:{line} job {name} {found} "{NAME}" step')
    return out


if __name__ == '__main__':
    found = violations(Path(__file__).resolve().parents[2])
    for v in found:
        print(v)
    if found:
        print('a self-hosted runner reuses the workspace: put this step, with no other keys, before the first '
              'actions/checkout of each job:')
        print(yaml.safe_dump([STEP], sort_keys=False, width=1000))
        sys.exit(1)
