import { describe, it, expect } from 'vitest';
import { readEtabs } from '../etabs/read';
import { readSap2000 } from '../csi/read';
import { writeS2k } from '../csi/write';
import { writeE2k } from '../etabs/write';
import { emptyExchange, ALL_FIXED, type ExchangeModel } from '../exchange';
import { checkExchange, repairExchange } from '../exchange-check';
import { installLinked, diffWithModel, applyChanges } from '../update';
import { modelStore, resultsStore } from '../../store';
import { findLink } from '../link';

const E2K = `$ PROGRAM INFORMATION
  PROGRAM  "ETABS"  VERSION "21.0.0"
$ CONTROLS
  UNITS  "KN"  "M"  "C"
$ STORIES - IN SEQUENCE FROM TOP
  STORY "Story2"  HEIGHT 3
  STORY "Story1"  HEIGHT 3.5
  STORY "Base"  ELEV 0
$ DIAPHRAGM NAMES
  DIAPHRAGM "D1"    TYPE RIGID
  DIAPHRAGM "D2"    TYPE SEMIRIGID
$ MATERIAL PROPERTIES
  MATERIAL  "C30"    TYPE "Concrete"    WEIGHTPERVOLUME 24
  MATERIAL  "C30"    SYMTYPE "Isotropic"  E 30000000  U 0.2  A 0.00001
$ FRAME SECTIONS
  FRAMESECTION  "COL"  MATERIAL "C30"  SHAPE "Concrete Rectangular"  D 0.4 B 0.4
  FRAMESECTION  "GEN"  MATERIAL "C30"  SHAPE "General"  D 0.5 B 0.3 AREA 0.15 AS2 0.1 AS3 0.12 I33 0.003 I22 0.001 TORSION 0.002
  FRAMESECTION  "NOSHEAR"  MATERIAL "C30"  SHAPE "Concrete Rectangular"  D 0.6 B 0.3  A2MOD 0  A3MOD 0
$ POINT COORDINATES
  POINT "1"  0 0
  POINT "2"  6 0
  POINT "3"  6 5
  POINT "4"  0 5
$ LINE CONNECTIVITIES
  LINE  "C1"  COLUMN  "1"  "1"  1
  LINE  "C2"  COLUMN  "2"  "2"  1
  LINE  "C3"  COLUMN  "3"  "3"  1
  LINE  "C4"  COLUMN  "4"  "4"  1
  LINE  "B1"  BEAM  "1"  "2"  0
$ POINT ASSIGNS
  POINTASSIGN  "1"  "Base"  RESTRAINT "UX UY UZ RX RY RZ"
  POINTASSIGN  "2"  "Base"  RESTRAINT "UX UY UZ RX RY RZ"
  POINTASSIGN  "3"  "Base"  RESTRAINT "UX UY UZ RX RY RZ"
  POINTASSIGN  "4"  "Base"  RESTRAINT "UX UY UZ RX RY RZ"
  POINTASSIGN  "1"  "Story1"  DIAPH "D1"
  POINTASSIGN  "2"  "Story1"  DIAPH "D1"
  POINTASSIGN  "3"  "Story1"  DIAPH "D1"
  POINTASSIGN  "4"  "Story1"  DIAPH "D1"
  POINTASSIGN  "1"  "Story2"  DIAPH "D2"
  POINTASSIGN  "9"  "Story1"  DIAPH "D1"
$ LINE ASSIGNS
  LINEASSIGN  "C1"  "Story1"  SECTION "COL"
  LINEASSIGN  "C2"  "Story1"  SECTION "COL"
  LINEASSIGN  "C3"  "Story1"  SECTION "GEN"
  LINEASSIGN  "C4"  "Story1"  SECTION "NOSHEAR"
  LINEASSIGN  "B1"  "Story1"  SECTION "COL"
  LINEASSIGN  "C1"  "Story2"  SECTION "COL"
$ LOAD PATTERNS
  LOADPATTERN "Dead"  TYPE  "Dead"  SELFWEIGHT  1
  LOADPATTERN "SDL"  TYPE  "Super Dead"  SELFWEIGHT  0
  LOADPATTERN "Live"  TYPE  "Live"  SELFWEIGHT  0
  LOADPATTERN "EQX"  TYPE  "Seismic"  SELFWEIGHT  0
$ POINT OBJECT LOADS
  POINTLOAD  "3"  "Story1"  TYPE "FORCE"  LC "EQX"  FX 100
$ MASS SOURCE
  MASSSOURCE  "MsSrc1"    INCLUDEELEMENTS "Yes"    INCLUDEADDEDMASS "No"    INCLUDELOADS "Yes"    INCLUDEVERTICALMASS "No"    ISDEFAULT "Yes"
  MASSSOURCELOAD  "MsSrc1"  "SDL"  1
  MASSSOURCELOAD  "MsSrc1"  "Live"  0.25
  MASSSOURCE  "Other"    INCLUDEELEMENTS "No"    INCLUDEADDEDMASS "No"    INCLUDELOADS "Yes"    ISDEFAULT "No"
  MASSSOURCELOAD  "Other"  "Live"  1
$ LOAD CASES
  LOADCASE "EQX"  TYPE  "Linear Static"
  LOADCASE "EQX"  LOADPAT  "EQX"  SF 1
END OF MODEL FILE
`;

