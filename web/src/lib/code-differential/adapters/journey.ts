import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { publishCombinations3D } from '../../store/active-results';
import { recognizePhysicalElements } from '../../store/physical';
import { applyLoadPlan } from '../../store/apply-load-plan';
import { buildLoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { regulationsForCountry } from '../../codes/country-defaults';
import { loadFamilyOfRegulations, type LoadFamilyChoice } from '../../codes/families/stacks';
import { REGULATIONS_SCHEMA_VERSION, type ProjectRegulations } from '../../codes/roles';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor } from '../../steel-sheets/checkers';
import { steelSheetCode } from '../../store/steel-sheet-code';
import { buildSheet } from '../../steel-sheets/sheet';
import { piecesCsv } from '../../steel-sheets/export';
import { buildSheetRows, setAdopted, sheetCode } from '../../store/rc-sheets.svelte';
import en from '../../i18n/locales/en';
import type { BankCase, Observed } from '../compare';
import { OFFICES, SITE } from './loads';

interface Bars { count: number; dia_mm: number }
interface JourneyInputs {
  country: string; material: 'steel' | 'concrete';
  frame?: { bay_m: number; height_m: number; columns_mm?: [number, number]; beams_mm?: [number, number]; columns?: string; beams?: string };
  beam?: { span_m: number; section_mm: [number, number] };
  fck_MPa?: number; fyk_MPa?: number; fy_MPa?: number; fu_MPa?: number;
  dead_kPa?: number; gravity?: 'panels' | 'width'; tributary_width_m?: number; second_order?: boolean; line_load_kN_m?: number;
  beam_bars?: { bottom: Bars; top: Bars; stirrup: { dia_mm: number; legs: number; spacing_mm: number } };
  gravity_combination?: Record<string, number>; seismic_combination?: Record<string, number>;
}

const applied = (reg: ProjectRegulations): ProjectRegulations => Object.fromEntries(Object.entries(reg).map(([k, v]) => [k, v.adapterId ? { ...v, configComplete: true, state: 'applied' } : v])) as ProjectRegulations;
const leading = (text: unknown): number | null => { const n = typeof text === 'string' ? Number.parseFloat(text) : Number.NaN; return Number.isFinite(n) ? n : null; };
const rect = (b: number, h: number, name: string) => ({ name, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.141 * Math.min(b, h) ** 3 * Math.max(b, h), b, h, shape: 'rect' });

const nameOf = (key: string, params?: Record<string, string | number>) => ((en as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k] ?? ''));

function reset() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
}

type Solved = { perCase: unknown; perCombo: Map<number, { reactions: Array<{ fx: number; fy: number; fz: number }>; elementForces: Array<Record<string, number>> }>; envelope: unknown };

function solve(steel: boolean): Solved {
  if (!steel) { recognizePhysicalElements(); resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never); }
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(`the solve answered ${String(run)}`);
  if (steel) resultsStore.setCombinationResults3D(run.perCase as never, run.perCombo as never, run.envelope as never);
  else publishCombinations3D(run as never);
  return run as unknown as Solved;
}

const sum = (r: { reactions: Array<{ fx: number; fy: number; fz: number }> }) => r.reactions.reduce((s, q) => ({ x: s.x + q.fx, y: s.y + q.fy, z: s.z + q.fz }), { x: 0, y: 0, z: 0 });

/** The model's combination whose factors by case type are these and no others. */
function combinationsOf(factors: Record<string, number>) {
  const typeOf = new Map(modelStore.model.loadCases.map((c) => [c.id, String(c.type)]));
  return modelStore.combinations.filter((c) => {
    const got: Record<string, number> = {};
    for (const f of c.factors) { const t = typeOf.get(f.caseId) ?? '?'; if (Math.abs(f.factor) > 1e-9) got[t] = Math.max(got[t] ?? 0, Math.abs(f.factor)); }
    const keys = Object.keys(factors);
    return Object.keys(got).length === keys.length && keys.every((k) => got[k] !== undefined && Math.abs(got[k]! - factors[k]!) < 5e-4);
  });
}

