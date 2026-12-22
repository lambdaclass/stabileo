import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readSap2000 } from '../csi/read';
import { writeS2k } from '../csi/write';
import { csiAxes, rollFromCsi, csiAngleFor } from '../csi/assemble';
import { parsePairs, parseS2k } from '../csi/tables';
import { readEtabs, e2kWords } from '../etabs/read';
import { writeE2k } from '../etabs/write';
import { stabileoAxes, unit, sub } from '../axes';
import { guarded } from '../apply';
import { checkExchange } from '../exchange-check';
import { emptyExchange, ALL_FIXED, type ExchangeModel, type Vec3 } from '../exchange';
import { solveReactions, sameReactions } from './soundness/arbitraries';

const KIP = 4.4482216152605, IN = 0.0254;
const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(a), Math.abs(b)));
const closeVec = (a: readonly number[], b: readonly number[], tol = 1e-9) => a.forEach((v, k) => expect(Math.abs(v - b[k]!)).toBeLessThan(tol));

const SAP = `File C:\\models\\frame.$2k was saved on m/d/yy at h:mm:ss
 
TABLE:  "PROGRAM CONTROL"
   ProgramName=SAP2000   Version=24.0.0   ProgLevel=Ultimate   CurrUnits="Kip, in, F"   SteelCode="AISC 360-16"
 
TABLE:  "MATERIAL PROPERTIES 01 - GENERAL"
   Material=A992Fy50   Type=Steel   Grade="Grade 50"   SymType=Isotropic   TempDepend=No
   Material=4000Psi   Type=Concrete   Grade="f'c 4000 psi"   SymType=Isotropic   TempDepend=No
 
TABLE:  "MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES"
   Material=A992Fy50   UnitWeight=2.83564814814815E-04   UnitMass=7.34E-07   E1=29000   G12=11153.8   U12=0.3   A1=6.5E-06
   Material=4000Psi   UnitWeight=8.68055555555556E-05   UnitMass=2.25E-07   E1=3604.9965   G12=1502.08   U12=0.2   A1=5.5E-06
 
TABLE:  "MATERIAL PROPERTIES 03A - STEEL DATA"
   Material=A992Fy50   Fy=50   Fu=65
 
TABLE:  "MATERIAL PROPERTIES 03B - CONCRETE DATA"
   Material=4000Psi   Fc=4
 
TABLE:  "FRAME SECTION PROPERTIES 01 - GENERAL"
   SectionName=W14X90   Material=A992Fy50   Shape="I/Wide Flange"   t3=14   t2=14.5   tf=0.71   tw=0.44   Area=26.5   TorsConst=4.06   I33=999   I22=362 _
        FromFile=Yes   AMod=1   I3Mod=1
   SectionName=COL24   Material=4000Psi   Shape=Rectangular   t3=24   t2=12   AMod=1   I2Mod=0.7   I3Mod=0.7
   SectionName=PIPE   Material=A992Fy50   Shape=Pipe   t3=6   tw=0.25
 
TABLE:  "JOINT COORDINATES"
   Joint=1   CoordSys=GLOBAL   CoordType=Cartesian   XorR=0   Y=0   Z=0   SpecialJt=No   GlobalX=0   GlobalY=0   GlobalZ=0
   Joint=2   CoordSys=GLOBAL   CoordType=Cartesian   XorR=0   Y=0   Z=144   SpecialJt=No   GlobalX=0   GlobalY=0   GlobalZ=144
   Joint=3   CoordSys=GLOBAL   CoordType=Cartesian   XorR=240   Y=0   Z=144   SpecialJt=No   GlobalX=240   GlobalY=0   GlobalZ=144
   Joint=4   CoordSys=GLOBAL   CoordType=Cartesian   XorR=240   Y=0   Z=0   SpecialJt=No   GlobalX=240   GlobalY=0   GlobalZ=0
   Joint=5   CoordSys=GLOBAL   CoordType=Cartesian   XorR=500   Y=0   Z=0   SpecialJt=No   GlobalX=500   GlobalY=0   GlobalZ=0
 
TABLE:  "CONNECTIVITY - FRAME"
   Frame=C1   JointI=1   JointJ=2   IsCurved=No
   Frame=B1   JointI=2   JointJ=3   IsCurved=No
   Frame=C2   JointI=4   JointJ=3   IsCurved=No
   Frame=BR   JointI=1   JointJ=3   IsCurved=No
 
TABLE:  "FRAME SECTION ASSIGNMENTS"
   Frame=C1   SectionType=Rectangular   AutoSelect=N.A.   AnalSect=COL24   DesignSect=COL24   MatProp=Default
   Frame=B1   SectionType="I/Wide Flange"   AutoSelect=N.A.   AnalSect=W14X90   DesignSect=W14X90   MatProp=Default
   Frame=C2   SectionType=Rectangular   AutoSelect=N.A.   AnalSect=COL24   DesignSect=COL24   MatProp=Default
   Frame=BR   SectionType=Pipe   AutoSelect=N.A.   AnalSect=PIPE   DesignSect=PIPE   MatProp=Default
 
TABLE:  "FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL"
   Frame=C2   Angle=90   AdvanceAxes=No
 
TABLE:  "FRAME RELEASE ASSIGNMENTS 1 - GENERAL"
   Frame=BR   PI=No   V2I=No   V3I=No   TI=Yes   M2I=Yes   M3I=Yes   PJ=No   V2J=No   V3J=No   TJ=No   M2J=Yes   M3J=Yes   PartialFix=No
 
TABLE:  "JOINT RESTRAINT ASSIGNMENTS"
   Joint=1   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
   Joint=4   U1=Yes   U2=Yes   U3=Yes   R1=No   R2=No   R3=No
 
TABLE:  "LOAD PATTERN DEFINITIONS"
   LoadPat=DEAD   DesignType=Dead   SelfWtMult=1
   LoadPat=LIVE   DesignType=Live   SelfWtMult=0
   LoadPat=WIND   DesignType=Wind   SelfWtMult=0
 
TABLE:  "LOAD CASE DEFINITIONS"
   Case=DEAD   Type=LinStatic   InitialCond=Zero
   Case=LIVE   Type=LinStatic   InitialCond=Zero
   Case=WIND   Type=LinStatic   InitialCond=Zero
   Case=MODAL   Type=LinModal   InitialCond=Zero
   Case=DL   Type=LinStatic   InitialCond=Zero
 
TABLE:  "CASE - STATIC 1 - LOAD ASSIGNMENTS"
   Case=DEAD   LoadType="Load pattern"   LoadName=DEAD   LoadSF=1
   Case=LIVE   LoadType="Load pattern"   LoadName=LIVE   LoadSF=1
   Case=WIND   LoadType="Load pattern"   LoadName=WIND   LoadSF=1
   Case=DL   LoadType="Load pattern"   LoadName=DEAD   LoadSF=1
   Case=DL   LoadType="Load pattern"   LoadName=LIVE   LoadSF=1
 
TABLE:  "COMBINATION DEFINITIONS"
   ComboName=U1   ComboType="Linear Add"   AutoDesign=No   CaseType="Linear Static"   CaseName=DEAD   ScaleFactor=1.2   SteelDesign=None
   ComboName=U1   CaseType="Linear Static"   CaseName=LIVE   ScaleFactor=1.6
   ComboName=U2   ComboType="Linear Add"   AutoDesign=No   CaseType="Response Combo"   CaseName=U1   ScaleFactor=1
   ComboName=U2   CaseType="Linear Static"   CaseName=WIND   ScaleFactor=0.5
   ComboName=ENV   ComboType=Envelope   AutoDesign=No   CaseType="Response Combo"   CaseName=U1   ScaleFactor=1
   ComboName=U3   ComboType="Linear Add"   AutoDesign=No   CaseType="Linear Modal"   CaseName=MODAL   ScaleFactor=1
 
TABLE:  "JOINT LOADS - FORCE"
   Joint=2   LoadPat=WIND   CoordSys=GLOBAL   F1=10   F2=0   F3=0   M1=0   M2=0   M3=0
 
TABLE:  "FRAME LOADS - DISTRIBUTED"
   Frame=B1   LoadPat=LIVE   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=RelDist   RelDistA=0   RelDistB=1   AbsDistA=0   AbsDistB=240   FOverLA=0.1   FOverLB=0.1
   Frame=B1   LoadPat=DEAD   CoordSys=Local   Type=Force   Dir=2   DistType=AbsDist   RelDistA=0.25   RelDistB=0.5   AbsDistA=60   AbsDistB=120   FOverLA=-0.05   FOverLB=-0.08
 
TABLE:  "FRAME LOADS - POINT"
   Frame=B1   LoadPat=LIVE   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=RelDist   RelDist=0.5   AbsDist=120   Force=5
 
END TABLE DATA
`;

