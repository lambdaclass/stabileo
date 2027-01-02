import { norm, sub, unit } from '../axes';
import type { ExchangeModel, XMember, XRelease, Vec3 } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { rigidSpan, toJoint } from '../rigid-ends';
import { DESIGN_TYPE, MATERIAL_TYPE, csiComponents, dimensionsHold, fmt, generalProps, memberAngle, normalOf, patternNames, sectionMaterials, sectionNames } from '../csi/write';

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
const LEVEL = 1e-6;

/** ETABS's shape keywords for a section, or the General shape by its properties. */
function etabsShape(s: ExchangeModel['sections'][number], concrete: boolean): string {
  const shaped = shapeOf(s, concrete);
  return shaped === null ? general(s) : s.asy ? shaped : `${shaped}  A2MOD 0  A3MOD 0`;
}

function shapeOf(s: ExchangeModel['sections'][number], concrete: boolean): string | null {
  if (!s.catalogue && !dimensionsHold(s)) return null;
  if (!concrete && (s.shape === 'I' || s.shape === 'H') && s.h && s.b && s.tf && s.tw) return `SHAPE "Steel I/Wide Flange"  D ${fmt(s.h)} B ${fmt(s.b)} TF ${fmt(s.tf)} TW ${fmt(s.tw)}`;
  if (!concrete && s.shape === 'CHS' && s.h && s.t) return `SHAPE "Steel Pipe"  D ${fmt(s.h)} T ${fmt(s.t)}`;
  if (!concrete && s.shape === 'T' && s.h && s.b && s.tf && s.tw) return `SHAPE "Steel Tee"  D ${fmt(s.h)} B ${fmt(s.b)} TF ${fmt(s.tf)} TW ${fmt(s.tw)}`;
  if (concrete && s.shape === 'rect' && s.h && s.b) return `SHAPE "Concrete Rectangular"  D ${fmt(s.h)} B ${fmt(s.b)}`;
  if (concrete && s.shape === 'circle' && s.h) return `SHAPE "Concrete Circle"  D ${fmt(s.h)}`;
  return null;
}

function general(s: ExchangeModel['sections'][number]): string {
  const p = generalProps(s);
  return `SHAPE "General"  D ${p.t3} B ${p.t2} AREA ${p.Area} AS2 ${p.AS2} AS3 ${p.AS3} I33 ${p.I33} I22 ${p.I22} TORSION ${p.TorsConst} S33POS ${p.S33Top} S33NEG ${p.S33Bot} S22POS ${p.S22Left} S22NEG ${p.S22Right} Z33 ${p.Z33} Z22 ${p.Z22} R33 ${p.R33} R22 ${p.R22}`;
}

function releaseWords(ri: XRelease | undefined, rj: XRelease | undefined): string {
  const w: string[] = [];
  if (ri?.t) w.push('TI');
  if (ri?.mz) w.push('M2I');
  if (ri?.my) w.push('M3I');
  if (rj?.t) w.push('TJ');
  if (rj?.mz) w.push('M2J');
  if (rj?.my) w.push('M3J');
  return w.join(' ');
}

/**
 * The model as an ETABS `.e2k`: every level a node or an area load sits at is a story, every
 * plan position a point; a member with both ends on one story is a beam, else a column (one plan
 * point) or a brace, written from its lower end, its loads and releases turned to match.
 */
