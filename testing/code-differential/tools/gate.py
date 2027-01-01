#!/usr/bin/env python3
"""A change to the logic of a design code brings evidence for that code, and no exception to the
validation policy is approved by its own author.

    gate.py --base <revision> [--head <revision>] [--pr-file <json>]

It reads two revisions as data and runs nothing of either. From the diff it works out:

  what is owed    every normative path touched (paths.json) names an area and its codes; the
                  change owes a case added or changed for one of those codes, or a recorded
                  difference of theirs retired. A case of another code, a file rewritten with
                  the same content, or a document do not count.

  the exceptions  code logic with no evidence for its codes; a baseline that gives ground, or
                  that lists a code as compared with a gap in its evidence; a
                  difference added to the record, or one whose recorded value or bounds change;
                  an expected value, a tolerance or a case of the bank changed or removed; a
                  source reclassified; this gate or its policy changed.

A branch that left the base before the gate existed holds no bank to be read against. Where it
changes code logic that has cases in the bank of the base, or writes under this directory, it
fails until the base is merged into it; where it does neither, it owes nothing.

An exception needs two things, and the second cannot come from the author: a commit trailer
that states the reason (`Code-Exception: <why>`), and an approving review of the head commit by
somebody with write access who is neither the author of the pull request nor of any of its
commits (policy.json may narrow who). The pull request's data come in `--pr-file`; without it
an exception cannot be verified and the gate fails.
"""
import argparse
import fnmatch
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT_REL = 'testing/code-differential'
RANK = {'differential': 3, 'experimental': 2, 'reserved': 1, 'unsupported': 0}
PERMISSION = {'admin': 3, 'maintain': 3, 'write': 2, 'triage': 1, 'read': 0, 'none': -1}
AREAS = ('steel', 'concrete', 'loads', 'selection', 'journeys')
POLICY_FILES = ('tools/gate.py', 'tools/paths.json', 'tools/policy.json', 'tools/evidence-ci.sh')
PIN_REL = 1e-6


class Repo:
    def __init__(self, path):
        self.path = path

    def git(self, *args, check=True):
        out = subprocess.run(['git', '-C', self.path, *args], capture_output=True, text=True)
        if out.returncode and check:
            raise SystemExit('git %s: %s' % (' '.join(args), out.stderr.strip()))
        return out.stdout if out.returncode == 0 else None

    def json_at(self, rev, rel, default=None):
        text = self.git('show', '%s:%s/%s' % (rev, ROOT_REL, rel), check=False)
        return json.loads(text) if text is not None else default

    def changed(self, base, head):
        return [p for p in self.git('diff', '--name-only', '--no-renames', base, head).splitlines() if p]

    def trailers(self, base, head, key):
        log = self.git('log', '--format=%(trailers:key=' + key + ',valueonly,separator=%x1f)%x1e', '%s..%s' % (base, head))
        return [v.strip() for entry in log.split('\x1e') for v in entry.split('\x1f') if v.strip()]


def matches(path, globs):
    return any(fnmatch.fnmatchcase(path, g) or (g.endswith('/**') and path.startswith(g[:-2])) for g in globs)


def cases_of(repo, rev):
    out = {}
    for area in AREAS:
        bank = repo.json_at(rev, 'bank/%s.json' % area)
        for case in (bank or {}).get('cases', []):
            out[case['id']] = case
    return out


def same_value(a, b):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        return abs(a - b) <= PIN_REL * max(abs(a), 1e-12)
    return a == b


def expectation_changes(was, now):
    """What changed in the expected rows of a case that both revisions have, as exceptions."""
    out = []
    before = {e['quantity']: e for e in was['expect']}
    after = {e['quantity']: e for e in now['expect']}
    for quantity, old in before.items():
        new = after.get(quantity)
        if new is None:
            out.append('%s no longer expects %s' % (was['id'], quantity))
            continue
        for key in ('value', 'required', 'alternative', 'kind'):
            if not same_value(old.get(key), new.get(key)):
                out.append('%s · %s: expected %s changed from %s to %s' % (was['id'], quantity, key, json.dumps(old.get(key), ensure_ascii=False)[:60], json.dumps(new.get(key), ensure_ascii=False)[:60]))
        if (new.get('tolRel') or 0) > (old.get('tolRel') or 0) * (1 + PIN_REL):
            out.append('%s · %s: tolerance raised from %s to %s' % (was['id'], quantity, old.get('tolRel'), new.get('tolRel')))
    return out