const ETABS = `$ File C:\\x\\tower.e2k saved 1/1/2026 in ETABS 21.0.0

$ PROGRAM INFORMATION
  PROGRAM  "ETABS"  VERSION "21.0.0"

$ CONTROLS
  UNITS  "N"  "MM"  "C"

$ STORIES - IN SEQUENCE FROM TOP
  STORY "Roof"  HEIGHT 3000 MASTERSTORY "Yes"
  STORY "L1"  HEIGHT 4000 SIMILARTO "Roof"
  STORY "Base"  ELEV 0

$ MATERIAL PROPERTIES
  MATERIAL  "S275"    TYPE "Steel"    WEIGHTPERVOLUME 7.6973E-05
  MATERIAL  "S275"    SYMTYPE "Isotropic"  E 210000  U 0.3  A 0.000012
  MATERIAL  "S275"  FY 275  FU 430
  MATERIAL  "C30"    TYPE "Concrete"    WEIGHTPERVOLUME 2.4E-05
  MATERIAL  "C30"    SYMTYPE "Isotropic"  E 33000  U 0.2  A 0.00001
  MATERIAL  "C30"    FC 30

$ FRAME SECTIONS
  FRAMESECTION  "HEB300"  MATERIAL "S275"  SHAPE "HEB300"  FILE "EURO"
  FRAMESECTION  "IPE360"  MATERIAL "S275"  SHAPE "Steel I/Wide Flange"  D 360 B 170 TF 12.7 TW 8
  FRAMESECTION  "V30x60"  MATERIAL "C30"  SHAPE "Concrete Rectangular"  D 600 B 300
  FRAMESECTION  "V30x60"  I3MOD 0.35 I2MOD 0.35
  FRAMESECTION  "CF"  MATERIAL "S275"  SHAPE "Cold Formed C"  D 160 B 60 T 3 LIP 15

$ SHELL PROPERTIES
  SHELLPROP  "Slab1"  PROPTYPE  "Slab"  MATERIAL "C30"  MODELINGTYPE "ShellThin"  SLABTYPE "Slab"  SLABTHICKNESS 200
  SHELLPROP  "Deck"  PROPTYPE  "Deck"  DECKTYPE "Filled"  CONCMATERIAL "C30"  DECKSLABDEPTH 60
  SHELLPROP  "Wall1"  PROPTYPE  "Wall"  MATERIAL "C30"  MODELINGTYPE "ShellThin"  WALLTHICKNESS 250

$ POINT COORDINATES
  POINT "1"  0 0
  POINT "2"  6000 0
  POINT "3"  6000 5000
  POINT "4"  0 5000
  POINT "5"  3000 0 500

$ LINE CONNECTIVITIES
  LINE  "C1"  COLUMN  "1"  "1"  1
  LINE  "C2"  COLUMN  "2"  "2"  2
  LINE  "B1"  BEAM  "1"  "5"  0
  LINE  "B2"  BEAM  "5"  "2"  0
  LINE  "D1"  BRACE  "1"  "2"  1

$ AREA CONNECTIVITIES
  AREA "F1"  FLOOR  4  "1"  "2"  "3"  "4"  0  0  0  0
  AREA "W1"  PANEL  4  "3"  "4"  "4"  "3"  1  1  0  0

$ POINT ASSIGNS
  POINTASSIGN  "1"  "Base"  RESTRAINT "UX UY UZ RX RY RZ"
  POINTASSIGN  "2"  "Base"  RESTRAINT "UX UY UZ"  DIAPH "DISCONNECTED"
  POINTASSIGN  "1"  "L1"  DIAPH "D1"

$ LINE ASSIGNS
  LINEASSIGN  "C1"  "L1"  SECTION "HEB300"  ANG 90
  LINEASSIGN  "C1"  "Roof"  SECTION "HEB300"
  LINEASSIGN  "C2"  "Roof"  SECTION "V30x60"
  LINEASSIGN  "B1"  "L1"  SECTION "IPE360"  RELEASE "PINNED"CARDINALPT 8
  LINEASSIGN  "B2"  "L1"  SECTION "IPE360"  RELEASE "M3J"
  LINEASSIGN  "B1"  "L1"  MINNUMSTA 3
  LINEASSIGN  "D1"  "L1"  SECTION "CF"

$ AREA ASSIGNS
  AREAASSIGN  "F1"  "L1"  SECTION "Deck"
  AREAASSIGN  "W1"  "Roof"  SECTION "Wall1"

$ LOAD PATTERNS
  LOADPATTERN "Dead"  TYPE  "Dead"  SELFWEIGHT  1
  LOADPATTERN "Live"  TYPE  "Live"  SELFWEIGHT  0

$ POINT OBJECT LOADS
  POINTLOAD  "1"  "Roof"  TYPE "FORCE"  LC "Live"  FX 10000

$ FRAME OBJECT LOADS
  LINELOAD  "B1"  "L1"  TYPE "UNIFF"  DIR "GRAV"  LC "Dead"  FVAL 5
  LINELOAD  "B2"  "L1"  TYPE "TRAPF"  DIR "GRAV"  LC "Live"  FSTART 2  FEND 4  RDSTART 0.25  RDEND 0.75
  LINELOAD  "B2"  "L1"  TYPE "POINTF"  DIR "GRAV"  LC "Live"  FVAL 20000  RDIST 0.5

$ SHELL OBJECT LOADS
  AREALOAD  "F1"  "L1"  TYPE "UNIFF"  DIR "GRAV"  LC "Live"  FVAL 0.003
  AREALOAD  "W1"  "Roof"  TYPE "UNIFF"  DIR "Y"  LC "Live"  FVAL 0.001

$ LOAD CASES
  LOADCASE "Dead"  TYPE  "Linear Static"  INITCOND  "PRESET"
  LOADCASE "Dead"  LOADPAT  "Dead"  SF 1
  LOADCASE "Live"  TYPE  "Linear Static"  INITCOND  "PRESET"
  LOADCASE "Live"  LOADPAT  "Live"  SF 1

$ LOAD COMBINATIONS
  COMBO "ULS"  TYPE "Linear Add"
  COMBO "ULS"  LOADCASE  "Dead"  SF 1.35
  COMBO "ULS"  LOADCASE  "Live"  SF 1.5
  COMBO "ULS2"  TYPE "Linear Add"
  COMBO "ULS2"  LOADCOMBO "ULS"  SF 0.5

$ END OF MODEL FILE
`;

