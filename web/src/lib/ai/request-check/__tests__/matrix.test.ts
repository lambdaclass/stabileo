import { beforeEach, describe, expect, it } from 'vitest';
import { checkRequest } from '../compare';
import { reference, type ReferenceCase, type ReferenceExpect } from './measure';
import { emptyPlane, place, solvedStatics } from './solved';

type Answer = { name: string; input: Record<string, unknown> };
const VARIANTS = ['right', 'omitted', 'inverted', 'times-1000', 'span', 'moved', 'same-resultant', 'cancelling', 'support'] as const;
type Variant = (typeof VARIANTS)[number];

const signed = (l: { v: number; dir: 'down' | 'up' }) => (l.dir === 'down' ? -l.v : l.v);
const steel = { materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }] };

/**
 * The answer a provider would give to a reference request, written from the request's expectation
 * alone, and the same answer with one error put in it; null where that error cannot be made of it.
 */
function answer(e: ReferenceExpect, variant: Variant): Answer | null {
  let L = e.L;
  let line = e.loads.find((l) => l.k === 'line');
  let point = e.loads.find((l) => l.k === 'point');
  let q = line ? signed(line) : 0, p = point ? signed(point) : 0;
  let at: number | null = point ? (point.at === 'mid' ? L / 2 : L) : null;
  let extra: { q?: number; p?: number } = {};
  let supports: [string, string | null] = e.s === 'cantilever' ? ['fixed', null] : ['pinned', 'rollerX'];
  switch (variant) {
    case 'right': break;
    case 'omitted': if (!e.loads.length) return null; if (point) { p = 0; at = null; } else q = 0; break;
    case 'inverted': if (!e.loads.length) return null; if (line) q = -q; else p = -p; break;
    case 'times-1000': if (!e.loads.length) return null; if (line) q *= 1000; else p *= 1000; break;
    case 'span': if (at !== null) at = at * (L + 2) / L; L += 2; break;
    case 'moved': if (!point) return null; at = point.at === 'mid' ? L / 4 : L / 2; break;
    case 'same-resultant':
      if (line && !point) { p = q * L; at = L / 2; q = 0; } else if (point && !line) { q = p / L; p = 0; at = null; } else return null;
      break;
    case 'cancelling': if (!e.loads.length) return null; if (line) extra = { q: -q }; else extra = { p: -p }; break;
    // Other supports are an error only against a message that states its supports.
    case 'support': if (e.sup === 'assumed') return null; supports = e.s === 'cantilever' ? ['pinned', 'rollerX'] : ['fixed', 'fixed']; break;
  }
  const stations = [...new Set([0, ...(at !== null && p ? [at] : []), L])].sort((a, b) => a - b);
  const loads: unknown[] = [];
  stations.slice(1).forEach((_, k) => {
    if (q) loads.push({ type: 'distributed', data: { elementId: k + 1, qI: q, qJ: q } });
    if (extra.q) loads.push({ type: 'distributed', data: { elementId: k + 1, qI: extra.q, qJ: extra.q } });
  });
  const nodeAt = (x: number) => stations.indexOf(x) + 1;
  if (p && at !== null) loads.push({ type: 'nodal', data: { nodeId: nodeAt(at), fx: 0, fz: p, my: 0 } });
  if (extra.p && at !== null) loads.push({ type: 'nodal', data: { nodeId: nodeAt(at), fx: 0, fz: extra.p, my: 0 } });
  return {
    name: 'create_model',
    input: {
      analysisMode: '2d', ...steel,
      nodes: stations.map((x, k) => ({ id: k + 1, x, y: 0 })),
      elements: stations.slice(1).map((_, k) => ({ id: k + 1, type: 'frame', nodeI: k + 1, nodeJ: k + 2, sectionId: 1, materialId: 1 })),
      supports: [{ id: 1, nodeId: 1, type: supports[0] }, ...(supports[1] ? [{ id: 2, nodeId: stations.length, type: supports[1] }] : [])],
      loads,
    },
  };
}

