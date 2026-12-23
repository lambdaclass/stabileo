import { Findings, countsOf, type ExchangeReport } from '../report';
import { DOFS, type ExchangeModel, type XCaseType, type XSection, type Vec3 } from '../exchange';
import { dot, norm, stabileoAxes, sub, unit } from '../axes';
import type { Sheets } from './read';

const G = 9.80665;
const r6 = (v: number) => Number(v.toPrecision(10)) + 0;

const KIND: Record<string, string> = { steel: 'Steel', concrete: 'Concrete', timber: 'Timber', aluminium: 'Aluminium', masonry: 'Masonry', other: 'Other' };
const FORM: Record<string, number> = { I: 1, H: 1, RHS: 2, CHS: 3, L: 4, U: 5, T: 6, rect: 7, circle: 8 };

/** A catalogue profile as the programs that read SAF name it: no spaces, no `AISC` prefix (IPE300, HEB300, W14x90). */
export function safProfileName(catalogue: string): string {
  return catalogue.replace(/^AISC /, '').replace(/^UK([BC]) /, 'U$1').replace(/^HF |^CF /, '').replace(/\s+/g, '');
}

function description(catalogue: string): number {
  if (/^IPE/.test(catalogue)) return 1;
  if (/^HE[ABM]/.test(catalogue)) return 3;
  if (/^AISC W/.test(catalogue)) return 34;
  if (/^UKB/.test(catalogue)) return 11;
  if (/^UKC/.test(catalogue)) return 12;
  if (/^UPN/.test(catalogue)) return 7;
  return 0;
}

const SAF_CASE: Record<XCaseType, { action: string; group: string; loadType: string }> = {
  D: { action: 'Permanent', group: 'Permanent', loadType: '' },
  L: { action: 'Variable', group: 'Variable', loadType: 'Domestic' },
  Lr: { action: 'Variable', group: 'Variable', loadType: 'Roofs' },
  S: { action: 'Variable', group: 'Variable', loadType: 'Snow' },
  W: { action: 'Variable', group: 'Variable', loadType: 'Wind' },
  T: { action: 'Variable', group: 'Variable', loadType: 'Temperature' },
  E: { action: 'Accidental', group: 'Seismic', loadType: '' },
  R: { action: 'Variable', group: 'Variable', loadType: 'Domestic' },
  other: { action: 'Variable', group: 'Variable', loadType: 'Domestic' },
};

