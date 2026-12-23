import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { installLinked, diffWithModel, applyChanges } from '../../update';
import { findLink, readLinks } from '../../link';
import { checkExchange } from '../../exchange-check';
import { historyStore, modelStore } from '../../../store';
import { renumber } from '../../../model/edit/renumber';
import type { ExchangeModel, Vec3 } from '../../exchange';
import { buildPortal, currentReactions, portalSpec, PROFILES, sameReactions, solveReactions } from './arbitraries';

const TARGET = { program: 'revit', document: 'model.rvt' };

interface Edit { kind: number; pick: number; value: number }

const editScript = fc.array(fc.record({ kind: fc.integer({ min: 0, max: 9 }), pick: fc.nat(), value: fc.integer({ min: -3, max: 3 }) }), { maxLength: 8 });

/** The model as the program would send it after the engineer's edits there. */
function edited(base: ExchangeModel, script: Edit[]): ExchangeModel {
  const x: ExchangeModel = JSON.parse(JSON.stringify(base));
  let next = 1;
  for (const e of script) {
    const members = x.members, nodes = x.nodes.filter((n) => n.z > 0);
    switch (e.kind) {
      case 0: { const m = members[e.pick % members.length]; if (m) m.section = PROFILES[Math.abs(e.value) % PROFILES.length]!; break; }
      case 1: { const n = nodes[e.pick % nodes.length]; if (n) n.z += e.value * 0.25 || 0.1; break; }
      case 2: {
        const a = nodes[e.pick % nodes.length], b = nodes[(e.pick + 1 + Math.abs(e.value)) % nodes.length];
        if (a && b && a !== b && !members.some((m) => (m.i === a.id && m.j === b.id) || (m.i === b.id && m.j === a.id))) members.push({ id: `new${next++}`, i: a.id, j: b.id, section: 'IPE 300', material: 'S355', kind: 'frame' });
        break;
      }
      case 3: {
        const beams = members.filter((m) => x.nodes.find((n) => n.id === m.i)!.z > 0 && x.nodes.find((n) => n.id === m.j)!.z > 0);
        const m = beams[e.pick % beams.length];
        if (m && beams.length > 1) { x.members = members.filter((q) => q !== m); x.loads = x.loads.filter((l) => !('member' in l) || l.member !== m.id); }
        break;
      }
      case 4: { const m = members[e.pick % members.length]; if (m) m.roll = ((m.roll ?? 0) + 90 * e.value) % 360; break; }
      case 5: { const m = members[e.pick % members.length]; if (m && !x.supports.some((s) => s.node === m.i)) m.releaseI = m.releaseI ? undefined : { my: true }; break; }
      case 6: { const s = x.supports[e.pick % x.supports.length]; if (s) s.fixed = { ...s.fixed, rx: !s.fixed.rx, ry: !s.fixed.ry }; break; }
      case 7: { for (const l of x.loads) if (l.case === 'L' && l.kind === 'memberLine') { l.q1 = l.q1.map((v) => v * 1.5) as Vec3; l.q2 = l.q2.map((v) => v * 1.5) as Vec3; } break; }
      case 8: { const n = nodes[e.pick % nodes.length]; if (n) x.loads.push({ kind: 'nodal', case: 'W', node: n.id, f: [e.value, 0, 0], m: [0, 0, 0] }); break; }
      case 9: { x.combinations.push({ id: `CX${next++}`, name: `EXTRA ${next}`, factors: [{ case: 'D', factor: 1 }, { case: 'W', factor: e.value || 1 }] }); break; }
    }
  }
  return x;
}

const keys = (x: ExchangeModel) => diffWithModel(x, TARGET).diff.changes.map((c) => c.key).sort();

/** What even a fresh install of `x` cannot represent (an area load left with no floor under it): the floor every update reaches, not below. */
function leftover(x: ExchangeModel): string[] {
  const snap = JSON.parse(JSON.stringify(modelStore.snapshot()));
  modelStore.clear();
  installLinked(x, TARGET);
  const out = keys(x);
  modelStore.restore(snap);
  return out;
}
const structure = (s: Record<string, unknown>) => { const { loadCases: _c, combinations: _k, ...rest } = s; return rest; };