function concreteBeamRows(o: Observed, beamIds: number[], bars: NonNullable<JourneyInputs['beam_bars']>) {
  let rows = buildSheetRows();
  const mine = rows.beam.filter((r) => beamIds.some((id) => r.key.includes(`:${id}:`) || r.key.endsWith(`:${id}`)));
  const target = mine.length ? mine : rows.beam;
  for (const r of target) setAdopted(r.key, { bottom: [{ count: bars.bottom.count, dia: bars.bottom.dia_mm }], top: [{ count: bars.top.count, dia: bars.top.dia_mm }], stirrups: { dia: bars.stirrup.dia_mm, legs: bars.stirrup.legs, spacing: bars.stirrup.spacing_mm / 1000 } } as never);
  rows = buildSheetRows();
  const row = rows.beam.find((r) => target.some((t) => t.key === r.key)) as unknown as {
    status: string; demand: { vu: { value: number }; span: { pos: { value: number } } };
    flexure: Array<{ section: string; sign: string; phiMn: number; ok: boolean }>; verifications: Array<{ label: string; ok?: boolean; capacity?: string }>;
  } | undefined;
  if (!row) { o['journey.cut'] = 'sheet: no beam row'; return; }
  const span = row.flexure.find((f) => f.section === 'span' && f.sign === 'pos');
  const shear = row.verifications.find((v) => v.label === 'rcSheets.v.shear');
  o['beam.flexure.capacity'] = span?.phiMn ?? null;
  o['beam.flexure.verdict'] = span ? (span.ok ? 'ok' : 'fail') : null;
  o['beam.shear.capacity'] = leading(shear?.capacity);
  o['beam.sheet-shear'] = row.demand.vu.value;
  o['beam.span-moment'] = row.demand.span.pos.value;
  o['beam.rows'] = rows.beam.length;
  o['column.rows'] = rows.column.length;
  o['beam.status'] = row.status;
}

