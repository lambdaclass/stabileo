#!/usr/bin/env python3
"""The evidence gate on small repositories built for each case: what it owes, what it excepts, who may approve."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gate  # noqa: E402

ROOT = 'testing/code-differential'
with open(os.path.join(HERE, 'paths.json')) as f:
    PATHS = json.load(f)
POLICY = dict(minimumPermission='write', approvers=[])
PERU = 'web/src/lib/codes/peru/pe-combinations.ts'
STEEL = 'web/src/lib/engine/codes/argentina/cirsoc301.ts'
CONCRETE = 'web/src/lib/engine/codes/argentina/cirsoc201-beam-kernel.ts'


def case(ident, area, code, value, tol=0.01):
    return dict(id=ident, area=area, code=code, tier='fast', group='g', inputs=dict(L=4), hypotheses=['h'], load={}, checks=['c'], evidence='numeric',
                expect=[dict(quantity='capacity', kind='resistance', unit='kN', value=value, tolRel=tol, clause='E3', source='aisc-360-22')])


def bank(area, cases):
    return dict(schema=1, area=area, checks=['c'], verdictBand=4.0, tolerances={'steel.buckling': dict(rel=0.01, why='w')}, cases=cases)


START = {
    'bank/steel.json': bank('steel', [case('steel/a/aisc360-22', 'steel', 'aisc360-22', 580.0), case('steel/b/aisc360-22', 'steel', 'aisc360-22', 300.0), case('steel/a/en1993-1-1', 'steel', 'en1993-1-1', 559.0)]),
    'bank/loads.json': bank('loads', [case('loads/building/peru', 'loads', 'peru', 304.2)]),
    'known.json': dict(schema=2, known=[dict(id='D-9.capacity', quantity='capacity', outcome='unsafe', classification='product-defect', note='n', rows=[dict(case='steel/b/aisc360-22', observed=330.0)])]),
    'baseline.json': dict(schema=2, grandfatheredClaims=[], entries={'aisc360-22': dict(status='differential', comparisons=2, covered=['c'], known=['steel/b/aisc360-22 · capacity · unsafe'], gaps=[])}),
    'sources.json': dict(schema=1, sources=[dict(id='aisc-360-22', access='memory', read=[])]),
    'tools/paths.json': PATHS, 'tools/policy.json': POLICY, 'tools/gate.py': open(os.path.join(HERE, 'gate.py')).read(),
}

FAKE_GH = '''#!/usr/bin/env bash
set -euo pipefail
filter=
endpoint=
while [ $# -gt 0 ]; do
  case $1 in
    api|--paginate) ;;
    --jq) shift; filter=$1 ;;
    *) endpoint=$1 ;;
  esac
  shift
done
file="$FAKE_GH_DATA/$(tr / _ <<<"$endpoint").json"
[ -f "$file" ] || { echo "gh: Not Found ($endpoint)" >&2; exit 1; }
if [ -n "$filter" ]; then jq -r -c "$filter" "$file"; else cat "$file"; fi
'''


class Sandbox:
    def __init__(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = self.dir.name
        self.git('init', '-q', '-b', 'main')
        self.write({ROOT + '/' + k: v for k, v in START.items()})
        self.write({PERU: 'export const live = 1.7;\n', STEEL: 'export const phi = 0.9;\n', 'docs/note.md': 'a\n', 'web/src/lib/bridge/checks.ts': 'export const k = 1;\n'})
        self.base = self.commit('base')
        self.repo = gate.Repo(self.path)

    def git(self, *args):
        return subprocess.run(['git', '-C', self.path, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', *args], check=True, capture_output=True, text=True).stdout.strip()

    def write(self, files):
        for rel, content in files.items():
            full = os.path.join(self.path, rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, 'w') as f:
                f.write(content if isinstance(content, str) else json.dumps(content, indent=1, sort_keys=True))

    def data(self, rel):
        with open(os.path.join(self.path, ROOT, rel)) as f:
            return json.load(f)

    def commit(self, message, trailer=None):
        self.git('add', '-A')
        self.git('commit', '-q', '--allow-empty', '-m', message, *(['-m', trailer] if trailer else []))
        return self.git('rev-parse', 'HEAD')

    def trunk_from_before_the_gate(self):
        """A trunk whose first commit holds the product without the gate and whose second brings it."""
        self.git('checkout', '-q', '--orphan', 'trunk')
        shutil.rmtree(os.path.join(self.path, ROOT))
        old = self.commit('before the gate')
        self.write({ROOT + '/' + k: v for k, v in START.items()})
        return old, self.commit('the gate arrives')

    def judge(self, pr=None, base=None, head='HEAD', policy=POLICY):
        return gate.decide(self.repo, base or self.base, head, PATHS, policy, pr)

    def pr(self, reviews=(), author='ana', commits=('ana',), permissions=None, head=None):
        return dict(author=author, head=head or self.git('rev-parse', 'HEAD'), commit_logins=list(commits), reviews=list(reviews),
                    permissions=permissions if permissions is not None else {'ben': 'write', 'ana': 'admin', 'cat': 'read'})

    def review(self, login, state='APPROVED', commit=None, kind='User', when='2026-12-30T20:00:00Z'):
        return dict(id=1, login=login, type=kind, state=state, commit_id=commit or self.git('rev-parse', 'HEAD'), submitted_at=when)


def exceptions(result):
    return [line[4:] for line in result[0] if line.startswith('  - ')]


class Owed(unittest.TestCase):
    def setUp(self):
        self.s = Sandbox()
        self.addCleanup(self.s.dir.cleanup)

    def test_a_change_with_no_code_logic_owes_nothing(self):
        self.s.write({'docs/note.md': 'b\n', 'web/src/components/X.svelte': '<p/>\n', 'web/src/lib/codes/peru/__tests__/pe.test.ts': 'x\n'})
        self.s.commit('docs')
        lines, failures = self.s.judge()
        self.assertEqual((exceptions((lines, failures)), failures), ([], []))

    def test_logic_alone_is_an_exception(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        self.s.commit('logic')
        found = exceptions(self.s.judge())
        self.assertEqual(len(found), 1)
        self.assertIn('code logic of loads (peru)', found[0])

    def test_evidence_of_another_code_does_not_pay_for_it(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        steel = self.s.data('bank/steel.json')
        steel['cases'].append(case('steel/c/en1993-1-1', 'steel', 'en1993-1-1', 100.0))
        self.s.write({ROOT + '/bank/steel.json': steel})
        self.s.commit('logic with someone else\'s evidence')
        self.assertTrue(any('code logic of loads (peru)' in e for e in exceptions(self.s.judge())))

    def test_each_file_of_a_shared_directory_answers_for_its_own_material(self):
        for path, area in ((STEEL, 'steel'), (CONCRETE, 'concrete'), ('engine/src/postprocess/cirsoc201_section.rs', 'concrete'),
                           ('web/src/lib/engine/codes/argentina/cirsoc303.ts', 'modules'), ('web/src/lib/engine/codes/brazil/nbr7190/member.ts', 'modules'), ('web/src/lib/engine/codes/brazil/nbr8800/member.ts', 'steel')):
            self.assertEqual([scope[0] for scope in gate.scopes_of([path], PATHS)], [area], path)

    def test_a_concrete_change_is_paid_by_a_concrete_case_and_not_by_a_steel_one(self):
        self.s.write({ROOT + '/bank/concrete.json': bank('concrete', [case('concrete/a/cirsoc201-2025', 'concrete', 'cirsoc201-2025', 90.0)]), CONCRETE: 'export const phi = 0.9;\n'})
        base = self.s.commit('a concrete bank')
        steel = self.s.data('bank/steel.json')
        steel['cases'].append(case('steel/c/aisc360-22', 'steel', 'aisc360-22', 10.0))
        self.s.write({CONCRETE: 'export const phi = 0.8;\n', ROOT + '/bank/steel.json': steel})
        self.s.commit('concrete logic, steel case')
        self.assertEqual(exceptions(self.s.judge(base=base)), ['code logic of concrete (aci318-19, cirsoc201-2025) changed with no case added, changed or retired for it: ' + CONCRETE])
        concrete = self.s.data('bank/concrete.json')
        concrete['cases'].append(case('concrete/b/cirsoc201-2025', 'concrete', 'cirsoc201-2025', 70.0))
        self.s.write({ROOT + '/bank/concrete.json': concrete})
        self.s.commit('its case')
        self.assertEqual(self.s.judge(base=base)[1], [])

    def test_a_file_written_again_with_the_same_cases_does_not_pay_for_it(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        loads = self.s.data('bank/loads.json')
        with open(os.path.join(self.s.path, ROOT, 'bank/loads.json'), 'w') as f:
            f.write(json.dumps(loads, indent=4))
        self.s.commit('logic with a rewritten file')
        self.assertTrue(any('code logic of loads (peru)' in e for e in exceptions(self.s.judge())))

    def test_a_case_for_that_code_pays_for_it(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        loads = self.s.data('bank/loads.json')
        loads['cases'].append(case('loads/roof/peru', 'loads', 'peru', 50.0))
        self.s.write({ROOT + '/bank/loads.json': loads})
        self.s.commit('logic with its case')
        self.assertEqual(self.s.judge(), (self.s.judge()[0], []))
        self.assertEqual(exceptions(self.s.judge()), [])

    def test_a_fix_that_retires_its_recorded_difference_pays_for_it(self):
        self.s.write({STEEL: 'export const phi = 0.85;\n'})
        known = self.s.data('known.json')
        known['known'] = []
        baseline = self.s.data('baseline.json')
        baseline['entries']['aisc360-22']['known'] = []
        self.s.write({ROOT + '/known.json': known, ROOT + '/baseline.json': baseline})
        self.s.commit('fix')
        self.assertEqual(exceptions(self.s.judge()), [])

    def test_a_module_with_no_case_in_the_bank_is_named_and_owes_nothing(self):
        self.s.write({'web/src/lib/bridge/checks.ts': 'export const k = 2;\n'})
        self.s.commit('bridge')
        lines, failures = self.s.judge()
        self.assertEqual(failures, [])
        self.assertTrue(any(line.startswith('Not covered: modules (bridge)') for line in lines))


class Bootstrap(unittest.TestCase):
    def test_the_change_that_brings_the_gate_has_nothing_earlier_to_be_held_to(self):
        s = Sandbox()
        self.addCleanup(s.dir.cleanup)
        tree = s.git('hash-object', '-t', 'tree', '-w', '/dev/null')
        empty = s.git('commit-tree', tree, '-m', 'before the gate')
        s.git('checkout', '-q', '-b', 'first', empty)
        s.write({ROOT + '/' + k: v for k, v in START.items()})
        s.commit('the gate arrives')
        lines, failures = s.judge(base=empty)
        self.assertEqual(failures, [])
        self.assertIn('has no evidence gate yet', lines[0])


class LeftBeforeTheGate(unittest.TestCase):
    def setUp(self):
        self.s = Sandbox()
        self.addCleanup(self.s.dir.cleanup)
        self.old, self.gated = self.s.trunk_from_before_the_gate()
        self.s.git('checkout', '-q', '-b', 'late', self.old)

    def test_logic_that_has_cases_in_the_bank_of_the_base_fails_until_the_base_is_merged(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        self.s.commit('logic', 'Code-Exception: renamed, no number changes')
        lines, failures = self.s.judge(self.s.pr([self.s.review('ben')]), base=self.gated)
        self.assertEqual(exceptions((lines, failures)), ['code logic of loads (peru): ' + PERU])
        self.assertEqual(len(failures), 1)
        self.assertIn('bring the base (%s) into the branch' % self.gated, failures[0])

    def test_a_change_with_no_code_logic_owes_nothing(self):
        self.s.write({'docs/note.md': 'b\n'})
        self.s.commit('docs')
        lines, failures = self.s.judge(base=self.gated)
        self.assertEqual(failures, [])
        self.assertIn('changes no code logic that has cases in the bank', lines[0])

    def test_nothing_is_written_under_the_gate_from_before_it(self):
        self.s.write({ROOT + '/bank/another.json': bank('steel', [])})
        self.s.commit('validation data')
        lines, failures = self.s.judge(self.s.pr([self.s.review('ben')]), base=self.gated)
        self.assertEqual(exceptions((lines, failures)), ['the validation data or the gate itself: ' + ROOT + '/bank/another.json'])
        self.assertIn('bring the base', failures[0])

    def test_nor_does_logic_of_a_module_with_no_case_in_the_bank(self):
        self.s.write({'web/src/lib/bridge/checks.ts': 'export const k = 2;\n'})
        self.s.commit('bridge')
        self.assertEqual(self.s.judge(base=self.gated)[1], [])

    def test_with_the_base_merged_it_is_judged_as_any_other(self):
        self.s.write({PERU: 'export const live = 1.6;\n'})
        self.s.commit('logic')
        self.s.git('merge', '-q', '--no-ff', '-m', 'take the trunk in', 'trunk')
        result = self.s.judge(base=self.gated)
        self.assertEqual(exceptions(result), ['code logic of loads (peru) changed with no case added, changed or retired for it: ' + PERU])
        loads = self.s.data('bank/loads.json')
        loads['cases'].append(case('loads/roof/peru', 'loads', 'peru', 1.0))
        self.s.write({ROOT + '/bank/loads.json': loads})
        self.s.commit('a case')
        self.assertEqual(self.s.judge(base=self.gated), (['1 normative files, 1 cases added or changed, 0 recorded differences retired.', 'Nothing here is an exception to the validation policy.'], []))


class Exceptions(unittest.TestCase):
    def setUp(self):
        self.s = Sandbox()
        self.addCleanup(self.s.dir.cleanup)

    def change(self, rel, edit, message='change'):
        data = self.s.data(rel)
        edit(data)
        self.s.write({ROOT + '/' + rel: data})
        self.s.commit(message)
        return exceptions(self.s.judge())

    def test_a_case_removed_and_a_baseline_lowered(self):
        steel = self.s.data('bank/steel.json')
        steel['cases'] = [c for c in steel['cases'] if c['id'] != 'steel/a/aisc360-22']
        baseline = self.s.data('baseline.json')
        baseline['entries']['aisc360-22']['comparisons'] = 1
        self.s.write({ROOT + '/bank/steel.json': steel, ROOT + '/baseline.json': baseline})
        self.s.commit('less coverage')
        found = exceptions(self.s.judge())
        self.assertIn('a case removed from the bank: steel/a/aisc360-22', found)
        self.assertIn('baseline: aisc360-22 goes from 2 to 1 comparisons', found)

    def test_a_baseline_that_admits_a_new_difference_in_its_own_change(self):
        def edit(b):
            b['entries']['aisc360-22']['known'].append('steel/a/aisc360-22 · capacity · unsafe')
        self.assertEqual(self.change('baseline.json', edit), ['baseline: aisc360-22 admits a difference it did not name: steel/a/aisc360-22 · capacity · unsafe'])

    def test_a_code_listed_as_compared_without_all_its_evidence(self):
        new = dict(status='differential', comparisons=1, covered=['c'], known=[])
        self.assertEqual(self.change('baseline.json', lambda b: b['entries'].update({'csa-s16': dict(new, gaps=['no numeric comparison'])})), ['baseline: csa-s16 is listed as compared with no numeric comparison'])
        self.assertEqual(self.change('baseline.json', lambda b: b['entries'].update({'csa-s16': new})), ['baseline: csa-s16 does not say what its evidence lacks'])
        self.assertEqual(self.change('baseline.json', lambda b: b['entries'].update({'csa-s16': dict(new, gaps=[])})), [])

    def test_a_code_in_force_whose_evidence_loses_ground(self):
        self.assertEqual(self.change('baseline.json', lambda b: b['entries']['aisc360-22'].update(gaps=['no source read against its text'])), ['baseline: aisc360-22 is listed as compared with no source read against its text'])

    def test_a_claim_newly_exempted(self):
        self.assertEqual(self.change('baseline.json', lambda b: b['grandfatheredClaims'].append('nec15-hail')), ['claims newly exempted from the bank: nec15-hail'])

    def test_a_recorded_value_that_changes(self):
        def edit(k):
            k['known'][0]['rows'][0]['observed'] = 400.0
        self.assertEqual(self.change('known.json', edit), ['D-9.capacity: the recorded value of steel/b/aisc360-22 changed from 330.0 to 400.0'])

    def test_a_case_or_an_entry_added_to_the_record(self):
        def edit(k):
            k['known'][0]['rows'].append(dict(case='steel/a/aisc360-22', observed=600.0))
            k['known'].append(dict(id='D-10.capacity', quantity='capacity', outcome='unsafe', classification='pending-review', note='n', rows=[dict(case='steel/a/en1993-1-1', observed=600.0)]))
        found = self.change('known.json', edit)
        self.assertIn('D-9.capacity: a case added to the record: steel/a/aisc360-22', found)
        self.assertIn('a difference added to the record: D-10.capacity (unsafe, 1 rows)', found)

    def test_a_seeded_pattern_added(self):
        def edit(k):
            k['known'][0]['seeded'] = dict(case='steel/*', diff=[0.01, 0.5], why='w')
        self.assertEqual(self.change('known.json', edit), ['D-9.capacity: the seeded pattern or its bounds changed'])

    def test_an_expected_value_or_a_tolerance_that_changes(self):
        def edit(b):
            b['cases'][0]['expect'][0]['value'] = 600.0
            b['cases'][1]['expect'][0]['tolRel'] = 0.05
        found = self.change('bank/steel.json', edit)
        self.assertTrue(any('steel/a/aisc360-22 · capacity: expected value changed from 580.0 to 600.0' in e for e in found))
        self.assertTrue(any('steel/b/aisc360-22 · capacity: tolerance raised from 0.01 to 0.05' in e for e in found))

    def test_a_tighter_tolerance_and_a_new_case_are_not(self):
        def edit(b):
            b['cases'][1]['expect'][0]['tolRel'] = 0.005
            b['cases'].append(case('steel/d/aisc360-22', 'steel', 'aisc360-22', 10.0))
        self.assertEqual(self.change('bank/steel.json', edit), [])

    def test_a_source_reclassified(self):
        def edit(s):
            s['sources'][0]['access'] = 'text-read'
            s['sources'].append(dict(id='new', access='text-read', read=['1']))
        self.assertEqual(self.change('sources.json', edit), ['source aisc-360-22 reclassified from memory to text-read', 'source new enters as read against the text'])

    def test_the_gate_or_its_policy_changed(self):
        self.s.write({ROOT + '/tools/policy.json': dict(minimumPermission='read', approvers=['ana'])})
        self.s.commit('policy')
        self.assertEqual(exceptions(self.s.judge()), ['the gate or its policy changed: testing/code-differential/tools/policy.json'])


class Approval(unittest.TestCase):
    def setUp(self):
        self.s = Sandbox()
        self.addCleanup(self.s.dir.cleanup)
        self.s.write({PERU: 'export const live = 1.6;\n'})
        self.old = self.s.commit('logic')

    def declare(self):
        return self.s.commit('declare', 'Code-Exception: the factor is renamed, no number changes')

    def test_the_author_cannot_state_it_and_be_done(self):
        self.declare()
        _, failures = self.s.judge()
        self.assertEqual(failures, ['no pull request data: an exception cannot be approved from a local run'])
        _, failures = self.s.judge(self.s.pr())
        self.assertEqual(len(failures), 1)
        self.assertIn('no independent approval', failures[0])

    def test_nor_approve_it(self):
        self.declare()
        _, failures = self.s.judge(self.s.pr([self.s.review('ana')]))
        self.assertIn('ana wrote the pull request or one of its commits', failures[0])
        _, failures = self.s.judge(self.s.pr([self.s.review('Ben')], commits=('ana', 'ben')))
        self.assertIn('ben wrote the pull request or one of its commits', failures[0])

    def test_an_approval_of_an_earlier_commit_does_not_carry_over(self):
        self.declare()
        _, failures = self.s.judge(self.s.pr([self.s.review('ben', commit=self.old)]))
        self.assertIn('ben approved %s, not the head' % self.old[:10], failures[0])

    def test_nor_one_from_somebody_without_write_access_or_from_a_bot(self):
        self.declare()
        _, failures = self.s.judge(self.s.pr([self.s.review('cat'), self.s.review('dependabot[bot]', kind='Bot'), self.s.review('dan')]))
        for part in ('cat has no write access', 'dependabot[bot] is not a person', 'dan has no write access'):
            self.assertIn(part, failures[0])

    def test_nor_one_withdrawn(self):
        self.declare()
        reviews = [self.s.review('ben', when='2026-12-30T20:00:00Z'), self.s.review('ben', state='CHANGES_REQUESTED', when='2026-12-30T21:00:00Z')]
        _, failures = self.s.judge(self.s.pr(reviews))
        self.assertIn('no independent approval', failures[0])

    def test_an_independent_approval_of_the_head_with_the_reason_stated_passes(self):
        self.declare()
        lines, failures = self.s.judge(self.s.pr([self.s.review('ben')]))
        self.assertEqual(failures, [])
        self.assertTrue(any(line.startswith('Approved by ben') for line in lines))

    def test_an_approval_without_the_stated_reason_does_not(self):
        _, failures = self.s.judge(self.s.pr([self.s.review('ben')]))
        self.assertEqual(failures, ['no commit states the reason: add a trailer  Code-Exception: <why>'])

    def test_the_policy_that_counts_is_the_one_handed_in(self):
        self.declare()
        _, failures = self.s.judge(self.s.pr([self.s.review('ben')]), policy=dict(minimumPermission='write', approvers=['eva']))
        self.assertIn('ben is not among the approvers of policy.json', failures[0])

    def test_data_of_another_head_are_refused(self):
        self.declare()
        _, failures = self.s.judge(self.s.pr([self.s.review('ben')], head=self.old))
        self.assertTrue(any('the pull request data are of' in f for f in failures))


class Queue(unittest.TestCase):
    def test_each_pull_request_of_a_merge_group_is_judged_on_its_own_range(self):
        s = Sandbox()
        self.addCleanup(s.dir.cleanup)
        s.git('checkout', '-q', '-b', 'a')
        s.write({'docs/note.md': 'b\n'})
        a = s.commit('docs')
        s.git('checkout', '-q', 'main')
        s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from x/a', 'a')
        first = s.git('rev-parse', 'HEAD')
        s.git('checkout', '-q', '-b', 'b', s.base)
        s.write({PERU: 'export const live = 1.6;\n'})
        b = s.commit('logic')
        s.git('checkout', '-q', 'main')
        s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from x/b', 'b')
        second = s.git('rev-parse', 'HEAD')
        steps = s.git('rev-list', '--first-parent', '--reverse', '%s..%s' % (s.base, second)).split()
        self.assertEqual(steps, [first, second])
        self.assertEqual(s.judge(s.pr(head=a), base=first + '^1', head=a)[1], [])
        failures = s.judge(s.pr(head=b), base=second + '^1', head=b)[1]
        self.assertEqual(len(failures), 2)
        self.assertEqual(exceptions(s.judge(s.pr(head=b), base=second + '^1', head=b)), ['code logic of loads (peru) changed with no case added, changed or retired for it: ' + PERU])


class Wrapper(unittest.TestCase):
    """evidence-ci.sh end to end, with the gate of the base revision and a gh that answers from files."""

    def setUp(self):
        self.s = Sandbox()
        self.addCleanup(self.s.dir.cleanup)
        self.gh = tempfile.TemporaryDirectory()
        self.addCleanup(self.gh.cleanup)
        tool = os.path.join(self.gh.name, 'gh')
        with open(tool, 'w') as f:
            f.write(FAKE_GH)
        os.chmod(tool, 0o755)

    def answer(self, number, head, reviews, author='ana'):
        base = 'repos_o_r_pulls_%d' % number
        files = {
            base: dict(number=number, user=dict(login=author), head=dict(sha=head)),
            base + '_commits': [dict(author=dict(login=author), committer=dict(login='web-flow'))],
            base + '_reviews': [dict(id=7, user=dict(login=r, type='User'), state='APPROVED', commit_id=head, submitted_at='2026-12-30T20:00:00Z') for r in reviews],
            'repos_o_r_collaborators_ben_permission': dict(permission='write'),
            'repos_o_r_collaborators_ana_permission': dict(permission='admin'),
        }
        for name, content in files.items():
            with open(os.path.join(self.gh.name, name + '.json'), 'w') as f:
                json.dump(content, f)

    def run_wrapper(self, *args):
        env = dict(os.environ, PATH=self.gh.name + os.pathsep + os.environ['PATH'], FAKE_GH_DATA=self.gh.name, GH_REPO='o/r', GH_TOKEN='x')
        return subprocess.run(['bash', os.path.join(HERE, 'evidence-ci.sh'), *args], cwd=self.s.path, env=env, capture_output=True, text=True)

    def exception(self, branch):
        self.s.git('checkout', '-q', '-b', branch, self.s.base)
        self.s.write({PERU: 'export const live = 1.6;\n'})
        return self.s.commit('logic', 'Code-Exception: renamed, no number changes')

    def test_a_pull_request_is_judged_with_its_reviews(self):
        head = self.exception('b')
        self.answer(2, head, [])
        refused = self.run_wrapper('pr', self.s.base, 'HEAD', '2')
        self.assertEqual(refused.returncode, 1, refused.stdout + refused.stderr)
        self.assertIn('no independent approval', refused.stderr)
        self.answer(2, head, ['ana'])
        self.assertEqual(self.run_wrapper('pr', self.s.base, 'HEAD', '2').returncode, 1)
        self.answer(2, head, ['ben'])
        approved = self.run_wrapper('pr', self.s.base, 'HEAD', '2')
        self.assertEqual(approved.returncode, 0, approved.stdout + approved.stderr)
        self.assertIn('Approved by ben in review 7', approved.stdout)

    def test_the_gate_that_judges_is_the_one_of_the_base(self):
        head = self.exception('b')
        self.s.write({ROOT + '/tools/gate.py': 'import sys\nsys.exit(0)\n', ROOT + '/tools/policy.json': dict(minimumPermission='read', approvers=[])})
        head = self.s.commit('a gate that passes everything')
        self.answer(2, head, [])
        result = self.run_wrapper('pr', self.s.base, 'HEAD', '2')
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('the gate or its policy changed: testing/code-differential/tools/gate.py', result.stdout)

    def test_a_base_without_the_gate_is_not_judged_by_the_pull_request(self):
        tree = self.s.git('hash-object', '-t', 'tree', '-w', '/dev/null')
        old = self.s.git('commit-tree', tree, '-m', 'before the gate')
        result = self.run_wrapper('pr', old, 'HEAD', '2')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('has no evidence gate yet', result.stdout)

    def test_a_merge_group_is_judged_pull_request_by_pull_request(self):
        self.s.git('checkout', '-q', '-b', 'a')
        self.s.write({'docs/note.md': 'b\n'})
        a = self.s.commit('docs')
        self.s.git('checkout', '-q', 'main')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from x/a', 'a')
        b = self.exception('b')
        self.s.git('checkout', '-q', 'main')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from x/b', 'b')
        self.answer(1, a, [])
        self.answer(2, b, [])
        refused = self.run_wrapper('queue', self.s.base, 'HEAD')
        self.assertEqual(refused.returncode, 1, refused.stdout + refused.stderr)
        self.assertIn('Pull request #1:', refused.stdout)
        self.assertIn('Pull request #2:', refused.stdout)
        self.answer(1, a, [])
        self.answer(2, b, ['ben'])
        self.assertEqual(self.run_wrapper('queue', self.s.base, 'HEAD').returncode, 0)

    def late(self, files, message='logic'):
        self.s.git('checkout', '-q', '-b', 'late', self.old)
        self.s.write(files)
        return self.s.commit(message, 'Code-Exception: renamed, no number changes')

    def test_a_pull_request_that_left_before_the_gate_is_sent_to_take_the_base_in(self):
        self.old, gated = self.s.trunk_from_before_the_gate()
        head = self.late({PERU: 'export const live = 1.6;\n'})
        self.answer(2, head, ['ben'])
        result = self.run_wrapper('pr', gated, 'HEAD', '2')
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('code logic of loads (peru): ' + PERU, result.stdout)
        self.assertIn('bring the base (%s) into the branch' % gated, result.stderr)

    def test_one_that_left_before_the_gate_and_owes_nothing_passes(self):
        self.old, gated = self.s.trunk_from_before_the_gate()
        head = self.late({'docs/note.md': 'b\n'}, 'docs')
        self.answer(2, head, [])
        result = self.run_wrapper('pr', gated, 'HEAD', '2')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('changes no code logic that has cases in the bank', result.stdout)

    def test_in_a_merge_group_too(self):
        self.old, gated = self.s.trunk_from_before_the_gate()
        head = self.late({PERU: 'export const live = 1.6;\n'})
        self.s.git('checkout', '-q', 'trunk')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from x/late', 'late')
        self.answer(2, head, ['ben'])
        result = self.run_wrapper('queue', gated, 'HEAD')
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('bring the base (%s^1) into the branch' % self.s.git('rev-parse', 'HEAD'), result.stderr)

    def group_where_the_first_brings_the_gate(self, files):
        self.s.git('checkout', '-q', '--orphan', 'trunk')
        shutil.rmtree(os.path.join(self.s.path, ROOT))
        self.old = self.s.commit('before the gate')
        self.s.git('checkout', '-q', '-b', 'gate')
        self.s.write({ROOT + '/' + k: v for k, v in START.items()})
        first = self.s.commit('the gate arrives')
        self.s.git('checkout', '-q', 'trunk')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #1 from x/gate', 'gate')
        second = self.late(files)
        self.s.git('checkout', '-q', 'trunk')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from x/late', 'late')
        self.answer(1, first, [])
        self.answer(2, second, ['ben'])
        return self.run_wrapper('queue', self.old, 'HEAD')

    def test_a_group_whose_first_pull_request_brings_the_gate_holds_the_second_to_it(self):
        result = self.group_where_the_first_brings_the_gate({PERU: 'export const live = 1.6;\n'})
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        first, second = result.stdout.split('Pull request #2:')
        self.assertIn('has no evidence gate yet', first)
        self.assertIn('code logic of loads (peru): ' + PERU, second)

    def test_and_lets_through_a_second_that_owes_nothing(self):
        result = self.group_where_the_first_brings_the_gate({'docs/note.md': 'b\n'})
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('changes no code logic that has cases in the bank', result.stdout)

    def test_a_merge_group_whose_merge_is_not_of_the_current_head_is_refused(self):
        b = self.exception('b')
        self.s.git('checkout', '-q', 'main')
        self.s.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #2 from x/b', 'b')
        self.answer(2, 'f' * 40, ['ben'])
        result = self.run_wrapper('queue', self.s.base, 'HEAD')
        self.assertEqual(result.returncode, 1)
        self.assertIn('whose approval applies is unknown', result.stdout)


if __name__ == '__main__':
    unittest.main()