const ezOf = (x: ExchangeModel, id: string): Vec3 => {
  const m = x.members.find((q) => q.id === id)!;
  const at = (n: string) => { const p = x.nodes.find((q) => q.id === n)!; return [p.x, p.y, p.z] as Vec3; };
  return stabileoAxes(unit(sub(at(m.j), at(m.i))), m.roll ?? 0).ez;
};

describe('CSI local axes', () => {
  it('a beam turns its local 2 from up toward local 3, a column from +X, and Stabileo keeps local 2 as its z', () => {
    closeVec(csiAxes([1, 0, 0]).e2, [0, 0, 1]);
    closeVec(csiAxes([1, 0, 0], 90).e2, [0, -1, 0]);
    closeVec(csiAxes([0, 0, 1]).e2, [1, 0, 0]);
    closeVec(csiAxes([0, 0, 1], 90).e2, [0, 1, 0]);
    expect(rollFromCsi([1, 0, 0], 0)).toBe(0);
  });

  it('for any direction and angle, the roll and the angle go there and back', () => {
    fc.assert(fc.property(fc.tuple(fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true })), fc.integer({ min: -179, max: 180 }), (v, angle) => {
      if (Math.hypot(...v) < 1e-3) return;
      const ex = unit(v as Vec3);
      const roll = rollFromCsi(ex, angle);
      closeVec(stabileoAxes(ex, roll).ez, csiAxes(ex, angle).e2, 1e-6);
      const back = csiAngleFor(ex, stabileoAxes(ex, roll).ez);
      expect(Math.abs(((back - angle + 540) % 360) - 180)).toBeLessThan(1e-5);
    }), { numRuns: 500, seed: 4 });
  });
});

