import type { StructureModel, Section, Support, Load } from '../store/model.svelte';
import { sectionShearAreas } from '../section/shear-areas';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { supportDofs3D } from '../engine/support-dofs-3d';
import { selfWeightFor } from '../engine/self-weight';
import { profileNamed } from '../data/steel-profiles';
import { kindOfMaterial } from './material-kind';
import { rollFor } from './axes';
import { areaLoadsIn } from './area-loads';
import { Findings, countsOf, type ExchangeReport } from './report';
import { emptyExchange, type Dof, type ExchangeModel, type XCaseType, type XSection, type Vec3 } from './exchange';

type ModelLike = Pick<StructureModel, 'name' | 'nodes' | 'materials' | 'sections' | 'elements' | 'supports' | 'loadCases' | 'combinations' | 'plates' | 'quads' | 'analysis'> & { loads: readonly Load[]; groups?: StructureModel['groups'] };

const CASE_TYPES: readonly XCaseType[] = ['D', 'L', 'Lr', 'S', 'W', 'E', 'T', 'R'];

const SHAPE: Record<string, XSection['shape']> = { I: 'I', H: 'H', U: 'U', C: 'U', L: 'L', T: 'T', RHS: 'RHS', CHS: 'CHS', rect: 'rect' };

function shearOf(s: Section): { asy?: number; asz?: number } {
  const sa = sectionShearAreas(s);
  return sa ? { asy: sa.asY, asz: sa.asZ } : {};
}

export function sectionToExchange(s: Section): XSection {
  const catalogue = !s.declared && !s.composition && profileNamed(s.name) ? profileNamed(s.name)!.name : undefined;
  return {
    id: String(s.id), name: s.name, ...(catalogue ? { catalogue } : {}),
    shape: s.shape ? SHAPE[s.shape] ?? 'generic' : 'generic',
    a: s.a, iy: s.iy ?? s.iz, iz: s.iz, ...(s.j ? { j: s.j } : {}),
    ...(s.b ? { b: s.b } : {}), ...(s.h ? { h: s.h } : {}), ...(s.tw ? { tw: s.tw } : {}), ...(s.tf ? { tf: s.tf } : {}), ...(s.t ? { t: s.t } : {}),
    ...shearOf(s),
    ...(s.composition && s.composition.arrangement !== 'single' ? { composition: { profile: s.composition.profileName, arrangement: s.composition.arrangement, gap: s.composition.gapMm / 1000 } } : {}),
  };
}

const DOF_KEYS: Array<[Dof, 'rx' | 'ry' | 'rz' | 'rrx' | 'rry' | 'rrz']> = [['tx', 'rx'], ['ty', 'ry'], ['tz', 'rz'], ['rx', 'rrx'], ['ry', 'rry'], ['rz', 'rrz']];
const SPRING_KEYS: Array<[Dof, keyof Support]> = [['tx', 'kx'], ['ty', 'ky'], ['tz', 'kz'], ['rx', 'krx'], ['ry', 'kry'], ['rz', 'krz']];

