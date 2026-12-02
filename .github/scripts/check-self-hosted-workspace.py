"""Every job that can run on a self-hosted runner clears sparse checkout state before its first checkout.

A non-cone sparse checkout leaves core.sparseCheckout=true in the reused workspace's .git/config, which
actions/checkout's `sparse-checkout disable` does not undo, so later full checkouts get the sparse set alone.
"""
from pathlib import Path
import re
import sys

NAME = 'Clear sparse checkout state from earlier jobs'
RUN = ('rm -f .git/index.lock .git/info/sparse-checkout .git/config.worktree; '
       'git config --file .git/config --unset-all core.sparseCheckout || true')
STEP = [f'- name: {NAME}', 'working-directory: ${{ github.workspace }}', f'run: {RUN}']


def jobs(text):
    lines = text.splitlines()
    start = next((i for i, l in enumerate(lines) if re.match(r'jobs:\s*$', l)), None)
    if start is None:
        return []
    out = []
    for i in range(start + 1, len(lines)):
        m = re.match(r'  ([A-Za-z0-9_-]+):\s*$', lines[i])
        if m:
            out.append((m.group(1), i + 1, []))
        elif out and (lines[i].startswith('   ') or not lines[i].strip()):
            out[-1][2].append(lines[i])
        elif lines[i].strip() and not lines[i].startswith(' '):
            break
    return out


def self_hosted(body):
    runs_on = next((l for l in body if re.match(r'    runs-on:', l)), '')
    return 'self-hosted' in runs_on or '${{' in runs_on


def violation(body):
    lines = [l.strip() for l in body if l.strip() and not l.strip().startswith('#')]
    checkout = next((i for i, l in enumerate(lines) if re.match(r'(- )?uses:\s*actions/checkout@', l)), None)
    if checkout is None:
        return None
    reset = next((i for i in range(len(lines)) if lines[i:i + len(STEP)] == STEP), None)
    if reset is None:
        return 'has no'
    if reset > checkout:
        return 'runs actions/checkout before its'
    return None


def violations(root):
    root = Path(root)
    out = []
    for wf in sorted((root / '.github/workflows').glob('*.y*ml')):
        for name, line, body in jobs(wf.read_text()):
            if not self_hosted(body):
                continue
            found = violation(body)
            if found:
                out.append(f'{wf.relative_to(root).as_posix()}:{line} job {name} {found} "{NAME}" step')
    return out


if __name__ == '__main__':
    found = violations(Path(__file__).resolve().parents[2])
    for v in found:
        print(v)
    if found:
        print('a self-hosted runner reuses the workspace: put this step before the first actions/checkout of each job:')
        print('\n'.join('      ' + ('  ' if i else '') + s for i, s in enumerate(STEP)))
        sys.exit(1)
