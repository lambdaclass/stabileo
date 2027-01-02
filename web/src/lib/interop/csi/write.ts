import { norm, stabileoAxes, sub, unit } from '../axes';
import { catalogueProfile, circleSection, iSection, pipeSection, rectangleSection, tubeSection } from '../sections';
import type { ExchangeModel, XCaseType, XMember, XMaterial, XSection, Vec3 } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { csiAngleFor } from './assemble';
import { formatS2k, type CsiRow } from './tables';
import { rigidSpan, toJoint, type RigidSpan } from '../rigid-ends';

export const fmt = (v: number) => {
  if (!Number.isFinite(v)) return '0';
  const r = Number(v.toPrecision(12));
  return Object.is(r, -0) ? '0' : String(r);
};

export const DESIGN_TYPE: Record<XCaseType, string> = { D: 'Dead', L: 'Live', Lr: 'Roof Live', S: 'Snow', W: 'Wind', E: 'Quake', T: 'Temperature', R: 'Other', other: 'Other' };

export const MATERIAL_TYPE = (m: XMaterial) => (m.kind === 'steel' ? 'Steel' : m.kind === 'concrete' ? 'Concrete' : m.kind === 'aluminium' ? 'Aluminum' : 'Other');

/** A load's vector split into the directions CSI names, each with its value; local y is −3. */
export function csiComponents(frame: 'local' | 'global' | 'projected', v: Vec3): Array<{ dir: string; k: number }> {
  const names = frame === 'local' ? ['1', '3', '2'] : frame === 'projected' ? ['X Projected', 'Y Projected', 'Z Projected'] : ['X', 'Y', 'Z'];
  const sign = frame === 'local' ? [1, -1, 1] : [1, 1, 1];
  return [0, 1, 2].flatMap((c) => (v[c] !== 0 ? [{ dir: names[c]!, k: v[c]! * sign[c]! }] : []));
}

/** The CSI angle of a member as Stabileo orients it. */
export function memberAngle(x: ExchangeModel, m: XMember, reversed = false): number {
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const ex = unit(sub(at.get(m.j)!, at.get(m.i)!));
  const { ez } = stabileoAxes(ex, m.roll ?? 0);
  return csiAngleFor(reversed ? [-ex[0], -ex[1], -ex[2]] : ex, ez);
}

/** Each load case by its name, or its id where two share a name: what the programs show as the pattern. */
export function patternNames(x: ExchangeModel): Map<string, string> {
  const count = new Map<string, number>();
  for (const c of x.loadCases) count.set(c.name, (count.get(c.name) ?? 0) + 1);
  const out = new Map<string, string>();
  const taken = new Set<string>();
  for (const c of x.loadCases) {
    let name = c.name.trim() && count.get(c.name) === 1 ? c.name.trim() : c.id;
    while (taken.has(name)) name = `${name}_${c.id}`;
    taken.add(name);
    out.set(c.id, name);
  }
  return out;
}

/** Each section by the name the program would know it by: its catalogue profile as CSI writes it (IPE300, W14X90), else its id. */
export function sectionNames(x: ExchangeModel): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  for (const s of x.sections) {
    let name = s.id;
    if (s.catalogue) {
      const csi = s.catalogue.replace(/^AISC\s+/, '').replace(/\s+/g, '').toUpperCase();
      name = [csi, s.catalogue].find((n) => catalogueProfile(n)?.name === s.catalogue) ?? s.id;
    }
    while (taken.has(name)) name = `${name}_${s.id}`;
    taken.add(name);
    out.set(s.id, name);
  }
  return out;
}

