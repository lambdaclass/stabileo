#!/usr/bin/env python3
"""Plants known defects in the product, one at a time, and says whether the differential suite sees each.

    mutate.py [--only M03,M04] [--runner "<command>"]

Each mutation replaces a text that must occur exactly once, runs the fast tier and restores the file.
The mutations of area `harness` are planted in the comparison and in the evidence gate themselves; those
of the gate name their own runner.
A run counts as a detection only when tests ran and failed: a start-up error, a compile error or a
timeout is reported as invalid. The bank is checked before and after, so a mutation of the product
cannot have moved the reference. Results in out/mutations.json.
"""
import argparse
import hashlib
import json
import os
import re
import shlex
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(ROOT))
DEFAULT = 'make test.web.unit.production FILE=src/lib/code-differential VITEST_WORKERS=2'
BROKEN = re.compile(r'Startup Error|transport invoke timed out|Cannot find module|SyntaxError|Transform failed|No test files found|Test timed out')


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def bank_is_fresh():
    return subprocess.run([sys.executable, '-B', os.path.join(ROOT, 'reference', 'build.py'), '--check'], capture_output=True).returncode == 0


def run(runner, label, out_dir):
    start = time.time()
    done = subprocess.run(shlex.split(runner), cwd=REPO, capture_output=True, text=True)
    text = done.stdout + done.stderr
    with open(os.path.join(out_dir, label + '.txt'), 'w') as f:
        f.write(text)
    tests = re.search(r'Tests\s+(.*)', text)
    failed = sorted(set(re.findall(r'^\s+[×✗]\s+(.*?)\s+\d+ms', text, re.M)))
    summary = tests.group(1).strip() if tests else ''
    ran = bool(re.search(r'\d+ (passed|failed)', summary))
    python = re.search(r'^Ran (\d+) tests?', text, re.M)
    if not tests and python:
        failed = sorted(set(re.findall(r'^(?:FAIL|ERROR): (\S+)', text, re.M)))
        summary = '%s ran, %d failed' % (python.group(1), len(failed))
        ran = int(python.group(1)) > 0
    return dict(exit=done.returncode, tests=summary, failed=failed[:20], invalid=bool(BROKEN.search(text)) or not ran, seconds=round(time.time() - start))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only')
    ap.add_argument('--runner', default=DEFAULT)
    args = ap.parse_args()
    out_dir = os.path.join(ROOT, 'out', 'mutations')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(HERE, 'mutations.json')) as f:
        mutations = json.load(f)['mutations']
    if args.only:
        mutations = [m for m in mutations if m['id'] in args.only.split(',')]
    if not bank_is_fresh():
        raise SystemExit('the bank is out of date before any mutation')
    report = dict(runner=args.runner, base=run(args.runner, 'base', out_dir), mutations=[])
    if report['base']['exit'] != 0 or report['base']['invalid']:
        raise SystemExit('the suite does not pass before any mutation: %s' % report['base'])
    for m in mutations:
        path = os.path.join(REPO, m['file'])
        with open(path, encoding='utf-8') as f:
            original = f.read()
        before = sha(path)
        entry = dict(m)
        if original.count(m['from']) != 1:
            entry.update(outcome='invalid', why='the text to mutate occurs %d times' % original.count(m['from']))
        else:
            try:
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(original.replace(m['from'], m['to']))
                fresh = bank_is_fresh()
                result = run(m.get('runner', args.runner), m['id'], out_dir)
            finally:
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(original)
            entry.update(result, referenceUntouched=fresh, restored=sha(path) == before)
            entry['outcome'] = 'invalid' if result['invalid'] or not fresh or not entry['restored'] else 'detected' if result['exit'] != 0 and result['failed'] else 'survived'
        report['mutations'].append(entry)
        print('%s %-9s %-10s %s | %s' % (m['id'], m['area'], entry['outcome'], entry.get('tests', entry.get('why', '')), m['what']), flush=True)
        with open(os.path.join(ROOT, 'out', 'mutations.json'), 'w') as f:
            json.dump(report, f, indent=1, ensure_ascii=False)
    counted = [m for m in report['mutations'] if m['outcome'] != 'invalid']
    print('%d of %d detected, %d invalid' % (sum(m['outcome'] == 'detected' for m in counted), len(counted), len(report['mutations']) - len(counted)))
    return 0 if all(m['outcome'] == 'detected' for m in counted) and counted else 1


if __name__ == '__main__':
    sys.exit(main())