describe('SAP2000 text files', () => {
  it('reads rows over continued lines, quoted values and doubled quotes', () => {
    expect(parsePairs('Grade="f\'c 4000 psi"   Notes="say ""hi"""   E1=29000')).toEqual({ Grade: "f'c 4000 psi", Notes: 'say "hi"', E1: '29000' });
    const t = parseS2k(SAP);
    expect(t.get('FRAME SECTION PROPERTIES 01 - GENERAL')![0]!.FromFile).toBe('Yes');
  });

  const out = readSap2000(SAP, 'frame.$2k');
  const x = out.model;

  it('converts kip and inch to kN and m, and reads materials with their strengths', () => {
    const steel = x.materials.find((m) => m.id === 'A992Fy50')!;
    close(steel.e, (29000 * KIP) / IN ** 2 / 1000);
    close(steel.rho, (2.83564814814815e-4 * KIP) / IN ** 3);
    close(steel.fy!, (50 * KIP) / IN ** 2 / 1000);
    expect(steel.kind).toBe('steel');
    const conc = x.materials.find((m) => m.id === '4000Psi')!;
    expect(conc.kind).toBe('concrete');
    close(conc.fc!, (4 * KIP) / IN ** 2 / 1000);
    close(x.nodes.find((n) => n.id === '3')!.x, 240 * IN);
  });

  it('takes catalogue profiles from the library, others by their dimensions with the modifiers applied', () => {
    const w = x.sections.find((s) => s.id === 'W14X90')!;
    expect(w.catalogue).toBe('AISC W14x90');
    const col = x.sections.find((s) => s.id === 'COL24')!;
    expect(col.catalogue).toBeUndefined();
    close(col.b!, 12 * IN); close(col.h!, 24 * IN);
    close(col.iy, (0.7 * (12 * IN) * (24 * IN) ** 3) / 12);
    close(col.iz, (0.7 * (24 * IN) * (12 * IN) ** 3) / 12);
    const pipe = x.sections.find((s) => s.id === 'PIPE')!;
    expect(pipe.shape).toBe('CHS');
    close(pipe.t!, 0.25 * IN);
  });

  it('orients members by SAP2000\'s local axes and reads releases and restraints', () => {
    closeVec(ezOf(x, 'C1'), [1, 0, 0]);
    closeVec(ezOf(x, 'C2'), [0, 1, 0]);
    closeVec(ezOf(x, 'B1'), [0, 0, 1]);
    const br = x.members.find((m) => m.id === 'BR')!;
    expect(br.releaseI).toEqual({ t: true, my: true, mz: true });
    expect(br.releaseJ).toEqual({ my: true, mz: true });
    expect(x.supports.find((s) => s.node === '1')!.fixed).toEqual(ALL_FIXED);
    expect(x.supports.find((s) => s.node === '4')!.fixed).toEqual({ tx: true, ty: true, tz: true, rx: false, ry: false, rz: false });
  });

  it('expands cases and nested combinations into patterns, and leaves out what is not linear', () => {
    expect(x.loadCases.map((c) => [c.id, c.type, c.selfWeight?.factor])).toEqual([['DEAD', 'D', -1], ['LIVE', 'L', undefined], ['WIND', 'W', undefined]]);
    const combo = (n: string) => x.combinations.find((c) => c.name === n)?.factors;
    expect(combo('DL')).toEqual([{ case: 'DEAD', factor: 1 }, { case: 'LIVE', factor: 1 }]);
    expect(combo('U1')).toEqual([{ case: 'DEAD', factor: 1.2 }, { case: 'LIVE', factor: 1.6 }]);
    expect(combo('U2')).toEqual([{ case: 'DEAD', factor: 1.2 }, { case: 'LIVE', factor: 1.6 }, { case: 'WIND', factor: 0.5 }]);
    expect(combo('ENV')).toBeUndefined();
    expect(combo('U3')).toBeUndefined();
    expect(out.report.findings.map((f) => f.code)).toEqual(expect.arrayContaining(['csi.comboKind', 'csi.caseKind', 'csi.unusedJoints']));
  });

  it('reads joint, distributed and point loads in their directions and spans', () => {
    const loads = x.loads;
    const nodal = loads.find((l) => l.kind === 'nodal')!;
    expect(nodal.kind === 'nodal' && nodal.f[0]).toBeCloseTo(10 * KIP, 9);
    const whole = loads.find((l) => l.kind === 'memberLine' && l.case === 'LIVE')!;
    expect(whole.kind === 'memberLine' && whole.a).toBeUndefined();
    if (whole.kind === 'memberLine') closeVec(whole.q1, [0, 0, (-0.1 * KIP) / IN]);
    const part = loads.find((l) => l.kind === 'memberLine' && l.case === 'DEAD')!;
    if (part.kind !== 'memberLine') throw new Error();
    expect(part.frame).toBe('local');
    close(part.a!, 60 * IN); close(part.b!, 120 * IN);
    closeVec(part.q1, [0, 0, (-0.05 * KIP) / IN]);
    closeVec(part.q2, [0, 0, (-0.08 * KIP) / IN]);
    const point = loads.find((l) => l.kind === 'memberPoint')!;
    if (point.kind !== 'memberPoint') throw new Error();
    close(point.a, 120 * IN);
    closeVec(point.p, [0, 0, -5 * KIP]);
  });

  it('is installable as read', () => {
    expect(checkExchange(x)).toEqual([]);
  });

  it('refuses a file that is not one', () => {
    expect(() => readSap2000('hello', 'x.s2k')).toThrow(/not a SAP2000/);
  });
});

