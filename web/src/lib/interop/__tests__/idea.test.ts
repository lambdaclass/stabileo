import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { ideaRequest, ideaProfileName, type IdeaRequest } from '../connect/idea';
import { exchangeFromModel } from '../from-model';
import { cross, dot, norm, sub, unit } from '../axes';
import { modelStore, resultsStore } from '../../store';
import { installLinked } from '../update';
import { buildPortal, portalSpec } from './soundness/arbitraries';
import type { Vec3 } from '../exchange';

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../connect/fixtures/idea-portal.json'), 'utf8')) as IdeaRequest;

/** The request's shape key by key, so a field renamed on either side fails here. */
const OPTIONAL = new Set(['fy', 'fu', 'catalogue', 'b', 'h']);

function shape(r: IdeaRequest): string[] {
  const keys = (o: object) => Object.keys(o).filter((k) => !OPTIONAL.has(k)).sort().join(',');
  return [
    keys(r), keys(r.nodes[0]!), keys(r.materials[0]!), keys(r.members[0]!),
    keys(r.combinations[0]!), keys(r.combinations[0]!.forces[0]!),
  ];
}

describe('IDEA StatiCa: the request Connect turns into an open model', () => {
  it('has the shape the C# classes write', () => {
    modelStore.clear();
    installLinked(buildPortal(fc.sample(portalSpec, { numRuns: 1, seed: 5 })[0]!).oracle, { program: 'test', document: 'idea' });
    const b = modelStore.solveCombinations3D(true, false, true);
    if (!b || typeof b === 'string') throw new Error(String(b));
    const combos = modelStore.model.combinations.map((c) => ({ name: c.name, results: b.perCombo.get(c.id)! })).filter((c) => c.results);
    const { request } = ideaRequest(exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model, combos);
    expect(shape(request)).toEqual(shape(fixture));
    expect(fixture.schema).toBe(request.schema);
  });

  it('names catalogue profiles as IDEA StatiCa\'s library does', () => {
    expect(['IPE 300', 'HEB 200', 'AISC W12x26', 'UKB 305x165x40'].map(ideaProfileName)).toEqual(['IPE300', 'HEB200', 'W12X26', 'UKB305X165X40']);
  });

  it('for any frame: every joint of two or more members is a connection, axes are the members\' own, forces are the engine\'s', () => {
    fc.assert(fc.property(portalSpec, (spec) => {
      resultsStore.clear();
      modelStore.clear();
      installLinked(buildPortal(spec).oracle, { program: 'test', document: 'idea' });
      const b = modelStore.solveCombinations3D(true, false, true);
      if (!b || typeof b === 'string') throw new Error(String(b));
      const combos = modelStore.model.combinations.map((c) => ({ name: c.name, results: b.perCombo.get(c.id)! })).filter((c) => c.results);
      const x = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
      const { request, findings } = ideaRequest(x, combos);
      expect(findings).toEqual([]);
      const degree = new Map<string, number>();
      for (const m of x.members) for (const n of [m.i, m.j]) degree.set(n, (degree.get(n) ?? 0) + 1);
      expect(new Set(request.connections)).toEqual(new Set([...degree].filter(([, k]) => k >= 2).map(([n]) => n)));
      const at = new Map(request.nodes.map((n) => [n.id, n.at]));
      for (const m of request.members) {
        const ex = unit(sub(at.get(m.j)!, at.get(m.i)!));
        expect(Math.abs(dot(ex, m.ey))).toBeLessThan(1e-9);
        expect(Math.abs(dot(ex, m.ez))).toBeLessThan(1e-9);
        expect(norm(sub(cross(m.ez, ex), m.ey as Vec3))).toBeLessThan(1e-9);
        expect(request.sections.find((s) => s.id === m.section)!.catalogue).toMatch(/^[A-Z0-9X.]+$/);
      }
      for (const [k, c] of request.combinations.entries()) {
        for (const f of c.forces) {
          const e = combos[k]!.results.elementForces.find((q) => String(q.elementId) === f.member)!;
          expect(f.start).toEqual([e.nStart, e.vyStart, e.vzStart, e.mxStart, e.myStart, e.mzStart]);
          expect(f.end).toEqual([e.nEnd, e.vyEnd, e.vzEnd, e.mxEnd, e.myEnd, e.mzEnd]);
        }
      }
    }), { numRuns: 40, seed: 61 });
  });
});
