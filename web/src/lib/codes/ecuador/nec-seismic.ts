import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { EC_ADAPTER, SEISMIC_DEFAULTS, codeInput, type NecSeismicInput, type Soil } from './inputs';
import { necStorage } from './nec-loads';
import { NEC_DS } from './refs';
import { invalidField } from '../families/code-input-guard';
import { PERIOD, distributionK, findSystem, necSpectrum, sa, storeyForces, systemRefusal, type NecSpectrum, type SystemRow } from './nec-spectrum';
import { governingAxis } from '../families/governing-axis';

export const STORAGE_SHARE = 0.25;
export const ACCIDENTAL = 0.05;
export const PERIOD_CAP = 1.3;

export interface NecDetail {
  spectrum: NecSpectrum; importance: number; phiP: number; phiE: number; hn: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; ta: number; r: number; sa: number; k: number; v: number; forces: number[] }>>;
}
export type NecPlanDetail = SeismicPlanDetail & { nec: NecDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

export function planNecSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<NecSeismicInput>(input, EC_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, {
    zone: ['I', 'II', 'III', 'IV', 'V', 'VI'], region: ['coast', 'sierra', 'east'], soil: ['A', 'B', 'C', 'D', 'E', 'F'],
    importance: [1, 1.3, 1.5], structure: Object.keys(PERIOD),
  });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  if (!given.zone) return block('loads.nec.seismic.blocked.zone');
  if (!given.region) return block('loads.nec.seismic.blocked.region');
  const soil: Soil = given.soil ?? SEISMIC_DEFAULTS.soil;
  if (soil === 'F') return block('loads.nec.seismic.blocked.soilF');
  const importance = given.importance ?? SEISMIC_DEFAULTS.importance;
  const phiP = given.phiP ?? SEISMIC_DEFAULTS.phiP, phiE = given.phiE ?? SEISMIC_DEFAULTS.phiE;
  if (!(phiP > 0 && phiP <= 1) || !(phiE > 0 && phiE <= 1)) return block('loads.nec.seismic.blocked.phi');
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system);
  if (!sysX || !sysY) return block('loads.nec.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  if (given.soil === undefined) sink.assumptions.push(msg('loads.nec.seismic.assumption.soil', { soil }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.nec.seismic.assumption.system'));
  if (given.phiP === undefined || given.phiE === undefined) sink.assumptions.push(msg('loads.nec.seismic.assumption.regular'));
  if (given.importance === undefined) sink.assumptions.push(msg('loads.nec.seismic.assumption.importance'));

  const spec = necSpectrum(given.zone, given.region, soil, given.zVI);
  sink.refs.push(NEC_DS('Tabla 1', 'factor Z'), NEC_DS('Tabla 3', 'Fa'), NEC_DS('Tabla 4', 'Fd'), NEC_DS('Tabla 5', 'Fs'), NEC_DS('3.3.1', 'espectro elástico de diseño'), NEC_DS('Tabla 6', 'coeficiente de importancia'));
  sink.derivation.push(msg('loads.nec.seismic.derivation.spectrum', {
    zone: given.zone, z: spec.z, region: msg(`loads.nec.seismic.region.${given.region}`), eta: spec.eta, soil,
    fa: spec.fa, fd: spec.fd, fs: spec.fs, r: spec.r, tc: round(spec.tc, 3), plateau: round(spec.eta * spec.z * spec.fa, 4),
  }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const share = necStorage().has(input.occupancyKey) ? STORAGE_SHARE : 0;
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey && necStorage().has(roofKey) ? STORAGE_SHARE : 0;
  const weigh = familySeismicMass(input, levels, sink, -1);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, share, roofShare, 0, 0); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(NEC_DS('6.1.7', 'carga sísmica reactiva W'));
  sink.derivation.push(msg(share > 0 ? 'loads.nec.seismic.derivation.massStorage' : 'loads.nec.seismic.derivation.mass', { share, w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.nec.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const hn = Math.max(...elevated.map((x) => x.l.elevation)) - base;
  const axes = (['x', 'y'] as const).filter((a) => dirs[a]);
  for (const s of new Set(axes.map((a) => (a === 'x' ? sysX : sysY)))) {
    const why = systemRefusal(s, elevated.length, importance);
    if (why) return block(`loads.nec.seismic.blocked.limited.${why}`, { system: msg(`loads.nec.seismic.system.${s.key}`), storeys: elevated.length, max: s.maxStoreys ?? '' });
  }
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  if (given.structure === undefined) sink.assumptions.push(msg('loads.nec.seismic.assumption.structure'));
  const { ct, alpha } = PERIOD[structure];
  const ta = ct * hn ** alpha;
  const t = given.tp !== undefined && given.tp > 0 ? Math.min(given.tp, PERIOD_CAP * ta) : ta;
  sink.refs.push(NEC_DS('6.3.3', 'período de vibración'), NEC_DS('6.3.2', 'cortante basal de diseño'), NEC_DS('Tabla 15', 'R, sistemas dúctiles'), NEC_DS('Tabla 16', 'R, ductilidad limitada'), NEC_DS('6.3.5', 'distribución vertical'));
  sink.derivation.push(msg(given.tp !== undefined && given.tp > 0 ? 'loads.nec.seismic.derivation.periodGiven' : 'loads.nec.seismic.derivation.period', {
    ct, alpha, hn: round(hn, 2), ta: round(ta, 3), tp: round(given.tp ?? 0, 3), t: round(t, 3), cap: PERIOD_CAP,
  }));
  const saT = sa(spec, t), k = distributionK(t);
  const levelsHW = elevated.map((x) => ({ h: x.l.elevation - base, w: x.w }));
  const byAxis: NecDetail['byAxis'] = {};
  for (const axis of axes) {
    const s: SystemRow = axis === 'x' ? sysX : sysY;
    const v = (importance * saT * W) / (s.r * phiP * phiE);
    const forces = storeyForces(levelsHW, v, k);
    byAxis[axis] = { t, ta, r: s.r, sa: saT, k, v, forces };
    sink.derivation.push(msg('loads.nec.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.nec.seismic.system.${s.key}`), r: s.r, i: importance, sa: round(saT, 4), phiP, phiE, w: round(W, 1), v: round(v, 1), k: round(k, 3),
    }));
    elevated.forEach((x, j) => sink.derivation.push(msg('loads.nec.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(x.l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(NEC_DS('6.3.6', 'torsión accidental'), NEC_DS('3.5.1', 'componentes horizontales'));
  sink.derivation.push(msg('loads.nec.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

  const extent = (ids: number[], c: 'x' | 'y') => {
    const v = ids.map((id) => input.model.nodes.get(id)?.[c]).filter((n): n is number => n !== undefined);
    return v.length ? Math.max(...v) - Math.min(...v) : 0;
  };
  for (const axis of ['x', 'y'] as const) {
    if (!dirs[axis]) continue;
    const other = axis === 'x' ? 'y' : 'x';
    const forces = byAxis[axis]!.forces;
    for (const sign of [1, -1]) {
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'E', nameKey: 'autoLoad.seismicCaseEcc', nameParams: { dir: axis.toUpperCase(), sign: sign > 0 ? '+' : '−', e: ACCIDENTAL * 100 } });
      elevated.forEach((x, j) => {
        const f = forces[j] ?? 0;
        const mt = sign * ACCIDENTAL * f * extent(x.l.nodeIds, other);
        for (const nd of seismicLevelLoads(input.model.nodes, x.l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: nd.nodeId, caseType: 'E', caseIndex: index, fx: nd.fx, fy: nd.fy, fz: 0, ...(nd.mz ? { mz: nd.mz } : {}) });
        }
      });
    }
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.nec.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.nec.seismic.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.v);
  const nec: NecDetail = { spectrum: spec, importance, phiP, phiE, hn, byAxis };
  const detail: NecPlanDetail = { source: 'manual', stories: [], c: main.v / W, t: main.t, ta: main.ta, r: main.r, nec };
  out.seismicWeight = derived(W, [NEC_DS('6.1.7')], 'kN');
  out.baseShear = derived(main.v, [NEC_DS('6.3.2')], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** §3.4.3 gives no live load share of the seismic mass apart from storage (§6.1.7). */
export const necLiveInMass = (occupancy: string): number => (necStorage().has(occupancy) ? STORAGE_SHARE : 0);