describe('ETABS text files', () => {
  const out = readEtabs(ETABS, 'tower.e2k');
  const x = out.model;
  const node = (id: string) => { const n = x.nodes.find((q) => q.id === id); return n ? [n.x, n.y, n.z] : undefined; };

  it('places points by story, below it by their offset, in N and mm', () => {
    closeVec(node('1@Base')!, [0, 0, 0]);
    closeVec(node('1@L1')!, [0, 0, 4]);
    closeVec(node('1@Roof')!, [0, 0, 7]);
    closeVec(node('5@L1')!, [3, 0, 3.5]);
  });

  it('runs columns and braces up from the story below, beams on their story, a column over two stories', () => {
    const m = (id: string) => x.members.find((q) => q.id === id)!;
    expect([m('C1@L1').i, m('C1@L1').j]).toEqual(['1@Base', '1@L1']);
    expect([m('C1@Roof').i, m('C1@Roof').j]).toEqual(['1@L1', '1@Roof']);
    expect([m('C2@Roof').i, m('C2@Roof').j]).toEqual(['2@Base', '2@Roof']);
    expect([m('B1@L1').i, m('B1@L1').j]).toEqual(['1@L1', '5@L1']);
    expect([m('D1@L1').i, m('D1@L1').j]).toEqual(['1@Base', '2@L1']);
    closeVec(ezOf(x, 'C1@L1'), [0, 1, 0]);
    expect(m('B1@L1').releaseI).toEqual({ my: true, mz: true });
    expect(m('B1@L1').releaseJ).toEqual({ my: true, mz: true });
    expect(m('B1@L1').section).toBe('IPE360');
    expect(m('B2@L1').releaseJ).toEqual({ my: true });
  });

  it('reads catalogue, dimensioned, modified and cold-formed sections', () => {
    const s = (id: string) => x.sections.find((q) => q.id === id)!;
    expect(s('HEB300').catalogue).toBe('HEB 300');
    expect(s('IPE360').catalogue).toBe('IPE 360');
    close(s('V30x60').iy, (0.35 * 0.3 * 0.6 ** 3) / 12);
    close(s('CF').a, (160 * 3 + 2 * 57 * 3 + 2 * 12 * 3) * 1e-6);
    expect(s('CF').shape).toBe('U');
  });

  it('turns a deck floor into a one-way area load, keeps a wall as a shell with its load', () => {
    const area = x.loads.find((l) => l.kind === 'area')!;
    if (area.kind !== 'area') throw new Error();
    closeVec(area.f, [0, 0, -3]);
    expect(area.distribution).toBe('oneWay');
    expect(area.outline.map((p) => p[2])).toEqual([4, 4, 4, 4]);
    const wall = x.shells.find((q) => q.id === 'W1@Roof')!;
    expect(wall.nodes).toEqual(['3@L1', '4@L1', '4@Roof', '3@Roof']);
    close(wall.thickness, 0.25);
    const p = x.loads.find((l) => l.kind === 'shellPressure')!;
    expect(p).toMatchObject({ frame: 'global', q: 1, dir: [0, 1, 0] });
    expect(out.report.findings.map((f) => f.code)).toEqual(expect.arrayContaining(['etabs.floorAsLoads', 'csi.insertionPoint']));
    expect(x.diaphragms).toBeUndefined();
  });

  it('reads loads in N and mm and expands nested combinations', () => {
    const point = x.loads.find((l) => l.kind === 'nodal')!;
    expect(point).toMatchObject({ node: '1@Roof', f: [10, 0, 0] });
    const trap = x.loads.find((l) => l.kind === 'memberLine' && l.member === 'B2@L1')!;
    if (trap.kind !== 'memberLine') throw new Error();
    const len = Math.hypot(3, 0.5);
    close(trap.a!, 0.25 * len); close(trap.b!, 0.75 * len);
    closeVec(trap.q1, [0, 0, -2]); closeVec(trap.q2, [0, 0, -4]);
    expect(x.combinations.find((c) => c.name === 'ULS2')!.factors).toEqual([{ case: 'Dead', factor: 0.675 }, { case: 'Live', factor: 0.75 }]);
  });

  it('splits words at quotes with no space after them', () => {
    expect(e2kWords('LINEASSIGN "B1" "L1" RELEASE "PINNED"CARDINALPT 8').map((w) => w.text)).toEqual(['LINEASSIGN', 'B1', 'L1', 'RELEASE', 'PINNED', 'CARDINALPT', '8']);
  });

  it('is installable as read, and refuses a file without units', () => {
    expect(checkExchange(x)).toEqual([]);
    expect(() => readEtabs('$ nothing\n  POINT "1" 0 0', 'x.e2k')).toThrow(/not an ETABS/);
  });
});