describe('ETABS stories, rigid floors and mass source', () => {
  const { model: x, report } = readEtabs(E2K, 'building.e2k');

  it('keeps every story, bottom to top', () => {
    expect(x.levels).toEqual([{ name: 'Base', z: 0 }, { name: 'Story1', z: 3.5 }, { name: 'Story2', z: 6.5 }]);
  });

  it('makes a rigid floor of the joints the model has, and leaves a semi-rigid one to the slab', () => {
    expect(x.diaphragms).toEqual([{ id: 'D1@Story1', nodes: ['1@Story1', '2@Story1', '3@Story1', '4@Story1'] }]);
    expect(report.findings.map((f) => f.code)).toContain('etabs.semirigid');
    expect(x.nodes.some((n) => n.id === '9@Story1')).toBe(false);
  });

  it('reads the default mass source, and says what Stabileo counts differently', () => {
    expect(x.mass).toEqual({ elements: true, cases: [{ case: 'SDL', factor: 1 }, { case: 'Live', factor: 0.25 }] });
    expect(report.findings.map((f) => f.code)).toContain('csi.massLateralOnly');
    expect(report.findings.map((f) => f.code)).not.toContain('csi.massSelfWeightTwice');
    expect(checkExchange(x)).toEqual([]);
  });

  it('reads shear areas: stated, from the shape, or left out with a zero modifier', () => {
    const s = (id: string) => x.sections.find((q) => q.id === id)!;
    expect([s('GEN').asy, s('GEN').asz]).toEqual([0.1, 0.12]);
    expect(s('COL').asy).toBeCloseTo((5 / 6) * 0.16, 12);
    expect(s('NOSHEAR').asy).toBeUndefined();
  });

  it('puts them on the model: the floor as one diaphragm, the mass source by case, the stories as levels', () => {
    modelStore.clear(); resultsStore.clear();
    installLinked(x, { program: 'etabs', document: 'building.e2k' });
    const link = findLink(modelStore.model as never, 'etabs', 'building.e2k')!.link;
    const d = modelStore.constraints.filter((c) => c.type === 'diaphragm');
    expect(d).toHaveLength(1);
    if (d[0]!.type !== 'diaphragm') throw new Error();
    expect(new Set([d[0]!.masterNode, ...d[0]!.slaveNodes])).toEqual(new Set(['1@Story1', '2@Story1', '3@Story1', '4@Story1'].map((n) => link.nodes[n])));
    expect(modelStore.model.massSource).toMatchObject({ kind: 'custom', factors: [{ caseId: link.cases.SDL, factor: 1 }, { caseId: link.cases.Live, factor: 0.25 }] });
    expect(modelStore.grid?.levels.map((l) => [l.name, l.z])).toEqual([['Base', 0], ['Story1', 3.5], ['Story2', 6.5]]);
    expect([...modelStore.sections.values()].filter((q) => q.shearAreas).length).toBe(2);
  });

  it('moves the floor as one body: a push on one corner carries every corner the same way', () => {
    modelStore.clear(); resultsStore.clear();
    installLinked(x, { program: 'etabs', document: 'building.e2k' });
    const link = findLink(modelStore.model as never, 'etabs', 'building.e2k')!.link;
    const b = modelStore.solveCombinations3D(false, false, true);
    if (!b || typeof b === 'string') throw new Error(String(b));
    const r = b.perCase.get(link.cases.EQX!)!;
    const ux = ['1@Story1', '2@Story1', '3@Story1', '4@Story1'].map((n) => r.displacements.find((q) => q.nodeId === link.nodes[n])!);
    const rz = ux[0]!.rz;
    for (const q of ux) {
      const n = modelStore.nodes.get(q.nodeId)!;
      expect(q.ux).toBeCloseTo(ux[0]!.ux - rz * (n.y - modelStore.nodes.get(ux[0]!.nodeId)!.y), 9);
    }
  });

  it('replaces its rigid floors on a later read instead of adding them again', () => {
    modelStore.clear(); resultsStore.clear();
    const target = { program: 'etabs', document: 'building.e2k' };
    installLinked(x, target);
    const { diff } = diffWithModel(x, target);
    applyChanges(x, diff, new Set(diff.changes.map((c) => c.key)), target);
    expect(modelStore.constraints.filter((c) => c.type === 'diaphragm')).toHaveLength(1);
  });
});