/** Whether the section's dimensions give its own properties, so a program computing from them analyses the same section. */
export function dimensionsHold(s: XSection): boolean {
  const d = s.shape === 'rect' && s.b && s.h ? rectangleSection(s.id, s.b, s.h)
    : s.shape === 'circle' && s.h ? circleSection(s.id, s.h)
    : s.shape === 'CHS' && s.h && s.t ? pipeSection(s.id, s.h, s.t)
    : s.shape === 'RHS' && s.h && s.b && s.t ? tubeSection(s.id, s.h, s.b, s.t)
    : (s.shape === 'I' || s.shape === 'H') && s.h && s.b && s.tf && s.tw ? iSection(s.id, s.h, s.b, s.tf, s.tw) : null;
  if (!d) return false;
  return (['a', 'iy', 'iz'] as const).every((k) => Math.abs(d[k] - s[k]) <= 1e-6 * s[k]) && (s.j === undefined || d.j === undefined || Math.abs(d.j - s.j) <= 1e-6 * s.j);
}

/** Each section with the material most of its members use; the others keep theirs as an override. */
export function sectionMaterials(x: ExchangeModel): Map<string, string> {
  const count = new Map<string, Map<string, number>>();
  for (const m of x.members) {
    const c = count.get(m.section) ?? new Map<string, number>();
    c.set(m.material, (c.get(m.material) ?? 0) + 1);
    count.set(m.section, c);
  }
  return new Map([...count].map(([s, c]) => [s, [...c].sort((a, b) => b[1] - a[1])[0]![0]]));
}

/** Plastic and elastic moduli and radii for the General shape, from the section's own properties. */
/** SAP2000 reads a shear area of zero as no shear deformation, which is what a section without one is in Stabileo; a shape it computes itself also gets its shear area modifiers set to zero. */
export function shearProps(s: XSection): { AS2: string; AS3: string } {
  return { AS2: s.asy ? fmt(s.asy) : '0', AS3: s.asz ? fmt(s.asz) : '0' };
}

export function generalProps(s: XSection): CsiRow {
  const h = s.h ?? Math.sqrt((12 * s.iy) / s.a), b = s.b ?? Math.sqrt((12 * s.iz) / s.a);
  const s33 = s.iy / (h / 2), s22 = s.iz / (b / 2);
  return {
    t3: fmt(h), t2: fmt(b), Area: fmt(s.a), TorsConst: fmt(s.j ?? 0), I33: fmt(s.iy), I22: fmt(s.iz), I23: '0', ...shearProps(s),
    S33Top: fmt(s33), S33Bot: fmt(s33), S22Left: fmt(s22), S22Right: fmt(s22), Z33: fmt(1.12 * s33), Z22: fmt(1.12 * s22),
    R33: fmt(Math.sqrt(s.iy / s.a)), R22: fmt(Math.sqrt(s.iz / s.a)),
  };
}

/** SAP2000's shape and dimensions of a section, or the General shape by its properties. */
export function frameShape(s: XSection): { shape: string; row: CsiRow } {
  const p = { Area: fmt(s.a), TorsConst: fmt(s.j ?? 0), I33: fmt(s.iy), I22: fmt(s.iz), ...shearProps(s) };
  if ((s.shape === 'I' || s.shape === 'H') && s.h && s.b && s.tf && s.tw) return { shape: 'I/Wide Flange', row: { t3: fmt(s.h), t2: fmt(s.b), tf: fmt(s.tf), tw: fmt(s.tw), t2b: fmt(s.b), tfb: fmt(s.tf), ...p } };
  if (s.shape === 'RHS' && s.h && s.b && s.t) return { shape: 'Box/Tube', row: { t3: fmt(s.h), t2: fmt(s.b), tf: fmt(s.t), tw: fmt(s.t), ...p } };
  if (s.shape === 'CHS' && s.h && s.t) return { shape: 'Pipe', row: { t3: fmt(s.h), tw: fmt(s.t), ...p } };
  if (s.shape === 'rect' && s.h && s.b) return { shape: 'Rectangular', row: { t3: fmt(s.h), t2: fmt(s.b), ...p } };
  if (s.shape === 'circle' && s.h) return { shape: 'Circle', row: { t3: fmt(s.h), ...p } };
  return { shape: 'General', row: generalProps(s) };
}

/** Whether SAP2000, computing from the dimensions, would give the section properties other than Stabileo's. */
export function dimensionsDiffer(s: XSection, shape: string): boolean {
  if (shape !== 'I/Wide Flange') return false;
  const d = iSection(s.id, s.h!, s.b!, s.tf!, s.tw!);
  return (['a', 'iy', 'iz'] as const).some((k) => Math.abs(d[k] - s[k]) > 0.01 * s[k]);
}

