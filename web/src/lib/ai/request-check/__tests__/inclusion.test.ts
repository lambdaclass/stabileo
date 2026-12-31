import { beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../../../i18n';
import { checkRequest } from '../compare';
import { readRequest } from '../stated';
import { emptyPlane, place } from './solved';

const check = (text: string, selfWeight: boolean) => {
  const args = { span: 6, q: -10 };
  const snap = place('create_beam', args) as unknown as Record<string, unknown>;
  return checkRequest(text, { name: 'create_beam', input: { interpretation: 'test', ...args } }, snap, 'xy', { selfWeight });
};

beforeEach(async () => { emptyPlane(); await setLocale('en'); });

describe('a load that includes the self-weight is not a load plus the self-weight', () => {
  it.each([
    'Viga biapoyada de 6 m con 10 kN/m incluyendo el peso propio',
    'Viga biapoyada de 6 m con 10 kN/m, peso propio incluido',
    'Viga biapoyada de 6 m con 10 kN/m que incluye el peso propio',
    'Simply supported beam of 6 m with 10 kN/m downward including self-weight.',
    'Simply supported beam of 6 m with 10 kN/m, self-weight included',
    'Viga biapoiada de 6 m com 10 kN/m incluindo o peso próprio.',
    'Viga biapoiada de 6 m com 10 kN/m, peso próprio incluído',
  ])('%s: not read, so no agreement is claimed with the weight counted or without it', (text) => {
    expect(readRequest(text)).toBeNull();
    expect(check(text, true)).toBeNull();
    expect(check(text, false)).toBeNull();
  });

  it.each([
    'Viga biapoyada de 6 m con 10 kN/m más el peso propio',
    'Simply supported beam of 6 m with 10 kN/m plus self-weight',
    'Viga biapoiada de 6 m com 10 kN/m mais o peso próprio',
  ])('%s: read as the load and the weight, the same with the weight counted and different without it', (text) => {
    expect(readRequest(text)).toMatchObject({ selfWeight: { value: true }, loads: [{ kind: 'line', value: 10 }] });
    expect(check(text, true)!.rows.find((r) => r.key === 'selfWeight')!.state).toBe('same');
    expect(check(text, false)!.rows.find((r) => r.key === 'selfWeight')!.state).toBe('differs');
  });

  it.each(['Viga biapoyada de 6 m incluyendo el peso propio', 'Simply supported beam of 6 m including its self-weight', 'Viga biapoiada de 6 m incluindo o peso próprio'])(
    '%s: with no load said, the weight is what is asked for', (text) => {
      expect(readRequest(text)).toMatchObject({ selfWeight: { value: true }, loads: [] });
    });
});