describe('SAP2000 diaphragm constraints and mass source', () => {
  const s2k = (extra: string) => `TABLE:  "PROGRAM CONTROL"
   ProgramName=SAP2000   Version=25.0.0   CurrUnits="KN, m, C"
TABLE:  "JOINT COORDINATES"
   Joint=1   CoordSys=GLOBAL   CoordType=Cartesian   XorR=0   Y=0   Z=0
   Joint=2   CoordSys=GLOBAL   CoordType=Cartesian   XorR=0   Y=0   Z=3
   Joint=3   CoordSys=GLOBAL   CoordType=Cartesian   XorR=5   Y=0   Z=3
   Joint=4   CoordSys=GLOBAL   CoordType=Cartesian   XorR=0   Y=0   Z=6
   Joint=5   CoordSys=GLOBAL   CoordType=Cartesian   XorR=5   Y=0   Z=6
   Joint=6   CoordSys=GLOBAL   CoordType=Cartesian   XorR=5   Y=0   Z=0
TABLE:  "MATERIAL PROPERTIES 01 - GENERAL"
   Material=STEEL   Type=Steel
TABLE:  "MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES"
   Material=STEEL   UnitWeight=76.97   E1=199947978.8   U12=0.3
TABLE:  "FRAME SECTION PROPERTIES 01 - GENERAL"
   SectionName=G   Material=STEEL   Shape=General   t3=0.3   t2=0.2   Area=0.01   TorsConst=1E-06   I33=0.0001   I22=0.00004   AS2=0.004   AS3=0   A2Mod=0.5
TABLE:  "CONNECTIVITY - FRAME"
   Frame=1   JointI=1   JointJ=2
   Frame=2   JointI=2   JointJ=4
   Frame=3   JointI=6   JointJ=3
   Frame=4   JointI=3   JointJ=5
TABLE:  "FRAME SECTION ASSIGNMENTS"
   Frame=1   AnalSect=G
   Frame=2   AnalSect=G
   Frame=3   AnalSect=G
   Frame=4   AnalSect=G
TABLE:  "JOINT RESTRAINT ASSIGNMENTS"
   Joint=1   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
   Joint=6   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
TABLE:  "LOAD PATTERN DEFINITIONS"
   LoadPat=DEAD   DesignType=DEAD   SelfWtMult=1
   LoadPat=SDL   DesignType=SUPER DEAD   SelfWtMult=0
${extra}
END TABLE DATA
`;

  it('splits a multi-level diaphragm by elevation and says what other constraints it leaves out', () => {
    const { model: x, report } = readSap2000(s2k(`TABLE:  "CONSTRAINT DEFINITIONS - DIAPHRAGM"
   Name=DIAPH1   CoordSys=GLOBAL   Axis=Z   MultiLevel=Yes
TABLE:  "JOINT CONSTRAINT ASSIGNMENTS"
   Joint=2   Constraint=DIAPH1   Type=Diaphragm
   Joint=3   Constraint=DIAPH1   Type=Diaphragm
   Joint=4   Constraint=DIAPH1   Type=Diaphragm
   Joint=5   Constraint=DIAPH1   Type=Diaphragm
   Joint=1   Constraint=BODY1   Type=Body`), 'frame.s2k');
    expect(x.diaphragms!.map((d) => d.nodes)).toEqual([['2', '3'], ['4', '5']]);
    expect(report.findings.find((f) => f.code === 'csi.constraintKind')?.params).toEqual({ name: 'BODY1' });
    expect(report.findings.some((f) => f.code === 'csi.tableNotRead' && /CONSTRAINT/.test(String(f.params?.table)))).toBe(false);
  });

  it('says when a mass source counts self-weight twice, or not at all', () => {
    const twice = readSap2000(s2k(`TABLE:  "MASS SOURCE"
   MassSource=MSSSRC1   Elements=Yes   Masses=Yes   Loads=Yes   IsDefault=Yes   LoadPat=DEAD   Multiplier=1
   MassSource=MSSSRC1   Elements=Yes   Masses=Yes   Loads=Yes   IsDefault=Yes   LoadPat=SDL   Multiplier=1`), 'frame.s2k');
    expect(twice.model.mass).toEqual({ elements: true, cases: [{ case: 'DEAD', factor: 1 }, { case: 'SDL', factor: 1 }] });
    expect(twice.report.findings.map((f) => f.code)).toContain('csi.massSelfWeightTwice');
    const none = readSap2000(s2k(`TABLE:  "MASS SOURCE"
   MassSource=MSSSRC1   Elements=No   Masses=Yes   Loads=Yes   IsDefault=Yes   LoadPat=SDL   Multiplier=1`), 'frame.s2k');
    expect(none.report.findings.map((f) => f.code)).toContain('csi.massNoElements');
    const viaDead = readSap2000(s2k(`TABLE:  "MASS SOURCE"
   MassSource=MSSSRC1   Elements=No   Masses=Yes   Loads=Yes   IsDefault=Yes   LoadPat=DEAD   Multiplier=1`), 'frame.s2k');
    expect(viaDead.report.findings.map((f) => f.code)).not.toContain('csi.massNoElements');
  });

  it('reads a stated shear area with its modifier, a zero one as no shear deformation in that plane', () => {
    const { model: x } = readSap2000(s2k(''), 'frame.s2k');
    const s = x.sections.find((q) => q.id === 'G')!;
    expect(s.asy).toBeCloseTo(0.002, 12);
    expect(s.asz! / s.a).toBeGreaterThan(1e5);
  });
});