describe('reading a linked model again, for any edits made in the program', () => {
  it('finds nothing to change in the model it just installed', () => {
    fc.assert(fc.property(portalSpec, (spec) => {
      modelStore.clear();
      installLinked(buildPortal(spec).oracle, TARGET);
      expect(keys(buildPortal(spec).oracle)).toEqual([]);
    }), { numRuns: 80, seed: 21 });
  }, 120_000);

  it('applied in full, ends equal to the edited model installed from scratch, with nothing left to change', () => {
    fc.assert(fc.property(portalSpec, editScript, (spec, script) => {
      const base = buildPortal(spec).oracle, next = edited(base, script);
      expect(checkExchange(next)).toEqual([]);
      modelStore.clear();
      installLinked(base, TARGET);
      const { diff } = diffWithModel(next, TARGET);
      const out = applyChanges(next, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
      const floor = leftover(next);
      expect(out.skipped.filter((c) => !floor.includes(c.key))).toEqual([]);
      expect(keys(next)).toEqual(floor);
      let updated: ReturnType<typeof currentReactions> | null = null;
      try { updated = currentReactions(); } catch { updated = null; }
      let fresh: ReturnType<typeof currentReactions> | null = null;
      try { fresh = solveReactions(next); } catch { fresh = null; }
      expect(updated === null).toBe(fresh === null);
      const stated = (r: Record<string, number[]>) => Object.fromEntries(Object.entries(r).filter(([k]) => next.combinations.some((c) => k.startsWith(`${c.name}@`))));
      if (updated && fresh) expect(sameReactions(stated(updated), stated(fresh))).toBeNull();
    }), { numRuns: 120, seed: 22 });
  }, 120_000);

  it('applying part of the changes applies exactly those, and leaves the rest to apply later', () => {
    fc.assert(fc.property(portalSpec, editScript, fc.array(fc.boolean(), { minLength: 30, maxLength: 30 }), (spec, script, ticks) => {
      const base = buildPortal(spec).oracle, next = edited(base, script);
      modelStore.clear();
      installLinked(base, TARGET);
      const { diff } = diffWithModel(next, TARGET);
      const taken = new Set(diff.changes.filter((_, k) => ticks[k % ticks.length]).map((c) => c.key));
      const out = applyChanges(next, diff, taken, TARGET);
      const skipped = new Set(out.skipped.map((c) => c.key));
      const after = new Set(keys(next));
      const before = new Set(diff.changes.map((c) => c.key));
      for (const k of after) expect(before.has(k)).toBe(true);
      for (const k of taken) if (!skipped.has(k) && !k.startsWith('loads:')) expect(after.has(k)).toBe(false);
      const { diff: rest } = diffWithModel(next, TARGET);
      applyChanges(next, rest, new Set(rest.changes.map((c) => c.key)), TARGET);
      expect(keys(next)).toEqual(leftover(next));
    }), { numRuns: 120, seed: 23 });
  }, 120_000);

  it('never removes nor changes what was drawn in Stabileo', () => {
    fc.assert(fc.property(portalSpec, editScript, (spec, script) => {
      const base = buildPortal(spec).oracle, next = edited(base, script);
      modelStore.clear();
      installLinked(base, TARGET);
      const link = findLink(modelStore.model, TARGET.program, TARGET.document)!.link;
      const [a, b] = Object.values(link.nodes);
      const mine = modelStore.addElement(a!, b!, 'truss');
      const caseId = Object.values(link.cases)[0]!;
      modelStore.addDistributedLoad3D(mine, 0, 0, -1, -1, undefined, undefined, caseId);
      const { diff } = diffWithModel(next, TARGET);
      applyChanges(next, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
      const el = modelStore.elements.get(mine);
      expect(el).toBeDefined();
      expect(modelStore.loads.filter((l) => (l.data as { elementId?: number }).elementId === mine)).toHaveLength(1);
    }), { numRuns: 80, seed: 24 });
  }, 120_000);

  it('is undone as one step, back to the very same structure', () => {
    fc.assert(fc.property(portalSpec, editScript, (spec, script) => {
      const base = buildPortal(spec).oracle, next = edited(base, script);
      modelStore.clear();
      installLinked(base, TARGET);
      historyStore.clear();
      const before = structure(JSON.parse(JSON.stringify(modelStore.snapshot())));
      const { diff } = diffWithModel(next, TARGET);
      if (!diff.changes.length) return;
      applyChanges(next, diff, new Set(diff.changes.map((c) => c.key)), TARGET);
      historyStore.undo();
      expect(structure(JSON.parse(JSON.stringify(modelStore.snapshot())))).toEqual(before);
    }), { numRuns: 80, seed: 25 });
  }, 120_000);

  it('keeps every link pointing at the entity it named through deletions and renumbering', () => {
    fc.assert(fc.property(portalSpec, fc.array(fc.nat(), { maxLength: 5 }), (spec, deletions) => {
      const base = buildPortal(spec).oracle;
      modelStore.clear();
      installLinked(base, TARGET);
      const before = findLink(modelStore.model, TARGET.program, TARGET.document)!.link;
      const place = new Map(Object.entries(before.members).map(([ext, id]) => {
        const e = modelStore.elements.get(id)!;
        const p = (n: number) => { const q = modelStore.nodes.get(n)!; return `${q.x.toFixed(3)},${q.y.toFixed(3)},${(q.z ?? 0).toFixed(3)}`; };
        return [ext, `${p(e.nodeI)}|${p(e.nodeJ)}`];
      }));
      const ids = Object.values(before.members);
      for (const d of deletions) { const id = ids[d % ids.length]!; if (modelStore.elements.has(id)) modelStore.removeElement(id); }
      const r = renumber({ nodes: true, members: true, order: 'xyz' });
      if ('refused' in r) return;
      const after = readLinks(modelStore.model)[0]!.link;
      for (const [ext, id] of Object.entries(after.members)) {
        const e = modelStore.elements.get(id)!;
        const p = (n: number) => { const q = modelStore.nodes.get(n)!; return `${q.x.toFixed(3)},${q.y.toFixed(3)},${(q.z ?? 0).toFixed(3)}`; };
        expect(`${p(e.nodeI)}|${p(e.nodeJ)}`).toBe(place.get(ext));
      }
      for (const [ext, id] of Object.entries(after.nodes)) expect(modelStore.nodes.has(id), ext).toBe(true);
    }), { numRuns: 80, seed: 26 });
  }, 120_000);
});
