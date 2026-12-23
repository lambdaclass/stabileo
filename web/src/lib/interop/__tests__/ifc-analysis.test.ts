import { describe, it, expect } from 'vitest';
import { readStaad } from '../staad/read';
import { writeIfcAnalysis } from '../ifc/write';
import { readIfcAnalysis } from '../ifc/read';
import { parseStep } from '../ifc/step';
import { toJSONModel } from '../to-json-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel } from '../exchange';

const FRAME = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0; 5 6 4 5; 6 6 0 5
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3; 4 3 5; 5 6 5
DEFINE MATERIAL START
ISOTROPIC S355
E 2.1e+08
POISSON 0.3
DENSITY 78.5
TYPE STEEL
STRENGTH FY 355000 FU 490000
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 3 5 TABLE ST HE300B
2 4 TABLE ST IPE300
CONSTANTS
MATERIAL S355 ALL
BETA 90 MEMB 1 3
BETA 30 MEMB 4
MEMBER RELEASE
2 START MZ
4 END MY MZ
SUPPORTS
1 FIXED
4 PINNED
6 FIXED BUT KFY 1000
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 UNI GY -10
2 CON Y -5 2
4 TRAP GY -2 -4 1 4
JOINT LOAD
2 FX 7
LOAD 2 LOADTYPE Wind TITLE WIND
MEMBER LOAD
1 UNI GX 3
LOAD COMB 3 ULS
1 1.2 2 1.6
PERFORM ANALYSIS
FINISH
`;

function reactions(x: ExchangeModel): number[][] {
  const { json } = toJSONModel(x);
  modelStore.clear(); resultsStore.clear();
  loadFixture(json, modelStore.fixtureApi() as never);
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const coord = new Map(json.nodes.map((n, k) => [k + 1, `${n.x.toFixed(3)},${n.y.toFixed(3)},${n.z.toFixed(3)}`]));
  return [...b.perCombo.values()].flatMap((r) => r.reactions.map((q) => [coord.get(q.nodeId)!, q.fx, q.fy, q.fz, q.mx, q.my, q.mz]))
    .sort((a, c) => String(a[0]).localeCompare(String(c[0]))).map((row) => row.slice(1).map((v) => Math.round(Number(v) * 1000) / 1000 + 0));
}

describe('IFC 4 structural analysis view', () => {
  const staad = readStaad(FRAME).model;
  const { text, report } = writeIfcAnalysis(staad);

  it('writes a STEP file a STEP reader takes apart', () => {
    const ents = parseStep(text);
    const count = (t: string) => [...ents.values()].filter((e) => e.type === t).length;
    expect(count('IFCSTRUCTURALANALYSISMODEL')).toBe(1);
    expect(count('IFCSTRUCTURALCURVEMEMBER')).toBe(5);
    expect(count('IFCSTRUCTURALPOINTCONNECTION')).toBe(6);
    expect(count('IFCSTRUCTURALLOADCASE')).toBe(2);
    expect(count('IFCRELASSIGNSTOGROUPBYFACTOR')).toBe(2);
    expect(text).toContain("FILE_SCHEMA(('IFC4'));");
    expect(report.findings).toEqual([]);
  });

  it('reads back what it wrote', () => {
    const back = readIfcAnalysis(text, 'frame.ifc');
    expect(back.report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
    expect(back.report.counts).toMatchObject({ nodes: 6, members: 5, supports: 3, loadCases: 2, combinations: 1 });
    expect(back.model.sections.map((s) => s.catalogue).sort()).toEqual(['HEB 300', 'IPE 300']);
    expect(back.model.materials[0]).toMatchObject({ e: 210000, fy: 355, fu: 490 });
    expect(back.model.materials[0]!.rho).toBeCloseTo(78.5, 9);
  });

  it('solves to the same reactions as the STAAD file it came from, self-weight included', () => {
    expect(reactions(readIfcAnalysis(text).model)).toEqual(reactions(staad));
  });

  it('a building file without an analysis model is refused, with the reason', () => {
    const { report: r } = readIfcAnalysis("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=IFCPROJECT('x',$,'P',$,$,$,$,$,$);\nENDSEC;\nEND-ISO-10303-21;\n");
    expect(r.findings).toEqual([{ level: 'blocking', code: 'ifc.noAnalysisModel', params: {} }]);
  });

  it('reads units in millimetres and kilonewtons as a file states them', () => {
    const mm = text.replace("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)", "IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)");
    const scaled = readIfcAnalysis(mm).model;
    expect(Math.max(...scaled.nodes.map((n) => n.x))).toBeCloseTo(0.006, 9);
  });
});