describe('shear areas go out and come back', () => {
  function frame(shear: boolean): ExchangeModel {
    const x = emptyExchange('f');
    x.nodes = [{ id: '1', x: 0, y: 0, z: 0 }, { id: '2', x: 0, y: 0, z: 3 }, { id: '3', x: 4, y: 0, z: 3 }];
    x.materials = [{ id: 'C', name: 'C', kind: 'concrete', e: 30000, nu: 0.2, rho: 24 }];
    x.sections = [
      { id: 'R', name: 'R', shape: 'rect', b: 0.3, h: 0.5, a: 0.15, iy: 0.3 * 0.5 ** 3 / 12, iz: 0.5 * 0.3 ** 3 / 12, j: 0.0028, ...(shear ? { asy: 0.125, asz: 0.125 } : {}) },
      { id: 'P', name: 'P', a: 0.02, iy: 3e-4, iz: 1e-4, j: 1e-5, ...(shear ? { asy: 0.008, asz: 0.011 } : {}) },
    ];
    x.members = [{ id: 'C1', i: '1', j: '2', section: 'R', material: 'C', kind: 'frame' }, { id: 'B1', i: '2', j: '3', section: 'P', material: 'C', kind: 'frame' }];
    x.supports = [{ node: '1', fixed: ALL_FIXED }];
    x.loadCases = [{ id: 'D', name: 'D', type: 'D' }];
    return x;
  }

  for (const shear of [true, false]) {
    it(`through SAP2000 and ETABS files, ${shear ? 'with' : 'without'} them`, () => {
      const viaSap = readSap2000(writeS2k(frame(shear)).text, 'f.s2k').model;
      const viaEtabs = readEtabs(writeE2k(frame(shear)).text, 'f.e2k').model;
      for (const [way, back] of [['sap2000', viaSap], ['etabs', viaEtabs]] as const) {
        const p = back.sections.find((s) => Math.abs(s.a - 0.02) < 1e-9)!;
        const r = back.sections.find((s) => Math.abs(s.a - 0.15) < 1e-9)!;
        if (shear) {
          expect([p.asy, p.asz], way).toEqual([0.008, 0.011]);
          expect(r.asy, way).toBeCloseTo(0.125, 9);
        } else {
          expect([p.asy, p.asz, r.asy, r.asz], way).toEqual([undefined, undefined, undefined, undefined]);
        }
      }
    });
  }
});