function slab(): ExchangeModel {
  const x = emptyExchange('slab');
  const c = [[0, 0], [4, 0], [4, 3], [0, 3]];
  c.forEach(([a, b], k) => { x.nodes.push({ id: `b${k}`, x: a!, y: b!, z: 0 }, { id: `t${k}`, x: a!, y: b!, z: 3 }); });
  x.materials.push({ id: 'C25', name: 'C25', kind: 'concrete', e: 30000, nu: 0.2, rho: 25, fc: 25 });
  x.sections.push({ id: 'R', name: 'R 300x300', shape: 'rect', a: 0.09, iy: 0.000675, iz: 0.000675, j: 0.00114, b: 0.3, h: 0.3 });
  c.forEach((_, k) => {
    x.members.push({ id: `col${k}`, i: `b${k}`, j: `t${k}`, section: 'R', material: 'C25', kind: 'frame' });
    x.members.push({ id: `beam${k}`, i: `t${k}`, j: `t${(k + 1) % 4}`, section: 'R', material: 'C25', kind: 'frame', roll: 15 * k });
    x.supports.push({ node: `b${k}`, fixed: { ...ALL_FIXED } });
  });
  x.shells.push({ id: 'S1', nodes: ['t0', 't1', 't2', 't3'], material: 'C25', thickness: 0.15 });
  x.loadCases.push({ id: 'D', name: 'DEAD', type: 'D', selfWeight: { axis: 'Z', factor: -1 } }, { id: 'L', name: 'LIVE', type: 'L' });
  x.loads.push({ kind: 'shellPressure', case: 'L', shell: 'S1', frame: 'global', q: 3, dir: [0, 0, -1] });
  x.loads.push({ kind: 'memberLine', case: 'L', member: 'beam1', frame: 'local', q1: [0, 1.5, -2], q2: [0, 0.5, -6], a: 0.5, b: 2.5 });
  x.loads.push({ kind: 'memberTemperature', case: 'L', member: 'beam2', dt: 20 });
  x.loads.push({ kind: 'nodal', case: 'L', node: 't2', f: [5, -3, 0], m: [0, 0, 2] });
  x.combinations.push({ id: 'C1', name: 'ULS', factors: [{ case: 'D', factor: 1.2 }, { case: 'L', factor: 1.6 }] });
  return x;
}