export function runJourney(c: BankCase): Observed | { error: string } {
  const input = c.inputs as unknown as JourneyInputs;
  const o: Observed = {};
  let stage = 'project';
  try {
    reset();
    const roles = applied(regulationsForCountry(input.country));
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never;
    const steel = input.material === 'steel';
    o['steel.sheet'] = steelSheetCode(); o['concrete.sheet'] = sheetCode();
    const mat = steel
      ? modelStore.addMaterial({ name: 'steel', e: 200000, nu: 0.3, rho: 0, fy: input.fy_MPa, fu: input.fu_MPa } as never)
      : modelStore.addMaterial({ name: 'concrete', e: 4700 * Math.sqrt(input.fck_MPa!), nu: 0.2, rho: 0, fy: input.fck_MPa, fc: input.fck_MPa } as never);
    const steelSection = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never); };

    if (input.beam) {
      stage = 'model';
      const [b, h] = input.beam.section_mm;
      const sec = modelStore.addSection(rect(b / 1000, h / 1000, 'beam') as never);
      const a = modelStore.addNode(0, 0, 0), e2 = modelStore.addNode(input.beam.span_m, 0, 0);
      modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
      modelStore.addSupport(e2, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
      const beam = modelStore.addElement(a, e2, 'frame');
      modelStore.updateElementSection(beam, sec); modelStore.updateElementMaterial(beam, mat);
      modelStore.addDistributedLoad3D(beam, 0, 0, -input.line_load_kN_m!, -input.line_load_kN_m!, undefined, undefined, 1);
      modelStore.addCombination('U', [{ caseId: 1, factor: 1 }]);
      stage = 'solve';
      const run = solve(false);
      const f = [...run.perCombo.values()][0]!.elementForces.find((x) => x.elementId === beam)!;
      o['beam.end-shear'] = Math.abs(f.vzStart!);
      stage = 'sheet';
      concreteBeamRows(o, [beam], input.beam_bars!);
      return o;
    }

    stage = 'model';
    const frame = input.frame!;
    const col = steel ? steelSection(frame.columns!) : modelStore.addSection(rect(frame.columns_mm![0] / 1000, frame.columns_mm![1] / 1000, 'column') as never);
    const beamSection = steel ? steelSection(frame.beams!) : modelStore.addSection(rect(frame.beams_mm![0] / 1000, frame.beams_mm![1] / 1000, 'beam') as never);
    const xy = [[0, 0], [frame.bay_m, 0], [frame.bay_m, frame.bay_m], [0, frame.bay_m]] as const;
    const base = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, frame.height_m));
    const cols = base.map((n, i) => { const e = modelStore.addElement(n, top[i]!, 'frame'); modelStore.updateElementSection(e, col); modelStore.updateElementMaterial(e, mat); return e; });
    const beams = top.map((n, i) => { const e = modelStore.addElement(n, top[(i + 1) % 4]!, 'frame'); modelStore.updateElementSection(e, beamSection); modelStore.updateElementMaterial(e, mat); if (steel) modelStore.updateElement(e, { steelLoadHeight: 'web' } as never); return e; });
    for (const n of base) modelStore.addSupport(n, 'fixed3d' as never);

    stage = 'load plan';
    const family = loadFamilyOfRegulations(roles) as LoadFamilyChoice;
    const site = SITE[family];
    const plan = buildLoadPlan({
      regulations: roles,
      model: { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.model.sections, materials: modelStore.model.materials, loadCases: modelStore.model.loadCases, quads: modelStore.model.quads, supports: modelStore.model.supports } as never,
      dead: [{ labelKey: 'a', q: input.dead_kPa! }], occupancyKey: OFFICES[family], tributaryWidth: input.tributary_width_m ?? 3,
      gravity: input.gravity === 'width' ? { mode: 'width' } : { mode: 'panels', loadEveryPanel: true },
      reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true, combinationSet: 'both',
      codeInputs: site.codeInputs,
      ...(input.seismic_combination ? { seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true }, vertical: false, ...(site.seismic ?? {}) } } : {}),
    } as LoadPlanInput);
    o['plan.outcome'] = plan.outcome === 'READY' ? 'ready' : 'not-ready';
    o['seismic.weight'] = (plan.factors as Record<string, { value?: number } | undefined>).seismicWeight?.value ?? null;
    o['seismic.base-shear'] = (plan.factors as Record<string, { value?: number } | undefined>).baseShear?.value ?? null;
    if (plan.outcome !== 'READY') { o['journey.cut'] = `load plan: ${plan.blockedKeys.map((b) => b.key).join(', ')}`; return o; }
    stage = 'apply';
    const refusal = applyLoadPlan(plan, { clearExisting: true, bothSenses: true, nameOf } as never);
    if (refusal) { o['journey.cut'] = `apply: ${JSON.stringify(refusal).slice(0, 200)}`; return o; }
    if (steel && input.second_order) modelStore.setAnalysis({ perCombination: 'pdelta' } as never);

    stage = 'solve';
    const run = solve(steel);
    const gravity = combinationsOf(input.gravity_combination!)[0];
    if (gravity) {
      const r = run.perCombo.get(gravity.id)!;
      o['gravity.reactions'] = sum(r).z;
      o['beam.end-shear'] = Math.abs(r.elementForces.find((x) => x.elementId === beams[0])!.vzStart!);
      o['column.axial'] = Math.abs(r.elementForces.find((x) => x.elementId === cols[0])!.nStart!);
    }
    if (input.seismic_combination) {
      const shears = combinationsOf(input.seismic_combination).map((k) => { const s = sum(run.perCombo.get(k.id)!); return Math.hypot(s.x, s.y); });
      o['solver.base-shear'] = shears.length ? Math.max(...shears) : null;
    }

    stage = 'sheet';
    if (!steel) { concreteBeamRows(o, beams, input.beam_bars!); return o; }
    let read: ReturnType<ReturnType<typeof checkerFor>['check']>;
    try { read = checkerFor(steelSheetCode()).check([...beams, ...cols]); } catch (err) { o['sheet.reads'] = 'refused'; o['journey.cut'] = `sheet: ${(err as Error).message}`; return o; }
    o['sheet.reads'] = 'ok';
    const m = read.get(beams[0]!)!;
    o['beam.verdict'] = m.verdict === 'ok' ? 'ok' : m.verdict === 'fail' ? 'fail' : 'incomplete';
    o['beam.reasons'] = m.reasonKeys.join(', ') || null;
    o['beam.shear.capacity'] = (m.rows.find((r) => /(^|\.)shear$/.test(String(r.titleKey)) && typeof r.capacity === 'number')?.capacity as number | undefined) ?? null;
    stage = 'export';
    const sheet = buildSheet(steelSheetCode());
    const lines = piecesCsv(sheet.pieces, 'beam' as never, new Map(), (k) => k, (v) => String(v)).trim().split('\n').slice(1);
    const okInSheet = sheet.pieces.filter((q) => String(q.role) === 'beam' && q.verdict === 'ok').length;
    const okInCsv = lines.filter((l) => /(^|,)ok(,|$)/.test(l)).length;
    o['export.verdict'] = lines.length > 0 && okInCsv === okInSheet ? 'same as the sheet' : `sheet ${okInSheet} ok, export ${okInCsv} of ${lines.length} rows`;
    return o;
  } catch (err) {
    return { ...o, 'journey.cut': `${stage}: ${(err as Error).message}` };
  }
}