export function writeS2k(x: ExchangeModel): { text: string; report: ExchangeReport } {
  const f = new Findings();
  const T: Array<[string, CsiRow[]]> = [];
  const table = (name: string) => { const rs: CsiRow[] = []; T.push([name, rs]); return rs; };
  table('PROGRAM CONTROL').push({ ProgramName: 'SAP2000', Version: '20.0.0', CurrUnits: 'KN, m, C' });
  table('ACTIVE DEGREES OF FREEDOM').push({ UX: 'Yes', UY: 'Yes', UZ: 'Yes', RX: 'Yes', RY: 'Yes', RZ: 'Yes' });

  const m1 = table('MATERIAL PROPERTIES 01 - GENERAL'), m2 = table('MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES');
  const m3a = table('MATERIAL PROPERTIES 03A - STEEL DATA'), m3b = table('MATERIAL PROPERTIES 03B - CONCRETE DATA');
  for (const m of x.materials) {
    const type = MATERIAL_TYPE(m);
    m1.push({ Material: m.id, Type: type, SymType: 'Isotropic', TempDepend: 'No' });
    m2.push({ Material: m.id, UnitWeight: fmt(m.rho), UnitMass: fmt(m.rho / 9.80665), E1: fmt(m.e * 1000), G12: fmt((m.e * 1000) / (2 * (1 + m.nu))), U12: fmt(m.nu), A1: fmt(m.alpha ?? 0) });
    if (type === 'Steel' || type === 'Aluminum') {
      if (!m.fy) f.on('approximated', 'csiOut.strength', 'row', m.id, { name: m.name });
      const fy = (m.fy ?? 250) * 1000, fu = (m.fu ?? Math.max(400, (m.fy ?? 250) * 1.25)) * 1000;
      m3a.push({ Material: m.id, Fy: fmt(fy), Fu: fmt(fu), EffFy: fmt(fy * 1.1), EffFu: fmt(fu * 1.1), SSCurveOpt: 'Simple', SSHysType: 'Kinematic', SHard: '0.02', SMax: '0.14', SRup: '0.2', FinalSlope: '-0.1' });
    }
    if (type === 'Concrete') {
      if (!m.fc) f.on('approximated', 'csiOut.strength', 'row', m.id, { name: m.name });
      const fc = (m.fc ?? (m.e / 4700) ** 2) * 1000;
      m3b.push({ Material: m.id, Fc: fmt(fc), LtWtConc: 'No', SSCurveOpt: 'Mander', SSHysType: 'Takeda', SFc: '0.00221914', SCap: '0.005', FinalSlope: '-0.1', FAngle: '0', DAngle: '0' });
    }
  }

  const secMat = sectionMaterials(x);
  const secName = sectionNames(x);
  const shapes = new Map<string, string>();
  const fs = table('FRAME SECTION PROPERTIES 01 - GENERAL');
  let byDims = 0;
  for (const s of x.sections) {
    const { shape, row } = frameShape(s);
    shapes.set(s.id, shape);
    if (dimensionsDiffer(s, shape)) byDims++;
    fs.push({ SectionName: secName.get(s.id)!, Material: secMat.get(s.id) ?? x.materials[0]?.id ?? '', Shape: shape, ...row, FromFile: 'No', AMod: '1', A2Mod: s.asy ? '1' : '0', A3Mod: s.asz ? '1' : '0', JMod: '1', I2Mod: '1', I3Mod: '1', MMod: '1', WMod: '1' });
  }
  if (byDims) f.approximated('csiOut.byDimensions', { count: byDims });

  const jc = table('JOINT COORDINATES');
  const extra: Array<{ id: string; at: Vec3 }> = [];
  for (const n of x.nodes) jc.push({ Joint: n.id, CoordSys: 'GLOBAL', CoordType: 'Cartesian', XorR: fmt(n.x), Y: fmt(n.y), Z: fmt(n.z), SpecialJt: 'No', GlobalX: fmt(n.x), GlobalY: fmt(n.y), GlobalZ: fmt(n.z) });

  const cf = table('CONNECTIVITY - FRAME'), fa = table('FRAME SECTION ASSIGNMENTS'), la = table('FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL');
  const fr = table('FRAME RELEASE ASSIGNMENTS 1 - GENERAL'), fo = table('FRAME OFFSET ALONG LENGTH ASSIGNMENTS');
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const lengths = new Map<string, number>(), rigid = new Map<string, RigidSpan | null>();
  for (const m of x.members) {
    lengths.set(m.id, norm(sub(at.get(m.j)!, at.get(m.i)!)));
    if (m.offset) rigid.set(m.id, rigidSpan(m, at.get(m.i)!, at.get(m.j)!));
    cf.push({ Frame: m.id, JointI: m.i, JointJ: m.j, IsCurved: 'No' });
    fa.push({ Frame: m.id, SectionType: shapes.get(m.section) ?? 'General', AutoSelect: 'N.A.', AnalSect: secName.get(m.section)!, DesignSect: secName.get(m.section)!, MatProp: m.material === secMat.get(m.section) ? 'Default' : m.material });
    const angle = memberAngle(x, m);
    if (angle) la.push({ Frame: m.id, Angle: fmt(angle), AdvanceAxes: 'No' });
    const truss = m.kind === 'truss';
    const ri = { ...m.releaseI, ...(truss ? { t: true, my: true, mz: true } : {}) }, rj = { ...m.releaseJ, ...(truss ? { my: true, mz: true } : {}) };
    if (ri.t || ri.my || ri.mz || rj.t || rj.my || rj.mz) {
      const y = (v?: boolean) => (v ? 'Yes' : 'No');
      fr.push({ Frame: m.id, PI: 'No', V2I: 'No', V3I: 'No', TI: y(ri.t), M2I: y(ri.mz), M3I: y(ri.my), PJ: 'No', V2J: 'No', V3J: 'No', TJ: y(rj.t), M2J: y(rj.mz), M3J: y(rj.my), PartialFix: 'No' });
    }
    if (m.offset) {
      const along = (v: Vec3 | undefined, sign: number) => (!v ? 0 : m.offset!.frame === 'local' && Math.abs(v[1]) < 1e-12 && Math.abs(v[2]) < 1e-12 && v[0] * sign >= 0 ? Math.abs(v[0]) : NaN);
      const li = along(m.offset.i, 1), lj = along(m.offset.j, -1);
      if (Number.isNaN(li) || Number.isNaN(lj)) f.on('skipped', 'csiOut.offset', 'member', m.id);
      else fo.push({ Frame: m.id, Type: 'User', LengthI: fmt(li), LengthJ: fmt(lj), RigidFactor: '1' });
    }
    if (m.behaviour) f.on('skipped', 'csiOut.behaviour', 'member', m.id);
  }

  const ca = table('CONNECTIVITY - AREA'), asp = table('AREA SECTION PROPERTIES'), aa = table('AREA SECTION ASSIGNMENTS');
  const shellSec = new Map<string, string>();
  for (const s of x.shells) {
    const key = `${s.material}|${fmt(s.thickness)}`;
    let name = shellSec.get(key);
    if (!name) {
      name = `SH${shellSec.size + 1}`;
      shellSec.set(key, name);
      asp.push({ Section: name, Material: s.material, MatAngle: '0', AreaType: 'Shell', Type: 'Shell-Thin', DrillDOF: 'Yes', Thickness: fmt(s.thickness), BendThick: fmt(s.thickness) });
    }
    ca.push({ Area: s.id, NumJoints: String(s.nodes.length), ...Object.fromEntries(s.nodes.map((n, k) => [`Joint${k + 1}`, n])) });
    aa.push({ Area: s.id, Section: name, MatProp: 'Default' });
  }

  const jr = table('JOINT RESTRAINT ASSIGNMENTS'), js = table('JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED');
  const KEY = { tx: 'U1', ty: 'U2', tz: 'U3', rx: 'R1', ry: 'R2', rz: 'R3' } as const;
  for (const s of x.supports) {
    if (Object.values(s.fixed).some(Boolean)) jr.push({ Joint: s.node, ...Object.fromEntries(Object.entries(KEY).map(([d, k]) => [k, s.fixed[d as keyof typeof KEY] ? 'Yes' : 'No'])) });
    if (s.springs && Object.keys(s.springs).length) js.push({ Joint: s.node, CoordSys: 'GLOBAL', ...Object.fromEntries(Object.entries(KEY).map(([d, k]) => [k, fmt(s.springs![d as keyof typeof KEY] ?? 0)])) });
  }

  const pat = patternNames(x);
  const P = (id: string) => pat.get(id) ?? id;
  const lp = table('LOAD PATTERN DEFINITIONS'), lc = table('LOAD CASE DEFINITIONS'), cs = table('CASE - STATIC 1 - LOAD ASSIGNMENTS');
  for (const c of x.loadCases) {
    const sw = c.selfWeight;
    let mult = 0;
    if (sw) {
      if (sw.axis === 'Z' && sw.factor < 0 && !sw.members) mult = -sw.factor;
      else f.on('skipped', 'csiOut.selfWeight', 'load', c.name);
    }
    lp.push({ LoadPat: P(c.id), DesignType: DESIGN_TYPE[c.type], SelfWtMult: fmt(mult) });
    lc.push({ Case: P(c.id), Type: 'LinStatic', InitialCond: 'Zero', DesTypeOpt: 'Prog Det', DesignType: DESIGN_TYPE[c.type], RunCase: 'Yes' });
    cs.push({ Case: P(c.id), LoadType: 'Load pattern', LoadName: P(c.id), LoadSF: '1' });
  }
  if (x.analysis?.pdelta) f.approximated('csiOut.pdelta');

  const cd = table('COMBINATION DEFINITIONS');
  for (const c of x.combinations) {
    c.factors.forEach((k, i) => cd.push({
      ComboName: c.name, ...(i === 0 ? { ComboType: 'Linear Add', AutoDesign: 'No' } : {}),
      CaseType: 'Linear Static', CaseName: P(k.case), ScaleFactor: fmt(k.factor),
      ...(i === 0 ? { SteelDesign: 'None', ConcDesign: 'None', AlumDesign: 'None', ColdDesign: 'None' } : {}),
    }));
  }

  const jl = table('JOINT LOADS - FORCE'), fd = table('FRAME LOADS - DISTRIBUTED'), fp = table('FRAME LOADS - POINT'), ft = table('FRAME LOADS - TEMPERATURE');
  const au = table('AREA LOADS - UNIFORM'), atf = table('AREA LOADS - UNIFORM TO FRAME');
  const shellNormal = new Map(x.shells.map((s) => [s.id, normalOf(s.nodes.map((n) => at.get(n)!))]));
  let areaCount = 0;
  for (const load of x.loads) {
    const l = 'member' in load ? toJoint(load, rigid.get(load.member)) : load;
    switch (l.kind) {
      case 'nodal':
        jl.push({ Joint: l.node, LoadPat: P(l.case), CoordSys: 'GLOBAL', F1: fmt(l.f[0]), F2: fmt(l.f[1]), F3: fmt(l.f[2]), M1: fmt(l.m[0]), M2: fmt(l.m[1]), M3: fmt(l.m[2]) });
        break;
      case 'memberLine': {
        const len = lengths.get(l.member)!;
        const a = l.a ?? 0, b = l.b ?? len;
        const dirs = new Set([...csiComponents(l.frame, l.q1), ...csiComponents(l.frame, l.q2)].map((c) => c.dir));
        for (const dir of dirs) {
          const qa = csiComponents(l.frame, l.q1).find((c) => c.dir === dir)?.k ?? 0, qb = csiComponents(l.frame, l.q2).find((c) => c.dir === dir)?.k ?? 0;
          fd.push({ Frame: l.member, LoadPat: P(l.case), CoordSys: l.frame === 'local' ? 'Local' : 'GLOBAL', Type: 'Force', Dir: dir, DistType: 'AbsDist', RelDistA: fmt(a / len), RelDistB: fmt(b / len), AbsDistA: fmt(a), AbsDistB: fmt(b), FOverLA: fmt(qa), FOverLB: fmt(qb) });
        }
        break;
      }
      case 'memberPoint': {
        const len = lengths.get(l.member)!;
        const base = { Frame: l.member, LoadPat: P(l.case), CoordSys: l.frame === 'local' ? 'Local' : 'GLOBAL' };
        for (const c of csiComponents(l.frame, l.p)) fp.push({ ...base, Type: 'Force', Dir: c.dir, DistType: 'AbsDist', RelDist: fmt(l.a / len), AbsDist: fmt(l.a), Force: fmt(c.k) });
        if (l.m) for (const c of csiComponents(l.frame, l.m)) fp.push({ ...base, Type: 'Moment', Dir: c.dir, DistType: 'AbsDist', RelDist: fmt(l.a / len), AbsDist: fmt(l.a), Moment: fmt(c.k) });
        break;
      }
      case 'memberTemperature':
        if (l.dt) ft.push({ Frame: l.member, LoadPat: P(l.case), Type: 'Temperature', Temp: fmt(l.dt), JtPattern: 'None' });
        if (l.dtz || l.dty) f.on('skipped', 'csiOut.gradient', 'load', l.member);
        break;
      case 'shellPressure': {
        if (l.frame === 'local') { au.push({ Area: l.shell, LoadPat: P(l.case), CoordSys: 'Local', Dir: '3', UnifLoad: fmt(l.q) }); break; }
        const d = l.dir ?? [0, 0, -1];
        const k = l.frame === 'projected' ? Math.abs(d[0] * shellNormal.get(l.shell)![0] + d[1] * shellNormal.get(l.shell)![1] + d[2] * shellNormal.get(l.shell)![2]) : 1;
        for (const c of csiComponents('global', [d[0] * l.q * k, d[1] * l.q * k, d[2] * l.q * k])) au.push({ Area: l.shell, LoadPat: P(l.case), CoordSys: 'GLOBAL', Dir: c.dir, UnifLoad: fmt(c.k) });
        break;
      }
      case 'area': {
        const id = `AL${++areaCount}`;
        const joints = l.outline.map((p, k) => {
          const hit = x.nodes.find((n) => Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) < 1e-6);
          if (hit) return hit.id;
          const jid = `${id}-${k + 1}`;
          extra.push({ id: jid, at: p });
          return jid;
        });
        ca.push({ Area: id, NumJoints: String(joints.length), ...Object.fromEntries(joints.map((j, k) => [`Joint${k + 1}`, j])) });
        aa.push({ Area: id, Section: 'None', MatProp: 'Default' });
        for (const c of csiComponents('global', l.f)) atf.push({ Area: id, LoadPat: P(l.case), CoordSys: 'GLOBAL', Dir: c.dir, UnifLoad: fmt(c.k), DistType: l.distribution === 'oneWay' ? 'One way' : 'Two way' });
        break;
      }
    }
  }
  for (const e of extra) jc.push({ Joint: e.id, CoordSys: 'GLOBAL', CoordType: 'Cartesian', XorR: fmt(e.at[0]), Y: fmt(e.at[1]), Z: fmt(e.at[2]), SpecialJt: 'Yes', GlobalX: fmt(e.at[0]), GlobalY: fmt(e.at[1]), GlobalZ: fmt(e.at[2]) });

  const name = x.name.replace(/[\r\n]/g, ' ');
  return { text: formatS2k(T, `File ${name}.s2k was saved by Stabileo`), report: { format: 'sap2000', findings: f.list, counts: countsOf(x) } };
}

export function normalOf(pts: Vec3[]): Vec3 {
  let nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]!, b = pts[(k + 1) % pts.length]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const n = Math.hypot(nx, ny, nz) || 1;
  return [nx / n, ny / n, nz / n];
}