describe('a frame with a slab through the writers and back', () => {
  it('SAP2000 gives the same reactions, shell and local loads included', () => {
    const x = slab();
    const back = guarded(readSap2000(writeS2k(x).text, 'slab.s2k'));
    expect(back.report.findings.filter((f) => f.level === 'blocking')).toEqual([]);
    expect(back.model.shells).toHaveLength(1);
    const diff = sameReactions(solveReactions(back.model), solveReactions(x));
    expect(diff).toBeNull();
  }, 60_000);

  it('ETABS writes the slab as a floor, which comes back meshed as ETABS meshes it, in equilibrium with the same loads', () => {
    const x = slab();
    const text = writeE2k(x).text;
    expect(text).toMatch(/AREA "S1"\s+FLOOR\s+4/);
    expect(text).toMatch(/SHELLPROP\s+"SLAB\d+"\s+PROPTYPE\s+"Slab"/);
    const back = guarded(readEtabs(text, 'slab.e2k'));
    expect(back.model.shells.length).toBeGreaterThan(4);
    expect(back.model.shells.every((q) => q.id.startsWith('S1@Story1#'))).toBe(true);
    const total = (r: Record<string, number[]>) => Object.entries(r).filter(([k]) => k.startsWith('ULS@')).reduce((s, [, v]) => s + v[2]!, 0);
    expect(total(solveReactions(back.model))).toBeCloseTo(total(solveReactions(x)), 6);
    const noSlab = { ...x, shells: [], loads: x.loads.filter((l) => l.kind !== 'shellPressure') };
    const back2 = guarded(readEtabs(writeE2k(noSlab).text, 'frame.e2k'));
    expect(sameReactions(solveReactions(back2.model), solveReactions(noSlab))).toBeNull();
  });
});