type Count = { asked: number; compared: number; unread: number; falseWarnings: string[]; missed: string[] };
const cases: Array<ReferenceCase & { set: string }> = ['v1', 'earlier', 'codex', 'v2', 'codex-2', 'v3'].flatMap((set) => reference(`reference-${set}.json`).map((c) => ({ ...c, set })));
const valid = cases.filter((c): c is ReferenceCase & { set: string; expect: ReferenceExpect } => c.expect !== null);

beforeEach(() => emptyPlane());

describe('every valid reference request, against the right answer and against each wrong one', () => {
  const tally = new Map<string, Count>();
  const count = (key: string) => tally.get(key) ?? tally.set(key, { asked: 0, compared: 0, unread: 0, falseWarnings: [], missed: [] }).get(key)!;

  it.each(VARIANTS)('%s', (variant) => {
    for (const c of valid) {
      const given = answer(c.expect, variant);
      if (!given) continue;
      emptyPlane();
      const snapshot = place(given.name, given.input) as unknown as Record<string, unknown>;
      const check = checkRequest(c.text, null, snapshot, 'xy', { selfWeight: c.expect.sw ?? false });
      for (const key of [`${c.set} ${c.lang} ${variant === 'right' ? 'right' : 'wrong'}`, `all ${variant}`]) {
        const n = count(key);
        n.asked++;
        if (!check) { n.unread++; continue; }
        n.compared++;
        if (variant === 'right' && check.differs) n.falseWarnings.push(`${c.id}: ${c.text}`);
        if (variant !== 'right' && !check.differs) n.missed.push(`${c.id} ${variant}: ${c.text}`);
      }
    }
    expect(count(`all ${variant}`).falseWarnings).toEqual([]);
    expect(count(`all ${variant}`).missed).toEqual([]);
    expect(count(`all ${variant}`).compared).toBeGreaterThan(20);
  });

  it('the right answer of every request the reader reads is what the engine solves for the loads stated, by statics', () => {
    for (const c of valid) {
      emptyPlane();
      const given = answer(c.expect, 'right')!;
      place(given.name, given.input);
      const total = c.expect.loads.reduce((s, l) => s + (l.k === 'line' ? signed(l) * c.expect.L : signed(l)), 0);
      const about0 = c.expect.loads.reduce((s, l) => s + (l.k === 'line' ? signed(l) * c.expect.L * c.expect.L / 2 : signed(l) * (l.at === 'mid' ? c.expect.L / 2 : c.expect.L)), 0);
      const want = c.expect.s === 'cantilever' ? [-total] : [-total + about0 / c.expect.L, -about0 / c.expect.L];
      const got = solvedStatics().up;
      got.forEach((v, k) => expect(Math.abs(v - want[k]!) <= Math.max(0.01, 1e-3 * Math.abs(want[k]!)), `${c.id} reaction ${k}: ${v} for ${want[k]}`).toBe(true));
    }
  });

  it('a request that does not state its supports: whatever the draft holds is shown as the draft’s own, and is no difference', () => {
    const unstated = valid.filter((c) => c.expect.sup === 'assumed');
    expect(unstated.length).toBeGreaterThan(10);
    for (const c of unstated) {
      emptyPlane();
      const given = answer({ ...c.expect, sup: 'stated' }, 'support')!;
      const check = checkRequest(c.text, null, place(given.name, given.input) as unknown as Record<string, unknown>, 'xy', { selfWeight: c.expect.sw ?? false });
      if (!check) continue;
      expect(check.differs, c.text).toBe(false);
      expect(check.rows.find((r) => r.key === 'supports')!.state, c.text).toBe('assumed');
    }
  });

  it('the count', () => {
    console.log('MATRIX ' + JSON.stringify(Object.fromEntries([...tally].map(([k, n]) => [k, { asked: n.asked, compared: n.compared, unread: n.unread, falseWarnings: n.falseWarnings.length, missed: n.missed.length }]))));
  });
});
