import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RcSteps from '../RcSteps.svelte';
import { setLocale, tAt } from '../../../../lib/i18n/store.svelte';
import { engineText } from '../../../../lib/rc-sheets/criteria';
import { aciDeflection, type DeflectionInput } from '../../../../lib/rc-sheets/deflection';
import { crackedInertia, effectiveInertia } from '../../../../lib/codes/cirsoc201/effective-inertia';
import { makeFmt } from '../../../../lib/rc-sheets/format';

const MECH = { crackedInertia, effectiveInertia };
const input = (o: Partial<DeflectionInput>): DeflectionInput => ({
  member: 'beam', section: { b: 0.3, h: 0.3, d: 0.25, dPrime: 0.05, As: 10e-4, AsPrime: 0, AsReq: 9e-4 }, L: 8, ends: 'simple', fc: 25, fy: 420, settings: { supports: 'fragile' }, ...o,
});
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const html = (groups: ReturnType<typeof steps>) => render(RcSteps, { props: { groups } }).body;
const steps = (refusal: DeflectionInput['refusal']) => [aciDeflection(MECH, 'cirsoc').check(input({ refusal }), makeFmt('.')).group];

afterEach(() => setLocale('en'));

describe('a sheet\'s deflection refusal step, rendered, follows the language it is shown in', () => {
  it('translates the engine reason and the label again after a language change, without designing again', () => {
    const groups = steps({ cases: ['L1', 'L2'], message: engineText('Singular stiffness matrix — structure is a mechanism') });
    expect(groups[0]!.steps.at(-1)!.label).toBe('rcSheets.s.defl.notSummed');
    const [en, es] = [tAt('svc.engine.mechanism', 'en'), tAt('svc.engine.mechanism', 'es')];
    expect(en).not.toBe(es);
    setLocale('en');
    const first = html(groups);
    expect(first).toContain(escapeHtml(en));
    expect(first).toContain(escapeHtml(tAt('rcSheets.s.defl.notSummed', 'en')));
    expect(first).not.toContain('{e:');
    setLocale('es');
    const second = html(groups);
    expect(second).toContain(escapeHtml(es));
    expect(second).not.toContain(escapeHtml(en));
    expect(second).toContain(escapeHtml(tAt('rcSheets.s.defl.notSummed', 'es')));
  });

  it('shows the stale combination step with its name and the cases it leaves out in each language', () => {
    const groups = steps({ cases: ['L comp'], combination: '6.16b D + 0.3 L' });
    for (const locale of ['en', 'es'] as const) {
      setLocale(locale);
      const out = html(groups);
      expect(out).toContain(escapeHtml(tAt('rcSheets.s.defl.staleCombination', locale)));
      expect(out).toContain('6.16b D + 0.3 L');
      expect(out).toContain('L comp');
    }
  });
});