export function writeE2k(x: ExchangeModel): { text: string; report: ExchangeReport } {
  const f = new Findings();
  const out: string[] = [];
  const L = (s = '') => out.push(s);
  const pat = patternNames(x);
  const P = (id: string) => q(pat.get(id) ?? id);
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const zs: number[] = [];
  const level = (z: number) => {
    let k = zs.findIndex((v) => Math.abs(v - z) <= LEVEL * Math.max(1, Math.abs(z)));
    if (k < 0) { zs.push(z); k = zs.length - 1; }
    return k;
  };
  for (const n of x.nodes) level(n.z);
  for (const l of x.loads) if (l.kind === 'area') for (const p of l.outline) level(p[2]);
  const sorted = [...zs].sort((a, b) => a - b);
  const storyOf = (z: number) => {
    const k = sorted.findIndex((v) => Math.abs(v - z) <= LEVEL * Math.max(1, Math.abs(z)));
    return k === 0 ? 'Base' : `Story${k}`;
  };
  const storyIndex = (z: number) => sorted.findIndex((v) => Math.abs(v - z) <= LEVEL * Math.max(1, Math.abs(z)));
  const plan = new Map<string, string>();
  const pointOf = (p: Vec3) => {
    const key = `${Math.round(p[0] / LEVEL)}|${Math.round(p[1] / LEVEL)}`;
    let name = plan.get(key);
    if (!name) { name = String(plan.size + 1); plan.set(key, name); planXY.set(name, [p[0], p[1]]); }
    return name;
  };
  const planXY = new Map<string, [number, number]>();
  for (const n of x.nodes) pointOf([n.x, n.y, n.z]);

  L(`$ File ${x.name.replace(/[\r\n]/g, ' ')}.e2k saved by Stabileo`);
  L('');
  L('$ PROGRAM INFORMATION');
  L('  PROGRAM  "ETABS"  VERSION "21.0.0"');
  L('');
  L('$ CONTROLS');
  L('  UNITS  "KN"  "M"  "C"');
  L(`  TITLE1  ${q(x.name.replace(/[\r\n]/g, ' '))}`);
  L('');
  L('$ STORIES - IN SEQUENCE FROM TOP');
  for (let k = sorted.length - 1; k >= 1; k--) L(`  STORY "Story${k}"  HEIGHT ${fmt(sorted[k]! - sorted[k - 1]!)} MASTERSTORY "Yes"`);
  L(`  STORY "Base"  ELEV ${fmt(sorted[0] ?? 0)}`);
  L('');

  L('$ MATERIAL PROPERTIES');
  const matKind = new Map(x.materials.map((m) => [m.id, m.kind]));
  for (const m of x.materials) {
    L(`  MATERIAL  ${q(m.id)}  TYPE ${q(MATERIAL_TYPE(m))}  WEIGHTPERVOLUME ${fmt(m.rho)}`);
    L(`  MATERIAL  ${q(m.id)}  SYMTYPE "Isotropic"  E ${fmt(m.e * 1000)}  U ${fmt(m.nu)}  A ${fmt(m.alpha ?? 0)}`);
    if (m.fy || m.fu) L(`  MATERIAL  ${q(m.id)}  ${m.fy ? `FY ${fmt(m.fy * 1000)}` : ''}  ${m.fu ? `FU ${fmt(m.fu * 1000)}` : ''}`.replace(/\s+$/, ''));
    if (m.fc) L(`  MATERIAL  ${q(m.id)}  FC ${fmt(m.fc * 1000)}`);
  }
  const loadMat = x.loads.some((l) => l.kind === 'area') ? 'STB_WEIGHTLESS' : null;
  if (loadMat) {
    L(`  MATERIAL  ${q(loadMat)}  TYPE "Other"  WEIGHTPERVOLUME 0`);
    L(`  MATERIAL  ${q(loadMat)}  SYMTYPE "Isotropic"  E 1  U 0  A 0`);
  }
  L('');

  L('$ FRAME SECTIONS');
  const secMat = sectionMaterials(x);
  const secName = sectionNames(x);
  const sections = new Map(x.sections.map((s) => [s.id, s]));
  const sectionName = new Map<string, string>();
  const nameFor = (m: XMember) => {
    const key = `${m.section}|${m.material}`;
    let name = sectionName.get(key);
    if (!name) {
      name = m.material === secMat.get(m.section) ? secName.get(m.section)! : `${secName.get(m.section)!} ${m.material}`;
      sectionName.set(key, name);
      L(`  FRAMESECTION  ${q(name)}  MATERIAL ${q(m.material)}  ${etabsShape(sections.get(m.section)!, matKind.get(m.material) === 'concrete')}`);
    }
    return name;
  };
  const memberSection = new Map(x.members.map((m) => [m.id, nameFor(m)]));
  L('');

  L('$ SHELL PROPERTIES');
  const shellProp = new Map<string, string>();
  const shellPropFor = (material: string, t: number, horizontal: boolean) => {
    const key = `${material}|${fmt(t)}|${horizontal}`;
    let name = shellProp.get(key);
    if (!name) {
      name = `${horizontal ? 'SLAB' : 'WALL'}${shellProp.size + 1}`;
      shellProp.set(key, name);
      L(horizontal
        ? `  SHELLPROP  ${q(name)}  PROPTYPE  "Slab"  MATERIAL ${q(material)}  MODELINGTYPE "ShellThin"  SLABTYPE "Slab"  SLABTHICKNESS ${fmt(t)}`
        : `  SHELLPROP  ${q(name)}  PROPTYPE  "Wall"  MATERIAL ${q(material)}  MODELINGTYPE "ShellThin"  WALLTHICKNESS ${fmt(t)}`);
    }
    return name;
  };
  const shellInfo = x.shells.map((s) => {
    const pts = s.nodes.map((n) => at.get(n)!);
    const horizontal = new Set(pts.map((p) => storyIndex(p[2]))).size === 1;
    return { s, pts, horizontal, prop: shellPropFor(s.material, s.thickness, horizontal) };
  });
  if (loadMat) {
    L(`  SHELLPROP  "STB_LOAD_2WAY"  PROPTYPE  "Slab"  MATERIAL ${q(loadMat)}  MODELINGTYPE "Membrane"  SLABTYPE "Slab"  SLABTHICKNESS 0.001`);
    L(`  SHELLPROP  "STB_LOAD_1WAY"  PROPTYPE  "Slab"  MATERIAL ${q(loadMat)}  MODELINGTYPE "Membrane"  ONEWAYLOADDIST "Yes"  SLABTYPE "Slab"  SLABTHICKNESS 0.001`);
  }
  L('');

  const areaLoads = x.loads.filter((l) => l.kind === 'area');
  for (const l of areaLoads) for (const p of l.outline) pointOf(p);
  L('$ POINT COORDINATES');
  for (const [name, [px, py]] of planXY) L(`  POINT ${q(name)}  ${fmt(px)} ${fmt(py)}`);
  L('');

  L('$ LINE CONNECTIVITIES');
  const placed = new Map<string, { story: string; reversed: boolean; len: number }>();
  for (const m of x.members) {
    const a = at.get(m.i)!, b = at.get(m.j)!;
    const ia = storyIndex(a[2]), ib = storyIndex(b[2]);
    const len = norm(sub(b, a));
    if (ia === ib) {
      L(`  LINE  ${q(m.id)}  BEAM  ${q(pointOf(a))}  ${q(pointOf(b))}  0`);
      placed.set(m.id, { story: storyOf(a[2]), reversed: false, len });
      continue;
    }
    const reversed = ia > ib;
    const [lo, hi] = reversed ? [b, a] : [a, b];
    const column = pointOf(lo) === pointOf(hi);
    L(`  LINE  ${q(m.id)}  ${column ? 'COLUMN' : 'BRACE'}  ${q(pointOf(lo))}  ${q(pointOf(hi))}  ${Math.abs(ib - ia)}`);
    placed.set(m.id, { story: storyOf(hi[2]), reversed, len });
  }
  L('');

  L('$ AREA CONNECTIVITIES');
  const areaStory = new Map<string, string>();
  const areaLine = (name: string, pts: Vec3[], horizontal: boolean) => {
    const top = Math.max(...pts.map((p) => storyIndex(p[2])));
    const spans = pts.map((p) => top - storyIndex(p[2]));
    L(`  AREA ${q(name)}  ${horizontal ? 'FLOOR' : 'PANEL'}  ${pts.length}  ${pts.map((p) => q(pointOf(p))).join('  ')}  ${spans.join('  ')}`);
    areaStory.set(name, top === 0 ? 'Base' : `Story${top}`);
  };
  for (const { s, pts, horizontal } of shellInfo) areaLine(s.id, pts, horizontal);
  areaLoads.forEach((l, k) => areaLine(`STB_AL${k + 1}`, l.outline, true));
  L('');

  L('$ POINT ASSIGNS');
  for (const s of x.supports) {
    const p = at.get(s.node)!;
    const dofs = (['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const).filter((d) => s.fixed[d]).map((d) => ({ tx: 'UX', ty: 'UY', tz: 'UZ', rx: 'RX', ry: 'RY', rz: 'RZ' })[d]);
    if (dofs.length) L(`  POINTASSIGN  ${q(pointOf(p))}  ${q(storyOf(p[2]))}  RESTRAINT ${q(dofs.join(' '))}`);
    if (s.springs && Object.keys(s.springs).length) f.on('skipped', 'etabsOut.springs', 'node', s.node);
  }
  L('');

  L('$ LINE ASSIGNS');
  for (const m of x.members) {
    const p = placed.get(m.id)!;
    const truss = m.kind === 'truss';
    const ri = { ...m.releaseI, ...(truss ? { t: true, my: true, mz: true } : {}) }, rj = { ...m.releaseJ, ...(truss ? { my: true, mz: true } : {}) };
    const words = p.reversed ? releaseWords(rj, ri) : releaseWords(ri, rj);
    const angle = memberAngle(x, m, p.reversed);
    let offsets = '';
    if (m.offset) {
      const along = (v: Vec3 | undefined, sign: number) => (!v ? 0 : m.offset!.frame === 'local' && Math.abs(v[1]) < 1e-12 && Math.abs(v[2]) < 1e-12 && v[0] * sign >= 0 ? Math.abs(v[0]) : NaN);
      const li = along(m.offset.i, 1), lj = along(m.offset.j, -1);
      if (Number.isNaN(li) || Number.isNaN(lj)) f.on('skipped', 'csiOut.offset', 'member', m.id);
      else { const [a, b] = p.reversed ? [lj, li] : [li, lj]; offsets = `  LENGTHOFFI ${fmt(a)} LENGTHOFFJ ${fmt(b)} RIGIDZONE 1`; }
    }
    if (m.behaviour) f.on('skipped', 'csiOut.behaviour', 'member', m.id);
    L(`  LINEASSIGN  ${q(m.id)}  ${q(p.story)}  SECTION ${q(memberSection.get(m.id)!)}${angle ? `  ANG ${fmt(angle)}` : ''}${words ? `  RELEASE ${q(words)}` : ''}${offsets}`);
  }
  L('');

  L('$ AREA ASSIGNS');
  for (const { s, prop } of shellInfo) L(`  AREAASSIGN  ${q(s.id)}  ${q(areaStory.get(s.id)!)}  SECTION ${q(prop)}`);
  areaLoads.forEach((l, k) => L(`  AREAASSIGN  ${q(`STB_AL${k + 1}`)}  ${q(areaStory.get(`STB_AL${k + 1}`)!)}  SECTION ${q(l.distribution === 'oneWay' ? 'STB_LOAD_1WAY' : 'STB_LOAD_2WAY')}`));
  if (areaLoads.length) f.approximated('etabsOut.areaLoad', { count: areaLoads.length });
  L('');

  L('$ LOAD PATTERNS');
  for (const c of x.loadCases) {
    const sw = c.selfWeight;
    let mult = 0;
    if (sw) {
      if (sw.axis === 'Z' && sw.factor < 0 && !sw.members) mult = -sw.factor;
      else f.on('skipped', 'csiOut.selfWeight', 'load', c.name);
    }
    L(`  LOADPATTERN ${P(c.id)}  TYPE  ${q(DESIGN_TYPE[c.type] === 'Quake' ? 'Seismic' : DESIGN_TYPE[c.type])}  SELFWEIGHT  ${fmt(mult)}`);
  }
  L('');

  const dirWord = (dir: string, k: number): [string, number] => (dir === 'Z' && k < 0 ? ['GRAV', -k] : [dir, k]);
  L('$ POINT OBJECT LOADS');
  for (const l of x.loads) {
    if (l.kind !== 'nodal') continue;
    const p = at.get(l.node)!;
    L(`  POINTLOAD  ${q(pointOf(p))}  ${q(storyOf(p[2]))}  TYPE "FORCE"  LC ${P(l.case)}  FX ${fmt(l.f[0])}  FY ${fmt(l.f[1])}  FZ ${fmt(l.f[2])}  MX ${fmt(l.m[0])}  MY ${fmt(l.m[1])}  MZ ${fmt(l.m[2])}`);
  }
  L('');

  L('$ FRAME OBJECT LOADS');
  for (const load of x.loads) {
    if (load.kind !== 'memberLine' && load.kind !== 'memberPoint' && load.kind !== 'memberTemperature') continue;
    const p = placed.get(load.member)!;
    const m = x.members.find((mm) => mm.id === load.member)!, l = toJoint(load, m.offset ? rigidSpan(m, at.get(m.i)!, at.get(m.j)!) : null);
    const head = `  LINELOAD  ${q(l.member)}  ${q(p.story)}`;
    if (l.kind === 'memberTemperature') {
      if (l.dt) L(`${head}  TYPE "TEMP"  LC ${P(l.case)}  T ${fmt(l.dt)}`);
      if (l.dtz || l.dty) f.on('skipped', 'csiOut.gradient', 'load', l.member);
      continue;
    }
    const flip = (v: Vec3, frame: string): Vec3 => (p.reversed && frame === 'local' ? [-v[0], -v[1], v[2]] : v);
    if (l.kind === 'memberLine') {
      let q1 = l.q1, q2 = l.q2, frame = l.frame;
      if (frame === 'projected') {
        const ex = unit(sub(at.get(m.j)!, at.get(m.i)!));
        const k = [0, 1, 2].map((c) => Math.sqrt(Math.max(0, 1 - ex[c]! ** 2)));
        q1 = [q1[0] * k[0]!, q1[1] * k[1]!, q1[2] * k[2]!];
        q2 = [q2[0] * k[0]!, q2[1] * k[1]!, q2[2] * k[2]!];
        frame = 'global';
      }
      let a = l.a ?? 0, b = l.b ?? p.len;
      q1 = flip(q1, frame); q2 = flip(q2, frame);
      if (p.reversed) { [a, b] = [p.len - b, p.len - a]; [q1, q2] = [q2, q1]; }
      const c1 = csiComponents(frame as 'local' | 'global', q1), c2 = csiComponents(frame as 'local' | 'global', q2);
      for (const dir of new Set([...c1, ...c2].map((c) => c.dir))) {
        const va = c1.find((c) => c.dir === dir)?.k ?? 0, vb = c2.find((c) => c.dir === dir)?.k ?? 0;
        const whole = a < 1e-9 && Math.abs(b - p.len) < 1e-9;
        if (whole && va === vb) { const [d, v] = dirWord(dir, va); L(`${head}  TYPE "UNIFF"  DIR ${q(d)}  LC ${P(l.case)}  FVAL ${fmt(v)}`); continue; }
        const neg = dir === 'Z' && va <= 0 && vb <= 0;
        L(`${head}  TYPE "TRAPF"  DIR ${q(neg ? 'GRAV' : dir)}  LC ${P(l.case)}  FSTART ${fmt(neg ? -va : va)}  FEND ${fmt(neg ? -vb : vb)}  RDSTART ${fmt(a / p.len)}  RDEND ${fmt(b / p.len)}`);
      }
      continue;
    }
    const a = p.reversed ? p.len - l.a : l.a;
    for (const c of csiComponents(l.frame, flip(l.p, l.frame))) { const [d, v] = dirWord(c.dir, c.k); L(`${head}  TYPE "POINTF"  DIR ${q(d)}  LC ${P(l.case)}  FVAL ${fmt(v)}  RDIST ${fmt(a / p.len)}`); }
    if (l.m && l.m.some((v) => v !== 0)) f.on('skipped', 'etabsOut.pointMoment', 'load', l.member);
  }
  L('');

  L('$ SHELL OBJECT LOADS');
  for (const l of x.loads) {
    if (l.kind === 'shellPressure') {
      const story = areaStory.get(l.shell)!;
      if (l.frame === 'local') { L(`  AREALOAD  ${q(l.shell)}  ${q(story)}  TYPE "UNIFF"  DIR "3"  LC ${P(l.case)}  FVAL ${fmt(l.q)}`); continue; }
      const d = l.dir ?? [0, 0, -1];
      const info = shellInfo.find((s) => s.s.id === l.shell)!;
      const n = normalOf(info.pts);
      const k = l.frame === 'projected' ? Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) : 1;
      for (const c of csiComponents('global', [d[0] * l.q * k, d[1] * l.q * k, d[2] * l.q * k])) { const [dd, v] = dirWord(c.dir, c.k); L(`  AREALOAD  ${q(l.shell)}  ${q(story)}  TYPE "UNIFF"  DIR ${q(dd)}  LC ${P(l.case)}  FVAL ${fmt(v)}`); }
    }
  }
  areaLoads.forEach((l, k) => {
    const name = `STB_AL${k + 1}`;
    for (const c of csiComponents('global', l.f)) { const [d, v] = dirWord(c.dir, c.k); L(`  AREALOAD  ${q(name)}  ${q(areaStory.get(name)!)}  TYPE "UNIFF"  DIR ${q(d)}  LC ${P(l.case)}  FVAL ${fmt(v)}`); }
  });
  L('');

  L('$ ANALYSIS OPTIONS');
  L('  ACTIVEDOF "UX UY UZ RX RY RZ"');
  if (x.analysis?.pdelta) f.approximated('csiOut.pdelta');
  else L('  PDELTA  METHOD "NONE"');
  L('');

  L('$ LOAD CASES');
  for (const c of x.loadCases) {
    L(`  LOADCASE ${P(c.id)}  TYPE  "Linear Static"  INITCOND  "PRESET"`);
    L(`  LOADCASE ${P(c.id)}  LOADPAT  ${P(c.id)}  SF 1`);
  }
  L('');

  L('$ LOAD COMBINATIONS');
  for (const c of x.combinations) {
    L(`  COMBO ${q(c.name)}  TYPE "Linear Add"`);
    for (const k of c.factors) L(`  COMBO ${q(c.name)}  LOADCASE  ${P(k.case)}  SF ${fmt(k.factor)}`);
  }
  L('');
  L('  END');
  L('$ END OF MODEL FILE');
  return { text: out.join('\r\n'), report: { format: 'etabs', findings: f.list, counts: countsOf(x) } };
}
