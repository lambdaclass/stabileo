import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { readStaad } from '../staad/read';
import { readSaf, safDefaultAxes, type Sheets } from '../saf/read';
import { writeSaf, safProfileName } from '../saf/write';
import { stabileoAxes } from '../axes';
import { toJSONModel } from '../to-json-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel, Vec3 } from '../exchange';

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

/** Through a real workbook, the way the app sends and reads it. */
function viaWorkbook(sheets: Sheets): Sheets {
  const wb = XLSX.utils.book_new();
  for (const [n, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  const back = XLSX.read(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), { type: 'array' });
  return Object.fromEntries(back.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json<unknown[]>(back.Sheets[n]!, { header: 1, defval: '', blankrows: false })]));
}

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

describe('SAF out and back in', () => {
  const staad = readStaad(FRAME).model;
  const { sheets, report } = writeSaf(staad);
  const back = readSaf(viaWorkbook(sheets), 'frame.xlsx');

  it('writes the sheets SAF 2.1 names, with the units in the headers', () => {
    expect(Object.keys(sheets)).toEqual(expect.arrayContaining(['Model', 'StructuralMaterial', 'StructuralCrossSection', 'StructuralPointConnection', 'StructuralCurveMember', 'StructuralPointSupport', 'RelConnectsStructuralMember', 'StructuralLoadCase', 'StructuralLoadCombination', 'StructuralCurveAction', 'StructuralPointAction']));
    expect(sheets.StructuralPointConnection![0]).toEqual(['Name', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]']);
    expect(report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
  });

  it('reads back without anything blocking or left out', () => {
    expect(back.report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
    expect(back.model.members).toHaveLength(5);
    expect(back.model.sections.map((s) => s.catalogue).sort()).toEqual(['HEB 300', 'IPE 300']);
  });

  it('keeps every member\'s axes', () => {
    const roll = (x: ExchangeModel) => x.members.map((m) => Math.round((m.roll ?? 0) * 1e6) / 1e6).sort();
    expect(roll(back.model)).toEqual(roll(staad));
  });

  it('solves to the same reactions as the STAAD file it came from, self-weight included', () => {
    expect(reactions(back.model)).toEqual(reactions(staad));
  });
});

describe('reading SAF written by another program', () => {
  const sheets: Sheets = {
    Model: [['Name', 'Shed'], ['System of units', 'Metric'], ['Global coordinate system', 'Z vertical']],
    StructuralMaterial: [['Name', 'Type', 'Quality', 'Unit mass [kg/m3]', 'E modulus [MPa]', 'G modulus [MPa]', 'Poisson Coefficient'], ['MAT1', 'Steel', 'S355', 7850, 210000, 80769, 0.3]],
    StructuralCrossSection: [['Name', 'Material', 'Cross-section type', 'Shape', 'Parameters [mm]', 'Profile', 'Form code', 'A [m2]', 'Iy [m4]', 'Iz [m4]', 'It [m4]'],
      ['CS1', 'MAT1', 'Manufactured', '', '', 'HEA200', 1, '', '', '', ''],
      ['CS2', 'MAT1', 'Parametric', 'Rectangle', '400;200', '', '', '', '', '', '']],
    StructuralPointConnection: [['Name', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]'], ['N1', 0, 0, 0], ['N2', 0, 0, 3], ['N3', 2, 0, 3], ['N4', 4, 0, 3]],
    StructuralCurveMember: [['Name', 'Type', 'Cross section', 'Nodes', 'Segments', 'LCS', 'LCS Rotation [deg]', 'Behaviour in analysis'],
      ['B1', 'Column', 'CS1', 'N1; N2', 'Line', 'y by vector', 0, 'Standard'],
      ['B2', 'Beam', 'CS2', 'N2; N3; N4', 'Line; Line', 'y by vector', 90, 'Standard']],
    StructuralPointSupport: [['Name', 'Node', 'ux', 'uy', 'uz', 'fix', 'fiy', 'fiz', 'Stiffness Z [MN/m]'], ['Sn1', 'N1', 'Rigid', 'Rigid', 'Flexible', 'Free', 'Free', 'Rigid', 50]],
    RelConnectsStructuralMember: [['Name', 'Member', 'Position', 'ux', 'uy', 'uz', 'fix', 'fiy', 'fiz'], ['H1', 'B2', 'End', 'Rigid', 'Rigid', 'Rigid', 'Rigid', 'Free', 'Rigid']],
    StructuralLoadGroup: [['Name', 'Load group type', 'Relation', 'Load type'], ['LG1', 'Permanent', 'Standard', ''], ['LG2', 'Variable', 'Exclusive', 'Snow']],
    StructuralLoadCase: [['Name', 'Action type', 'Load group', 'Load type'], ['LC1', 'Permanent', 'LG1', 'Self weight'], ['LC2', 'Variable', 'LG2', 'Static']],
    StructuralCurveAction: [['Name', 'Force action', 'Distribution', 'Direction', 'Value 1 [kN/m]', 'Value 2 [kN/m]', 'Member', 'Load case', 'Coordinate system', 'Location', 'Coordinate definition', 'Origin', 'Start point [m]', 'End point [m]'],
      ['L1', 'On beam', 'Trapez', 'Z', -2, -6, 'B2', 'LC2', 'Global', 'Length', 'Relative', 'From start', 0, 1]],
    StructuralPointAction: [['Name', 'Direction', 'Force action', 'Reference node', 'Reference member', 'Value [kN]', 'Load case', 'Coordinate system', 'Origin', 'Coordinate definition', 'Position x [m]', 'Repeat (n)'],
      ['F1', 'Z', 'On beam', '', 'B2', -10, 'LC2', 'Global', 'From end', 'Absolute', 1, 1]],
    StructuralLoadCombination: [['Name', 'Category', 'Load factor 1', 'Multiplier 1', 'Load case name 1', 'Load factor 2', 'Multiplier 2', 'Load case name 2'], ['CO1', 'ULS', 1.35, 1, 'LC1', 1.5, 0.7, 'LC2']],
  };
  const { model, report } = readSaf(sheets, 'shed.xlsx');

  it('splits a member through internal nodes and keeps its loads on the right pieces', () => {
    expect(model.members.map((m) => m.id)).toEqual(['B1', 'B2.1', 'B2.2']);
    const lines = model.loads.filter((l) => l.kind === 'memberLine');
    expect(lines.map((l) => l.kind === 'memberLine' && [l.member, l.q1[2], l.q2[2]])).toEqual([['B2.1', -2, -4], ['B2.2', -4, -6]]);
    const point = model.loads.find((l) => l.kind === 'memberPoint')!;
    expect(point).toMatchObject({ member: 'B2.2', a: 1, p: [0, 0, -10] });
  });

  it('gives a vertical member y along global Y, as SAF does, and turns by the LCS rotation', () => {
    const col = model.members.find((m) => m.id === 'B1')!;
    const { ey } = stabileoAxes([0, 0, 1], col.roll ?? 0);
    expect(ey.map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual(safDefaultAxes([0, 0, 1] as Vec3).y);
    expect(model.members.find((m) => m.id === 'B2.1')!.roll).toBe(90);
  });

  it('reads catalogue and parametric sections, springs, releases, self-weight and multipliers', () => {
    expect(model.sections.find((s) => s.id === 'CS1')!.catalogue).toBe('HEA 200');
    expect(model.sections.find((s) => s.id === 'CS2')).toMatchObject({ shape: 'rect', h: 0.4, b: 0.2 });
    expect(model.supports[0]).toMatchObject({ fixed: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true }, springs: { tz: 50000 } });
    expect(model.members.find((m) => m.id === 'B2.2')!.releaseJ).toEqual({ my: true });
    expect(model.loadCases[0]).toMatchObject({ type: 'D', selfWeight: { axis: 'Z', factor: -1 } });
    expect(model.loadCases[1]!.type).toBe('S');
    expect(model.combinations[0]!.factors).toEqual([{ case: 'LC1', factor: 1.35 }, { case: 'LC2', factor: 1.05 }]);
    expect(model.materials[0]).toMatchObject({ e: 210000, fy: 355 });
    expect(report.findings.filter((f) => f.level === 'blocking')).toEqual([]);
  });

  it('a section unknown to the catalogue and without properties blocks, naming it', () => {
    const bad = { ...sheets, StructuralCrossSection: [sheets.StructuralCrossSection![0]!, ['CS1', 'MAT1', 'Manufactured', '', '', 'XYZ123', 1, '', '', '', ''], sheets.StructuralCrossSection![2]!] };
    expect(readSaf(bad).report.findings.find((f) => f.code === 'saf.profileUnknown')).toMatchObject({ level: 'blocking', params: { name: 'XYZ123' } });
  });

  it('names catalogue profiles as SCIA and RFEM do', () => {
    expect(safProfileName('AISC W14x90')).toBe('W14x90');
    expect(safProfileName('HEB 300')).toBe('HEB300');
    expect(safProfileName('UKB 305x165x40')).toBe('UB305x165x40');
  });
});