const mutate = (text: string) => fc.array(fc.record({ kind: fc.constantFrom('drop', 'dup', 'cut', 'num', 'swap', 'junk'), at: fc.nat(), arg: fc.nat() }), { maxLength: 8 }).map((ops) => {
  let lines = text.split('\n');
  for (const op of ops) {
    const k = op.at % lines.length;
    const line = lines[k]!;
    if (op.kind === 'drop') lines.splice(k, 1);
    else if (op.kind === 'dup') lines.splice(k, 0, line);
    else if (op.kind === 'cut') lines[k] = line.slice(0, op.arg % (line.length + 1));
    else if (op.kind === 'num') lines[k] = line.replace(/-?\d+(\.\d+)?/, ['NaN', '1e400', '-0', '0', '-1e9', '"'][op.arg % 6]!);
    else if (op.kind === 'swap') { const j = op.arg % lines.length; [lines[k], lines[j]] = [lines[j]!, line]; }
    else lines[k] = line + ['  _', ' "', ' =', ' \u0000', ' X=', ' "a""b'][op.arg % 6];
    if (!lines.length) lines = [''];
  }
  return lines.join('\n');
});

describe('a damaged SAP2000 or ETABS file never breaks the import', () => {
  it('SAP2000: either refused by name, or read into a model that installs', () => {
    fc.assert(fc.property(mutate(SAP), (text) => {
      let out;
      try { out = readSap2000(text, 'x.s2k'); } catch (e) { expect(String(e)).toMatch(/not a SAP2000/); return; }
      const g = guarded(out);
      expect(checkExchange(g.model)).toEqual([]);
    }), { numRuns: 400, seed: 21 });
  }, 120_000);

  it('ETABS: either refused by name, or read into a model that installs', () => {
    fc.assert(fc.property(mutate(ETABS), (text) => {
      let out;
      try { out = readEtabs(text, 'x.e2k'); } catch (e) { expect(String(e)).toMatch(/not an ETABS/); return; }
      const g = guarded(out);
      expect(checkExchange(g.model)).toEqual([]);
    }), { numRuns: 400, seed: 22 });
  }, 120_000);
});