def known_changes(was, now, case_of):
    """Entries and rows added or altered are exceptions; rows retired are returned apart, as evidence."""
    exceptions, retired = [], []
    before = {k['id']: k for k in (was or {}).get('known', []) if 'id' in k}
    after = {k['id']: k for k in (now or {}).get('known', [])}
    for ident, new in after.items():
        old = before.get(ident)
        if old is None:
            exceptions.append('a difference added to the record: %s (%s, %d rows)' % (ident, new['outcome'], len(new['rows'])))
            continue
        for key in ('quantity', 'outcome', 'classification'):
            if old.get(key) != new.get(key):
                exceptions.append('%s: %s changed from %s to %s' % (ident, key, old.get(key), new.get(key)))
        old_rows = {r['case']: r['observed'] for r in old['rows']}
        for row in new['rows']:
            if row['case'] not in old_rows:
                exceptions.append('%s: a case added to the record: %s' % (ident, row['case']))
            elif not same_value(old_rows[row['case']], row['observed']):
                exceptions.append('%s: the recorded value of %s changed from %s to %s' % (ident, row['case'], old_rows[row['case']], row['observed']))
        if old.get('seeded') != new.get('seeded') and new.get('seeded') is not None:
            exceptions.append('%s: the seeded pattern or its bounds changed' % ident)
    for ident, old in before.items():
        kept = {r['case'] for r in after.get(ident, {}).get('rows', [])}
        retired += [case_of[r['case']] for r in old['rows'] if r['case'] not in kept and r['case'] in case_of]
    return exceptions, retired


def baseline_changes(was, now):
    out = []
    if was is None or now is None:
        return out if was is None else ['the baseline was removed']
    for option, new in sorted(now.get('entries', {}).items()):
        old = was.get('entries', {}).get(option, {})
        if new['status'] == 'differential' and 'gaps' not in new:
            out.append('baseline: %s does not say what its evidence lacks' % option)
        for gap in [g for g in new.get('gaps', []) if g not in old.get('gaps', [])]:
            out.append('baseline: %s is listed as compared with %s' % (option, gap))
    grown = sorted(set(now.get('grandfatheredClaims', [])) - set(was.get('grandfatheredClaims', [])))
    if grown:
        out.append('claims newly exempted from the bank: %s' % ', '.join(grown))
    for option, old in was.get('entries', {}).items():
        new = now.get('entries', {}).get(option)
        if new is None:
            out.append('baseline: %s dropped' % option)
            continue
        if RANK[new['status']] < RANK[old['status']]:
            out.append('baseline: %s goes from %s to %s' % (option, old['status'], new['status']))
        if new['comparisons'] < old['comparisons']:
            out.append('baseline: %s goes from %d to %d comparisons' % (option, old['comparisons'], new['comparisons']))
        lost = sorted(set(old['covered']) - set(new['covered']))
        if lost:
            out.append('baseline: %s no longer covers %s' % (option, ', '.join(lost)))
        for ident in sorted(set(new.get('known', [])) - set(old.get('known', []))):
            out.append('baseline: %s admits a difference it did not name: %s' % (option, ident))
    return out


def source_changes(was, now):
    out = []
    before = {s['id']: s for s in (was or {}).get('sources', [])}
    after = {s['id']: s for s in (now or {}).get('sources', [])}
    for ident, old in before.items():
        new = after.get(ident)
        if new is None:
            out.append('source %s removed' % ident)
        elif old.get('access') != new.get('access'):
            out.append('source %s reclassified from %s to %s' % (ident, old.get('access'), new.get('access')))
        elif old.get('read') != new.get('read'):
            out.append('source %s: the clauses given as read changed' % ident)
    for ident, new in after.items():
        if ident not in before and new.get('access') == 'text-read':
            out.append('source %s enters as read against the text' % ident)
    return out


