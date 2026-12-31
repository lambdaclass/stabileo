/** What new projects start with: the earlier browser-wide preferences become it, and a change replaces only its part. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { projectStart, setProjectStart, startAxes, startUnits, START_KEY } from '../project-start';
import { DEFAULT_AXES } from '../../axes/frame';
import { onlyStarts, readStart, sameUnits, startingInfo, withPeople } from '../../model/project-setup';

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
});

describe('what new projects start with', () => {
  it('is SI and the default axes in a browser that never chose', () => {
    expect(projectStart()).toEqual({});
    expect(startUnits()).toEqual({ system: 'SI' });
    expect(startAxes()).toEqual(DEFAULT_AXES);
  });

  it('is what was chosen while the preferences were the browser\'s, dedaliano\'s included', () => {
    kept.set('dedaliano-unitSystem', 'Imperial');
    expect(startUnits()).toEqual({ system: 'Imperial' });
    kept.set('stabileo-unitSystem', 'MKS');
    kept.set('stabileo-decimals', '{"force":2,"nonsense":4,"moment":-1}');
    kept.set('stabileo-axes', '{"up":"+Y","right":"+X","hand":"right"}');
    expect(projectStart()).toEqual({ units: { system: 'MKS', decimals: { force: 2 } }, axes: { up: '+Y', right: '+X', hand: 'right' } });
  });

  it('changes only the part given, from then on in its own record, and leaves the old ones', () => {
    kept.set('stabileo-unitSystem', 'MKS');
    expect(setProjectStart({ people: { designer: '  Ana ' } })).toBe(true);
    expect(projectStart()).toEqual({ units: { system: 'MKS' }, people: { designer: 'Ana' } });
    setProjectStart({ units: { system: 'SImm' } });
    expect(projectStart()).toEqual({ units: { system: 'SImm' }, people: { designer: 'Ana' } });
    setProjectStart({ units: undefined });
    expect(projectStart()).toEqual({ people: { designer: 'Ana' } });
    expect(kept.get('stabileo-unitSystem')).toBe('MKS');
  });

  it('reads broken records as nothing and says when the browser kept nothing', () => {
    kept.set(START_KEY, '{"units":{"system":"cubits"},"axes":{"up":"+X","right":"+X"},"people":{"designer":7}}');
    expect(projectStart()).toEqual({});
    kept.set(START_KEY, '{oops');
    expect(projectStart()).toEqual({});
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(projectStart()).toEqual({});
    expect(setProjectStart({ units: { system: 'MKS' } })).toBe(false);
  });
});

describe('the data new projects take', () => {
  it('is names without dates, and never over a name already stated', () => {
    const start = readStart({ people: { designer: 'Ana', approver: 'Eva' } });
    expect(startingInfo(start)).toEqual({ designer: { name: 'Ana' }, approver: { name: 'Eva' } });
    expect(startingInfo({})).toBeUndefined();
    expect(withPeople({ client: 'Acme', designer: { name: 'Luis', date: '2026-01-02' } }, start.people)).toEqual({ client: 'Acme', designer: { name: 'Luis', date: '2026-01-02' }, approver: { name: 'Eva' } });
  });

  it('counts as nothing of the project\'s own until something else is said', () => {
    const start = readStart({ people: { designer: 'Ana' } });
    expect(onlyStarts(startingInfo(start), start)).toBe(true);
    expect(onlyStarts({ designer: { name: 'Ana', date: '2026-01-02' } }, start)).toBe(false);
    expect(onlyStarts({ designer: { name: 'Luis' } }, start)).toBe(false);
    expect(onlyStarts({ job: 'Torre' }, start)).toBe(false);
  });

  it('two choices are the same when they show the same, a missing decimal being automatic', () => {
    expect(sameUnits({ system: 'SI' }, { system: 'SI', decimals: {} })).toBe(true);
    expect(sameUnits({ system: 'SI', decimals: { force: 0 } }, { system: 'SI' })).toBe(false);
    expect(sameUnits({ system: 'SI' }, { system: 'SImm' })).toBe(false);
  });
});