export function writeSaf(x: ExchangeModel): { sheets: Sheets; report: ExchangeReport } {
  const f = new Findings();
  const sheets: Sheets = {};
  const put = (name: string, head: string[], rows: unknown[][]) => { if (rows.length || name === 'StructuralPointConnection') sheets[name] = [head, ...rows]; };
  const coords = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const node = (id: string) => `N${id}`;
  const member = (id: string) => `B${id}`;
  const shell = (id: string) => `S${id}`;
  const mat = new Map(x.materials.map((m, k) => [m.id, `${m.name || 'M'}${x.materials.filter((q) => q.name === m.name).length > 1 ? `-${k + 1}` : ''}`]));

  sheets.Model = [
    ['Name', x.name], ['Source application', 'Stabileo'], ['SAF Version', '2.1.0'],
    ['Global coordinate system', 'Z vertical'], ['LCS of cross-section', 'ZYX'], ['System of units', 'Metric'], ['National code', 'EC-Standard-EN'],
  ];

  put('StructuralMaterial', ['Name', 'Type', 'Subtype', 'Quality', 'Unit mass [kg/m3]', 'E modulus [MPa]', 'G modulus [MPa]', 'Poisson Coefficient', 'Thermal expansion [1/K]'],
    x.materials.map((m) => [mat.get(m.id), KIND[m.kind], '', m.name, r6((m.rho * 1000) / G), r6(m.e), r6(m.e / (2 * (1 + m.nu))), m.nu, m.alpha ?? '']));

  const memberMaterial = new Map<string, string>();
  for (const m of x.members) memberMaterial.set(m.section, memberMaterial.get(m.section) ?? m.material);
  const sectionName = new Map<string, string>();
  const secRows: unknown[][] = [];
  for (const s of x.sections) {
    const matId = memberMaterial.get(s.id);
    const used = new Set(x.members.filter((m) => m.section === s.id).map((m) => m.material));
    const variants = [...used].length ? [...used] : [matId ?? x.materials[0]?.id ?? ''];
    for (const m of variants) {
      const name = variants.length > 1 ? `${s.name} ${mat.get(m)}` : s.name;
      sectionName.set(`${s.id}|${m}`, name);
      secRows.push(sectionRow(s, name, mat.get(m) ?? ''));
    }
  }
  put('StructuralCrossSection', ['Name', 'Material', 'Cross-section type', 'Shape', 'Parameters [mm]', 'Profile', 'Form code', 'Description ID of the profile', 'A [m2]', 'Iy [m4]', 'Iz [m4]', 'It [m4]'], secRows);

  put('StructuralPointConnection', ['Name', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]'], x.nodes.map((n) => [node(n.id), r6(n.x), r6(n.y), r6(n.z)]));

  const memberRows: unknown[][] = [];
  const releaseRows: unknown[][] = [];
  for (const m of x.members) {
    const a = coords.get(m.i)!, b = coords.get(m.j)!;
    const ex = unit(sub(b, a) as Vec3);
    const { ey, ez } = stabileoAxes(ex, m.roll ?? 0);
    let ecc = [0, 0, 0, 0];
    if (m.offset) {
      const local = (v?: Vec3): [number, number] => {
        if (!v) return [0, 0];
        if (m.offset!.frame === 'local') { if (Math.abs(v[0]) > 1e-9) f.on('approximated', 'safOut.axialOffset', 'member', m.id); return [v[1], v[2]]; }
        if (Math.abs(dot(v, ex)) > 1e-9) f.on('approximated', 'safOut.axialOffset', 'member', m.id);
        return [dot(v, ey), dot(v, ez)];
      };
      const [yi, zi] = local(m.offset.i), [yj, zj] = local(m.offset.j);
      ecc = [yi, zi, yj, zj].map((v) => r6(v * 1000));
    }
    const vertical = Math.abs(ex[2]) > 0.999;
    memberRows.push([
      member(m.id), vertical ? 'Column' : 'Beam', sectionName.get(`${m.section}|${m.material}`), `${node(m.i)}; ${node(m.j)}`, 'Line', node(m.i), node(m.j), r6(norm(sub(b, a) as Vec3)), 'Line',
      'z by vector', 0, r6(ez[0]), r6(ez[1]), r6(ez[2]), 'Centre', ...ecc,
      m.kind === 'truss' ? 'Axial force only' : m.behaviour === 'tension' ? 'Tension only' : m.behaviour === 'compression' ? 'Compression only' : 'Standard',
    ]);
    if (m.behaviour && m.kind === 'truss') f.on('approximated', 'safOut.trussBehaviour', 'member', m.id);
    for (const [pos, rel] of [['Begin', m.releaseI], ['End', m.releaseJ]] as const) {
      if (!rel || (!rel.t && !rel.my && !rel.mz)) continue;
      releaseRows.push([`H${releaseRows.length + 1}`, member(m.id), pos, 'Rigid', 'Rigid', 'Rigid', rel.t ? 'Free' : 'Rigid', rel.my ? 'Free' : 'Rigid', rel.mz ? 'Free' : 'Rigid']);
    }
  }
  put('StructuralCurveMember', ['Name', 'Type', 'Cross section', 'Nodes', 'Segments', 'Begin node', 'End node', 'Length [m]', 'Geometrical shape', 'LCS', 'LCS Rotation [deg]',
    'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]', 'System line',
    'Analysis Y Eccentricity of Beg Node [mm]', 'Analysis Z Eccentricity of Beg Node [mm]', 'Analysis Y Eccentricity of End Node [mm]', 'Analysis Z Eccentricity of End Node [mm]',
    'Behaviour in analysis'], memberRows);
  put('RelConnectsStructuralMember', ['Name', 'Member', 'Position', 'ux', 'uy', 'uz', 'fix', 'fiy', 'fiz'], releaseRows);

  put('StructuralSurfaceMember', ['Name', 'Type', 'Material', 'Thickness type', 'Thickness [mm]', 'System plane at', 'Nodes', 'Edges', 'LCS Type', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]', 'LCS Rotation [deg]', 'Analysis Z Eccentricity [mm]', 'Shape', 'Behavior in analysis'],
    x.shells.map((e) => [shell(e.id), 'Plate', mat.get(e.material), 'Constant', r6(e.thickness * 1000), 'Centre', e.nodes.map(node).join('; '), e.nodes.map(() => 'Line').join('; '), 'x by vector', 1, 0, 0, 0, 0, 'Flat', 'Isotropic']));

  put('StructuralPointSupport', ['Name', 'Type', 'Node', 'ux', 'uy', 'uz', 'fix', 'fiy', 'fiz', 'Stiffness X [MN/m]', 'Stiffness Y [MN/m]', 'Stiffness Z [MN/m]', 'Stiffness Fix [MNm/rad]', 'Stiffness Fiy [MNm/rad]', 'Stiffness Fiz [MNm/rad]'],
    x.supports.map((s, k) => {
      const all = DOFS.every((d) => s.fixed[d]);
      const hinged = s.fixed.tx && s.fixed.ty && s.fixed.tz && !s.fixed.rx && !s.fixed.ry && !s.fixed.rz;
      const state = DOFS.map((d) => (s.springs?.[d] ? 'Flexible' : s.fixed[d] ? 'Rigid' : 'Free'));
      const k_ = DOFS.map((d) => (s.springs?.[d] ? r6(s.springs[d]! / 1000) : ''));
      return [`Sn${k + 1}`, all ? 'Fixed' : hinged && !s.springs ? 'Hinged' : 'Custom', node(s.node), ...state, ...k_];
    }));

  const groups = new Map<string, string>();
  const groupRows: unknown[][] = [];
  const caseRows: unknown[][] = [];
  const caseName = new Map<string, string>();
  const swName = new Map<string, string>();
  const taken = new Set<string>();
  const unique = (base: string) => { let n = base.trim() || 'LC'; let k = 2; while (taken.has(n)) n = `${base} (${k++})`; taken.add(n); return n; };
  const group = (t: XCaseType) => {
    const c = SAF_CASE[t];
    const key = `${c.group}|${c.loadType}`;
    if (!groups.has(key)) {
      const name = `LG${groups.size + 1}`;
      groups.set(key, name);
      groupRows.push([name, c.group, c.group === 'Variable' ? 'Exclusive' : 'Standard', c.loadType]);
    }
    return groups.get(key)!;
  };
  for (const c of x.loadCases) {
    const own = x.loads.some((l) => l.case === c.id);
    const t = SAF_CASE[c.type];
    if (own || !c.selfWeight) {
      const name = unique(c.name);
      caseName.set(c.id, name);
      caseRows.push([name, '', t.action, group(c.type), t.action === 'Permanent' ? 'Others' : 'Static', t.action === 'Variable' ? 'Long' : '']);
    }
    if (c.selfWeight) {
      if (c.selfWeight.axis !== 'Z' || c.selfWeight.factor !== -1 || c.selfWeight.members) f.on('approximated', 'safOut.selfWeight', 'load', c.name);
      const name = unique(own ? `${c.name} SW` : c.name);
      swName.set(c.id, name);
      caseRows.push([name, '', 'Permanent', group('D'), 'Self weight', '']);
    }
  }
  put('StructuralLoadGroup', ['Name', 'Load group type', 'Relation', 'Load type'], groupRows);
  put('StructuralLoadCase', ['Name', 'Description', 'Action type', 'Load group', 'Load type', 'Duration'], caseRows);

  const comboRows: unknown[][] = [];
  let widest = 0;
  for (const c of x.combinations) {
    const parts: Array<[number, string]> = [];
    for (const q of c.factors) {
      if (caseName.has(q.case)) parts.push([q.factor, caseName.get(q.case)!]);
      if (swName.has(q.case)) parts.push([q.factor, swName.get(q.case)!]);
    }
    if (parts.length > 99) { f.on('skipped', 'safOut.combinationTooLong', 'load', c.name); continue; }
    widest = Math.max(widest, parts.length);
    comboRows.push([c.name, '', 'Not defined', 'Linear', ...parts.flatMap(([k, name]) => [r6(k), 1, name])]);
  }
  const comboHead = ['Name', 'Description', 'Category', 'Type'];
  for (let k = 1; k <= widest; k++) comboHead.push(`Load factor ${k}`, `Multiplier ${k}`, `Load case name ${k}`);
  put('StructuralLoadCombination', comboHead, comboRows);

  const point: unknown[][] = [];
  const moment: unknown[][] = [];
  const curve: unknown[][] = [];
  const surface: unknown[][] = [];
  const shells = new Map(x.shells.map((e) => [e.id, e]));
  for (const l of x.loads) {
    const lc = caseName.get(l.case);
    if (!lc) continue;
    if (l.kind === 'nodal') {
      l.f.forEach((v, k) => { if (v) point.push([`F${point.length + 1}`, 'XYZ'[k], 'In node', node(l.node), '', r6(v), lc, 'Global', '', '', '', '']); });
      l.m.forEach((v, k) => { if (v) moment.push([`M${moment.length + 1}`, `M${'xyz'[k]}`, 'In node', node(l.node), '', r6(v), lc, 'Global', '', '', '', '']); });
    } else if (l.kind === 'memberPoint') {
      l.p.forEach((v, k) => { if (v) point.push([`F${point.length + 1}`, 'XYZ'[k], 'On beam', '', member(l.member), r6(v), lc, l.frame === 'local' ? 'Local' : 'Global', 'From start', 'Absolute', r6(l.a), 1]); });
      l.m?.forEach((v, k) => { if (v) moment.push([`M${moment.length + 1}`, `M${'xyz'[k]}`, 'On beam', '', member(l.member), r6(v), lc, l.frame === 'local' ? 'Local' : 'Global', 'From start', 'Absolute', r6(l.a), 1]); });
    } else if (l.kind === 'memberLine') {
      const m = x.members.find((q) => q.id === l.member)!;
      const length = norm(sub(coords.get(m.j)!, coords.get(m.i)!) as Vec3);
      for (let k = 0; k < 3; k++) {
        const w1 = l.q1[k]!, w2 = l.q2[k]!;
        if (!w1 && !w2) continue;
        curve.push([`L${curve.length + 1}`, 'On beam', Math.abs(w1 - w2) < 1e-12 ? 'Uniform' : 'Trapez', 'XYZ'[k], r6(w1), r6(w2), member(l.member), lc,
          l.frame === 'local' ? 'Local' : 'Global', l.frame === 'projected' ? 'Projection' : 'Length', 'Absolute', 'From start', 'Full Span', r6(l.a ?? 0), r6(l.b ?? length), 0, 0]);
      }
    } else if (l.kind === 'shellPressure') {
      const e = shells.get(l.shell);
      if (!e) continue;
      const comps: Array<[string, number]> = l.frame === 'local' || !l.dir ? [['Z', l.q]] : l.dir.map((d, k) => ['XYZ'[k]!, d * l.q] as [string, number]).filter(([, v]) => v);
      for (const [dir, v] of comps) surface.push([`P${surface.length + 1}`, dir, 'On 2D member', r6(v), shell(e.id), lc, l.frame === 'local' ? 'Local' : 'Global', l.frame === 'projected' ? 'Projection' : 'Length']);
    } else if (l.kind === 'memberTemperature') {
      f.on('skipped', 'safOut.temperature', 'member', l.member);
    } else if (l.kind === 'area') {
      f.skipped('out.areaLoad', { case: l.case });
    }
  }
  put('StructuralPointAction', ['Name', 'Direction', 'Force action', 'Reference node', 'Reference member', 'Value [kN]', 'Load case', 'Coordinate system', 'Origin', 'Coordinate definition', 'Position x [m]', 'Repeat (n)'], point);
  put('StructuralPointMoment', ['Name', 'Direction', 'Force action', 'Reference node', 'Reference member', 'Value [kNm]', 'Load case', 'Coordinate system', 'Origin', 'Coordinate definition', 'Position x [m]', 'Repeat (n)'], moment);
  put('StructuralCurveAction', ['Name', 'Force action', 'Distribution', 'Direction', 'Value 1 [kN/m]', 'Value 2 [kN/m]', 'Member', 'Load case', 'Coordinate system', 'Location', 'Coordinate definition', 'Origin', 'Extent', 'Start point [m]', 'End point [m]', 'Eccentricity ey [mm]', 'Eccentricity ez [mm]'], curve);
  put('StructuralSurfaceAction', ['Name', 'Direction', 'Force action', 'Value [kN/m2]', '2D Member', 'Load case', 'Coordinate system', 'Location'], surface);
  return { sheets, report: { format: 'saf', findings: f.list, counts: countsOf(x) } };
}

function sectionRow(s: XSection, name: string, material: string): unknown[] {
  const props = [r6(s.a), r6(s.iy), r6(s.iz), s.j ? r6(s.j) : ''];
  if (s.catalogue && !s.composition) return [name, material, 'Manufactured', '', '', safProfileName(s.catalogue), FORM[s.shape ?? ''] ?? 0, description(s.catalogue), ...props];
  const mm = (v?: number) => r6((v ?? 0) * 1000);
  if (s.shape === 'rect' && s.b && s.h) return [name, material, 'Parametric', 'Rectangle', `${mm(s.h)};${mm(s.b)}`, '', '', '', ...props];
  if (s.shape === 'circle' && s.h) return [name, material, 'Parametric', 'Circle', `${mm(s.h)}`, '', '', '', ...props];
  if (s.shape === 'CHS' && s.h && s.t) return [name, material, 'Parametric', 'Pipe', `${mm(s.h)};${mm(s.t)}`, '', '', '', ...props];
  return [name, material, 'General', '', '', name, '', '', ...props];
}
