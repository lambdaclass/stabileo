import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readRevit, isRevitSnapshot } from '../revit/read';
import { readTekla, isTeklaSnapshot } from '../tekla/read';
import { readStaad } from '../staad/read';
import { toJSONModel } from '../to-json-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel } from '../exchange';

/** The files Stabileo Connect's own tests write from its C# classes (`connect/fixtures`). */
const fixture = (name: string): unknown => JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../connect/fixtures', name), 'utf8'));

function reactions(x: ExchangeModel): string[] {
  modelStore.clear(); resultsStore.clear();
  loadFixture(toJSONModel(x).json, modelStore.fixtureApi() as never);
  modelStore.refreshCanonicalSections();
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const coord = new Map([...modelStore.nodes.values()].map((n) => [n.id, `${n.x.toFixed(3)},${n.y.toFixed(3)},${(n.z ?? 0).toFixed(3)}`]));
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, c.name]));
  return [...b.perCombo.entries()].flatMap(([id, r]) => r.reactions.map((q) => `${names.get(id)}@${coord.get(q.nodeId)} ${[q.fx, q.fy, q.fz, q.mx, q.my, q.mz].map((v) => (Math.round(v * 100) / 100 + 0).toFixed(2)).join(' ')}`)).sort();
}

describe('what Stabileo Connect sends, as its C# classes write it', () => {
  it('reads the demo Revit model', () => {
    const data = fixture('revit-demo.json');
    expect(isRevitSnapshot(data)).toBe(true);
    const r = readRevit(data as never);
    expect(r.model.members.map((m) => m.id).sort()).toEqual(['beam', 'col-a', 'col-b']);
    expect(r.model.sections.map((s) => s.catalogue).sort()).toEqual(['HEB 200', 'IPE 300']);
    expect(r.model.supports).toHaveLength(2);
    expect(r.report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
  });

  it('reads the Tekla model with its analysis model, and it solves as the same frame in STAAD', () => {
    const data = fixture('tekla-portal.json');
    expect(isTeklaSnapshot(data)).toBe(true);
    const tekla = readTekla(data as never).model;
    const staadText = (beta: number) => `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 0 0; 4 6 4 0
MEMBER INCIDENCES
1 1 2; 2 3 4; 3 2 4
DEFINE MATERIAL START
ISOTROPIC S355
E 2.1e+08
POISSON 0.3
DENSITY 78.5
TYPE STEEL
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 2 TABLE ST HE200B
3 TABLE ST IPE300
CONSTANTS
MATERIAL S355 ALL
BETA ${beta} MEMB 1 2
MEMBER RELEASE
3 END MZ
SUPPORTS
1 FIXED
3 PINNED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
3 UNI GY -8
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
3 CON GY -20 2
LOAD COMB 3 ULS
1 1.35 2 1.5
FINISH
`;
    const staad = readStaad(staadText(180)).model;
    expect(staad.members.find((m) => m.id === '1')!.roll ?? 0).toBe(0);
    expect(tekla.members.find((m) => m.id === 'ID-G')!.releaseJ).toEqual({ my: true });
    expect(reactions(tekla)).toEqual(reactions(staad));
  });
});