/** The model on screen as the exchange model, for any writer. `includeSelfWeight` is the app's own switch for models that state no rule. */
export function exchangeFromModel(m: ModelLike, opts: { includeSelfWeight: boolean }): { model: ExchangeModel; report: ExchangeReport } {
  const f = new Findings();
  const x = emptyExchange(m.name || 'Stabileo');
  x.source = { format: 'stabileo' };
  for (const n of m.nodes.values()) x.nodes.push({ id: String(n.id), x: n.x, y: n.y, z: n.z ?? 0, ...(n.name ? { name: n.name } : {}) });
  for (const mat of m.materials.values()) {
    x.materials.push({
      id: String(mat.id), name: mat.name, kind: kindOfMaterial(mat), e: mat.e, nu: mat.nu, rho: mat.rho,
      ...(mat.fy ? { fy: mat.fy } : {}), ...(mat.fu ? { fu: mat.fu } : {}), ...(mat.fc ? { fc: mat.fc } : {}), ...(mat.alpha ? { alpha: mat.alpha } : {}),
    });
  }
  const usedSections = new Set<number>();
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    if (e.variableSection) f.on('approximated', 'out.variableSection', 'member', String(e.id));
    usedSections.add(e.sectionId);
    const localY = e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined;
    const axes = computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: a.z ?? 0 }, { id: b.id, x: b.x, y: b.y, z: b.z ?? 0 }, localY, memberRoll(e, m.sections));
    const roll = rollFor(axes.ex, axes.ey);
    const rel = (r: typeof e.releaseI) => (r && (r.my || r.mz || r.t) ? { ...(r.t ? { t: true } : {}), ...(r.my ? { my: true } : {}), ...(r.mz ? { mz: true } : {}) } : undefined);
    const ri = rel(e.releaseI), rj = rel(e.releaseJ);
    if (e.jointI || e.jointJ || e.semiRigid) f.on('approximated', 'out.joints', 'member', String(e.id));
    const behaviour = e.behaviour === 'tensionOnly' || e.behaviour === 'cable' ? 'tension' : e.behaviour === 'compressionOnly' ? 'compression' : undefined;
    if (e.behaviour === 'inactive') { f.on('skipped', 'out.inactive', 'member', String(e.id)); continue; }
    const v = (p?: { x: number; y: number; z: number }): Vec3 | undefined => (p ? [p.x, p.y, p.z] : undefined);
    x.members.push({
      id: String(e.id), ...(e.name ? { name: e.name } : {}), i: String(e.nodeI), j: String(e.nodeJ),
      section: String(e.sectionId), material: String(e.materialId), kind: e.type,
      ...(roll ? { roll } : {}), ...(ri ? { releaseI: ri } : {}), ...(rj ? { releaseJ: rj } : {}),
      ...(behaviour ? { behaviour } : {}),
      ...(e.offset && (e.offset.i || e.offset.j) ? { offset: { frame: e.offset.frame, ...(e.offset.i ? { i: v(e.offset.i) } : {}), ...(e.offset.j ? { j: v(e.offset.j) } : {}) } } : {}),
    });
  }
  for (const s of m.sections.values()) if (usedSections.has(s.id)) x.sections.push(sectionToExchange(s));
  for (const p of [...m.plates.values(), ...m.quads.values()]) {
    if (p.offset) f.on('approximated', 'out.shellOffset', 'shell', String(p.id));
    x.shells.push({ id: `${p.nodes.length === 3 ? 'P' : 'Q'}${p.id}`, nodes: p.nodes.map(String), material: String(p.materialId), thickness: p.thickness });
  }
  for (const s of m.supports.values()) {
    try {
      const r = supportDofs3D(s);
      const fixed = Object.fromEntries(DOF_KEYS.map(([d, k]) => [d, !!r[k]])) as Record<Dof, boolean>;
      const springs: Partial<Record<Dof, number>> = {};
      for (const [d, k] of SPRING_KEYS) { const v = s[k] as number | undefined; if (v) { springs[d] = v; fixed[d] = false; } }
      if (s.dofFrame === 'local' || s.isInclined) f.on('approximated', 'out.localSupport', 'node', String(s.nodeId));
      x.supports.push({ node: String(s.nodeId), fixed, ...(Object.keys(springs).length ? { springs } : {}) });
    } catch {
      f.on('skipped', 'out.support', 'node', String(s.nodeId));
    }
  }

  for (const lc of m.loadCases) {
    const sw = selfWeightFor(m, lc, opts.includeSelfWeight);
    if (sw.length > 1) f.approximated('out.selfWeightRules', { name: lc.name });
    const rule = sw[0];
    x.loadCases.push({
      id: String(lc.id), name: lc.name, type: CASE_TYPES.includes(lc.type as XCaseType) ? (lc.type as XCaseType) : 'other',
      ...(rule ? { selfWeight: { axis: rule.direction, factor: rule.factor, ...(rule.elements ? { members: rule.elements.map(String) } : {}) } } : {}),
    });
  }
  const caseIds = new Set(m.loadCases.map((c) => c.id));
  const firstCase = m.loadCases[0]?.id ?? 1;
  const areas = areaLoadsIn(m.groups ?? new Map(), caseIds);
  x.loads.push(...areas.loads);
  for (const l of m.loads) {
    const d = l.data as Record<string, any>;
    if (typeof d.fromDef === 'number' && areas.defs.has(d.fromDef)) continue;
    const caseId = String(caseIds.has(d.caseId) ? d.caseId : firstCase);
    switch (l.type) {
      case 'nodal3d':
        x.loads.push({ kind: 'nodal', case: caseId, node: String(d.nodeId), f: [d.fx ?? 0, d.fy ?? 0, d.fz ?? 0], m: [d.mx ?? 0, d.my ?? 0, d.mz ?? 0] });
        break;
      case 'distributed3d':
        x.loads.push({
          kind: 'memberLine', case: caseId, member: String(d.elementId), frame: d.frame ?? 'local',
          q1: [d.qXI ?? 0, d.qYI ?? 0, d.qZI ?? 0], q2: [d.qXJ ?? 0, d.qYJ ?? 0, d.qZJ ?? 0],
          ...(d.a !== undefined || d.b !== undefined ? { a: d.a ?? 0, b: d.b } : {}),
        });
        break;
      case 'pointOnElement3d':
        x.loads.push({
          kind: 'memberPoint', case: caseId, member: String(d.elementId), frame: d.frame ?? 'local', a: d.a,
          p: [d.px ?? 0, d.py ?? 0, d.pz ?? 0], ...(d.mx || d.my || d.mz ? { m: [d.mx ?? 0, d.my ?? 0, d.mz ?? 0] as Vec3 } : {}),
        });
        break;
      case 'thermal':
        x.loads.push({ kind: 'memberTemperature', case: caseId, member: String(d.elementId), dt: d.dtUniform ?? 0, ...(d.dtGradient ? { dtz: d.dtGradient } : {}), ...(d.dtGradientY ? { dty: d.dtGradientY } : {}) });
        break;
      case 'surface3d': {
        const shell = `${d.on === 'plate' ? 'P' : 'Q'}${d.quadId}`;
        if (d.qNodes || d.vary || d.region) f.on('approximated', 'out.surfaceShape', 'shell', shell);
        if (!d.frame) x.loads.push({ kind: 'shellPressure', case: caseId, shell, frame: d.perPlanArea ? 'projected' : 'global', q: d.q, dir: [0, 0, -1] });
        else x.loads.push({ kind: 'shellPressure', case: caseId, shell, frame: d.frame, q: d.q, ...(d.dir ? { dir: d.dir } : {}) });
        break;
      }
      default:
        f.skipped('out.loadKind', { kind: l.type });
    }
  }
  for (const c of m.combinations) {
    x.combinations.push({ id: String(c.id), name: c.name, factors: c.factors.filter((q) => caseIds.has(q.caseId)).map((q) => ({ case: String(q.caseId), factor: q.factor })) });
  }
  const method = m.analysis?.combinationMethod;
  if (m.analysis?.perCombination === 'pdelta' || method) x.analysis = { ...(m.analysis?.perCombination === 'pdelta' ? { pdelta: true } : {}), ...(method ? { combinations: method } : {}) };
  return { model: x, report: { format: 'stabileo', findings: f.list, counts: countsOf(x) } };
}