def scopes_of(changed, paths):
    """The normative paths among the changed ones, by (area, codes)."""
    scopes = {}
    for path in changed:
        if matches(path, paths['excluded']):
            continue
        for rule in paths['normative']:
            if matches(path, [rule['glob']]):
                key = (rule['area'], '*' if rule['codes'] == '*' else tuple(sorted(rule['codes'])))
                scopes.setdefault(key, []).append(path)
                break
    return scopes


def within(scope):
    area, codes = scope
    return lambda c: c['area'] == area and (codes == '*' or c['code'] in codes)


def named(scope):
    return 'every code' if scope[1] == '*' else ', '.join(scope[1])


def owed_before_the_gate(repo, base, merge_base, head, paths):
    """A branch that left the base before the gate existed carries no bank of its own: what it owes is read from the bank of the base."""
    bank = list(cases_of(repo, base).values())
    changed = repo.changed(merge_base, head)
    own = [p for p in changed if p.startswith(ROOT_REL + '/')]
    return (['the validation data or the gate itself: %s' % ', '.join(own[:4])] if own else []) + [
        'code logic of %s (%s): %s' % (scope[0], named(scope), ', '.join(files[:4]))
        for scope, files in sorted(scopes_of(changed, paths).items(), key=str) if any(within(scope)(c) for c in bank)]


def analyse(repo, base, head, paths):
    """Returns (owed scopes, exceptions) for the range, from the data of both revisions."""
    merge_base = repo.git('merge-base', base, head).strip()
    changed = repo.changed(merge_base, head)
    scopes = scopes_of(changed, paths)
    before, after = cases_of(repo, merge_base), cases_of(repo, head)
    exceptions = []
    touched = []
    for ident, case in after.items():
        old = before.get(ident)
        if old is None or {k: v for k, v in old.items() if k != 'tier'} != {k: v for k, v in case.items() if k != 'tier'}:
            touched.append(case)
        if old is not None:
            exceptions += expectation_changes(old, case)
    for ident, case in before.items():
        if ident not in after:
            exceptions.append('a case removed from the bank: %s' % ident)
    for area in AREAS:
        was, now = repo.json_at(merge_base, 'bank/%s.json' % area), repo.json_at(head, 'bank/%s.json' % area)
        if was and now:
            if now.get('verdictBand', 0) < was.get('verdictBand', 0):
                exceptions.append('bank/%s: the cases move closer to the limit of each verdict' % area)
            for name, old in was.get('tolerances', {}).items():
                new = now.get('tolerances', {}).get(name)
                if new and new['rel'] > old['rel'] * (1 + PIN_REL):
                    exceptions.append('bank/%s: tolerance %s raised from %s to %s' % (area, name, old['rel'], new['rel']))
    more, retired = known_changes(repo.json_at(merge_base, 'known.json'), repo.json_at(head, 'known.json'), before)
    exceptions += more
    exceptions += baseline_changes(repo.json_at(merge_base, 'baseline.json'), repo.json_at(head, 'baseline.json'))
    exceptions += source_changes(repo.json_at(merge_base, 'sources.json'), repo.json_at(head, 'sources.json'))
    exceptions += ['the gate or its policy changed: %s/%s' % (ROOT_REL, f) for f in POLICY_FILES if '%s/%s' % (ROOT_REL, f) in changed]
    uncovered = []
    for scope, files in sorted(scopes.items(), key=str):
        inside = within(scope)
        if not any(inside(c) for c in before.values()):
            uncovered.append('%s (%s) has no case in the bank yet: nothing is owed for %s' % (scope[0], named(scope), ', '.join(files[:4])))
        elif not any(inside(c) for c in touched + retired):
            exceptions.append('code logic of %s (%s) changed with no case added, changed or retired for it: %s' % (scope[0], named(scope), ', '.join(files[:4])))
    return dict(merge_base=merge_base, normative=sum(len(f) for f in scopes.values()), touched=len(touched), retired=len(retired), exceptions=exceptions, uncovered=uncovered)