describe('the exchange model\'s rigid floors, mass and stories, put right', () => {
  const base = () => {
    const x = emptyExchange('m');
    x.nodes = [{ id: 'a', x: 0, y: 0, z: 3 }, { id: 'b', x: 1, y: 0, z: 3 }, { id: 'c', x: 1, y: 1, z: 3 }];
    x.loadCases = [{ id: 'D', name: 'D', type: 'D' }];
    return x;
  };

  it('drops what cannot hold and keeps the rest', () => {
    const x = { ...base(),
      diaphragms: [{ id: 'd1', nodes: ['a', 'b', 'ghost'] }, { id: 'd2', nodes: ['b', 'c'] }, { id: 'd3', nodes: 'x' }],
      mass: { elements: 'yes', cases: [{ case: 'D', factor: 1 }, { case: 'D', factor: 2 }, { case: 'nope', factor: 1 }, { case: 'D', factor: -1 }] },
      levels: [{ name: 'Roof', z: 6 }, { name: 'L1', z: 3 }, { name: 'dup', z: 3 }, { name: 4, z: 1 }],
    } as unknown as ExchangeModel;
    expect(checkExchange(x).map((p) => p.code)).toEqual(expect.arrayContaining(['diaphragm.nodes', 'mass.source', 'level.order']));
    const { model, repairs } = repairExchange(x);
    expect(repairs).toBeGreaterThan(0);
    expect(model.diaphragms).toEqual([{ id: 'd1', nodes: ['a', 'b'] }]);
    expect(model.mass).toEqual({ elements: true, cases: [{ case: 'D', factor: 1 }] });
    expect(model.levels).toEqual([{ name: 'L1', z: 3 }, { name: 'Roof', z: 6 }]);
    expect(checkExchange(model)).toEqual([]);
  });

  it('counts nothing to repair in a sound model', () => {
    const x: ExchangeModel = { ...base(), diaphragms: [{ id: 'd', nodes: ['a', 'b', 'c'] }], mass: { elements: true, cases: [{ case: 'D', factor: 1 }] }, levels: [{ name: 'L1', z: 3 }] };
    expect(checkExchange(x)).toEqual([]);
    expect(repairExchange(x).repairs).toBe(0);
  });

  it('refuses shear areas that do not come in pairs', () => {
    const x = { ...base(), materials: [{ id: 'm', name: 'm', kind: 'steel', e: 1, nu: 0.3, rho: 0 }], sections: [{ id: 's', name: 's', a: 1, iy: 1, iz: 1, asy: 0.5 }] } as unknown as ExchangeModel;
    expect(checkExchange(x).map((p) => p.code)).toContain('section.shearArea');
    expect(repairExchange(x).model.sections[0]!.asy).toBeUndefined();
  });
});
