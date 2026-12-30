#!/usr/bin/env python3
"""A change to the logic of a design code brings its evidence, and the baseline is not loosened in silence.

    gate.py --base <revision> [--head <revision>]

Fails when the range touches a normative path (paths.json) and no evidence path, unless one of its
commits carries a `Code-Evidence: <why none is due>` trailer. Fails when baseline.json gives ground
(fewer comparisons, a check dropped, a lower status, more differences on record, a longer list of
exempted claims) unless a commit carries `Code-Baseline: <why>`. Checks that the bank is the one
the reference writes.
"""
import argparse
import fnmatch
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('CODE_DIFFERENTIAL_ROOT') or os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(ROOT))
RANK = {'differential': 3, 'experimental': 2, 'reserved': 1, 'unsupported': 0}


def git(*args, check=True):
    out = subprocess.run(['git', '-C', REPO, *args], capture_output=True, text=True)
    if check and out.returncode:
        raise SystemExit('git %s: %s' % (' '.join(args), out.stderr.strip()))
    return out.stdout if out.returncode == 0 else None


def matches(path, globs):
    return any(fnmatch.fnmatchcase(path, g) or (g.endswith('/**') and path.startswith(g[:-2])) for g in globs)


def trailers(base, head, key):
    log = git('log', '--format=%(trailers:key=' + key + ',valueonly,separator=%x1f)%x1e', '%s..%s' % (base, head))
    return [v.strip() for entry in log.split('\x1e') for v in entry.split('\x1f') if v.strip()]


def loosened(was, now):
    out = []
    grown = sorted(set(now.get('grandfatheredClaims', [])) - set(was.get('grandfatheredClaims', [])))
    if grown:
        out.append('claims newly exempted: %s' % ', '.join(grown))
    for option, old in was.get('entries', {}).items():
        new = now.get('entries', {}).get(option)
        if new is None:
            out.append('%s: dropped from the baseline' % option)
            continue
        if RANK[new['status']] < RANK[old['status']]:
            out.append('%s: status %s -> %s' % (option, old['status'], new['status']))
        if new['comparisons'] < old['comparisons']:
            out.append('%s: %d -> %d comparisons' % (option, old['comparisons'], new['comparisons']))
        lost = sorted(set(old['covered']) - set(new['covered']))
        if lost:
            out.append('%s: no longer covers %s' % (option, ', '.join(lost)))
        if new['unsafe'] > old['unsafe']:
            out.append('%s: %d -> %d unsafe differences on record' % (option, old['unsafe'], new['unsafe']))
        if new['otherKnown'] > old['otherKnown']:
            out.append('%s: %d -> %d other differences on record' % (option, old['otherKnown'], new['otherKnown']))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--head', default='HEAD')
    ap.add_argument('--skip-bank', action='store_true')
    args = ap.parse_args()
    failures = []

    if not args.skip_bank:
        check = subprocess.run([sys.executable, '-B', os.path.join(ROOT, 'reference', 'build.py'), '--check'], capture_output=True, text=True)
        if check.returncode:
            failures.append((check.stdout + check.stderr).strip().splitlines()[-1])

    with open(os.path.join(HERE, 'paths.json')) as f:
        paths = json.load(f)
    merge_base = git('merge-base', args.base, args.head).strip()
    changed = [p for p in git('diff', '--name-only', '--no-renames', merge_base, args.head).splitlines() if p]
    normative = [p for p in changed if matches(p, paths['normative']) and not matches(p, paths['excluded'])]
    evidence = [p for p in changed if matches(p, paths['evidence'])]
    if normative and not evidence:
        declared = trailers(merge_base, args.head, 'Code-Evidence')
        if declared:
            print('Code logic changed with no evidence change, declared: %s' % '; '.join(declared))
        else:
            failures.append('code logic changed and nothing under testing/code-differential or web/src/lib/code-differential did:\n  %s\n'
                            'Add or update the cases, the reference and the registry (docs/CODE_VALIDATION.md), or say why none is due in a commit trailer:\n'
                            '  Code-Evidence: <reason>' % '\n  '.join(normative[:20]))
    elif normative:
        print('Code logic and evidence changed together: %d and %d files.' % (len(normative), len(evidence)))
    else:
        print('No code logic in this change.')

    rel = 'testing/code-differential/baseline.json'
    before = git('show', '%s:%s' % (merge_base, rel), check=False)
    if before is not None:
        with open(os.path.join(ROOT, 'baseline.json')) as f:
            gave = loosened(json.loads(before), json.load(f))
        if gave:
            declared = trailers(merge_base, args.head, 'Code-Baseline')
            if declared:
                print('Baseline loosened, declared: %s\n  %s' % ('; '.join(declared), '\n  '.join(gave)))
            else:
                failures.append('the coverage baseline gives ground:\n  %s\nRestore the coverage, or say why in a commit trailer:\n  Code-Baseline: <reason>' % '\n  '.join(gave))

    for failure in failures:
        print('FAIL: ' + failure, file=sys.stderr)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