def independent_approval(pr, head_sha, policy):
    """The review that approves the exceptions, or the reason there is none."""
    if pr is None:
        return None, 'no pull request data: an exception cannot be approved from a local run'
    if pr.get('head') != head_sha:
        return None, 'the pull request data are of %s and the head is %s' % (pr.get('head'), head_sha)
    authors = {a.lower() for a in [pr.get('author'), *pr.get('commit_logins', [])] if a}
    if not pr.get('author'):
        return None, 'the pull request data name no author'
    floor = PERMISSION[policy.get('minimumPermission', 'write')]
    allowed = {a.lower() for a in policy.get('approvers', [])}
    latest = {}
    for review in sorted(pr.get('reviews', []), key=lambda r: r.get('submitted_at') or ''):
        if review.get('state') in ('APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'):
            latest[(review.get('login') or '').lower()] = review
    refused = []
    for login, review in sorted(latest.items()):
        if review.get('state') != 'APPROVED':
            continue
        if not login or login.endswith('[bot]') or review.get('type', 'User') != 'User':
            refused.append('%s is not a person' % (login or 'an empty login'))
        elif login in authors:
            refused.append('%s wrote the pull request or one of its commits' % login)
        elif review.get('commit_id') != head_sha:
            refused.append('%s approved %s, not the head' % (login, (review.get('commit_id') or '')[:10]))
        elif PERMISSION.get(pr.get('permissions', {}).get(login, 'none'), -1) < floor:
            refused.append('%s has no %s access' % (login, policy.get('minimumPermission', 'write')))
        elif allowed and login not in allowed:
            refused.append('%s is not among the approvers of policy.json' % login)
        else:
            return review, None
    return None, 'no independent approval of %s%s' % (head_sha[:10], ': ' + '; '.join(refused) if refused else '')


def decide(repo, base, head, paths, policy, pr):
    lines, failures = [], []
    if repo.json_at(base, 'tools/paths.json') is None:
        lines.append('%s has no evidence gate yet: there is no earlier state to hold this change to.' % base)
        return lines, failures
    merge_base = repo.git('merge-base', base, head).strip()
    if repo.json_at(merge_base, 'tools/paths.json') is None:
        owed = owed_before_the_gate(repo, base, merge_base, head, paths)
        if not owed:
            lines.append('The branch started at %s, before the evidence gate existed, and changes no code logic that has cases in the bank.' % merge_base[:10])
            return lines, failures
        lines.append('The branch started at %s, before the evidence gate existed, and changes what the gate reads:' % merge_base[:10])
        lines += ['  - ' + o for o in owed]
        failures.append('bring the base (%s) into the branch: what this change owes can only be read against a branch that holds the bank' % base)
        return lines, failures
    result = analyse(repo, base, head, paths)
    head_sha = repo.git('rev-parse', head).strip()
    lines.append('%d normative files, %d cases added or changed, %d recorded differences retired.' % (result['normative'], result['touched'], result['retired']))
    lines += ['Not covered: ' + u for u in result['uncovered']]
    if not result['exceptions']:
        lines.append('Nothing here is an exception to the validation policy.')
        return lines, failures
    lines.append('Exceptions to the validation policy in this change:')
    lines += ['  - ' + e for e in result['exceptions']]
    declared = repo.trailers(result['merge_base'], head, 'Code-Exception')
    if not declared:
        failures.append('no commit states the reason: add a trailer  Code-Exception: <why>')
    else:
        lines.append('Declared: ' + '; '.join(declared))
    review, why = independent_approval(pr, head_sha, policy)
    if review is None:
        failures.append(why)
    else:
        lines.append('Approved by %s in review %s of %s.' % (review['login'], review.get('id', '?'), head_sha[:10]))
    return lines, failures


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--head', default='HEAD')
    ap.add_argument('--repo', default=os.environ.get('CODE_DIFFERENTIAL_REPO') or os.path.dirname(os.path.dirname(os.path.dirname(HERE))))
    ap.add_argument('--pr-file')
    args = ap.parse_args()
    with open(os.path.join(HERE, 'paths.json')) as f:
        paths = json.load(f)
    with open(os.path.join(HERE, 'policy.json')) as f:
        policy = json.load(f)
    pr = None
    if args.pr_file:
        with open(args.pr_file) as f:
            pr = json.load(f)
    lines, failures = decide(Repo(args.repo), args.base, args.head, paths, policy, pr)
    print('\n'.join(lines))
    for failure in failures:
        print('FAIL: ' + failure, file=sys.stderr)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
