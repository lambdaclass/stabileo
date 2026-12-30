import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { BR_ADAPTER, SEISMIC_DEFAULTS, codeInput, type NbrSeismicInput, type SiteClass } from './inputs';
import { nbrStorage } from './nbr-loads';
import { NBR_15421 } from './refs';
import { invalidField } from '../families/code-input-guard';
import { CUP, IMPORTANCE, PERIOD, distributionK, findSystem, nbrSpectrum, responseCoefficient, sa, storeyForces, zoneOf, type NbrSpectrum, type SystemRow } from './nbr-spectrum';
import { governingAxis } from '../families/governing-axis';

export const STORAGE_SHARE = 0.25;
export const ACCIDENTAL = 0.05;
/** Zone 1: horizontal forces of 1 % of each floor's weight. */
export const ZONE_ONE_SHARE = 0.01;

export interface NbrDetail {
  spectrum: NbrSpectrum; importance: number; hn: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; ta: number; r: number; cs: number; k: number; v: number; forces: number[] }>>;
}
export type NbrPlanDetail = SeismicPlanDetail & { nbr: NbrDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

export function planNbrSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<NbrSeismicInput>(input, BR_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, { site: ['A', 'B', 'C', 'D', 'E', 'F'], use: Object.keys(IMPORTANCE), structure: Object.keys(PERIOD) });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const ag = given.ag;
  if (ag === undefined || !(ag > 0) || ag > 0.15 + 1e-9) return block('loads.nbr.seismic.blocked.ag');
  const site: SiteClass = given.site ?? SEISMIC_DEFAULTS.site;
  const zone = zoneOf(ag);
  sink.refs.push(NBR_15421('Tabela 1', 'zonas sísmicas'));
  if (zone === 0) {
    sink.unsupportedKeys.push(msg('loads.nbr.seismic.note.zoneZero', { ag }));
    return out;
  }
  if (site === 'F') return block('loads.nbr.seismic.blocked.siteF');
  const use = given.use ?? SEISMIC_DEFAULTS.use;
  const importance = IMPORTANCE[use];
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system);
  if (zone >= 2 && (!sysX || !sysY)) return block('loads.nbr.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  if (given.site === undefined) sink.assumptions.push(msg('loads.nbr.seismic.assumption.site', { site }));
  if (given.use === undefined) sink.assumptions.push(msg('loads.nbr.seismic.assumption.use'));

  const base = Math.min(...levels.map((l) => l.elevation));
  const share = nbrStorage().has(input.occupancyKey) ? STORAGE_SHARE : 0;
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey && nbrStorage().has(roofKey) ? STORAGE_SHARE : 0;
  const weigh = familySeismicMass(input, levels, sink, -1);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, share, roofShare, 0, 0); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(NBR_15421('9.1', 'peso efetivo W'));
  sink.derivation.push(msg(share > 0 ? 'loads.nbr.seismic.derivation.massStorage' : 'loads.nbr.seismic.derivation.mass', { share, w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.nbr.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const spec = nbrSpectrum(ag, site);
  const hn = Math.max(...elevated.map((x) => x.l.elevation)) - base;
  const byAxis: NbrDetail['byAxis'] = {};
  if (zone === 1) {
    sink.derivation.push(msg('loads.nbr.seismic.derivation.zoneOne', { ag, share: ZONE_ONE_SHARE * 100 }));
    for (const axis of ['x', 'y'] as const) {
      const forces = elevated.map((x) => ZONE_ONE_SHARE * x.w);
      byAxis[axis] = { t: 0, ta: 0, r: 0, cs: ZONE_ONE_SHARE, k: 1, v: ZONE_ONE_SHARE * W, forces };
    }
  } else {
    const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
    if (given.structure === undefined) sink.assumptions.push(msg('loads.nbr.seismic.assumption.structure'));
    if (given.system === undefined) sink.assumptions.push(msg('loads.nbr.seismic.assumption.system'));
    const { ct, x } = PERIOD[structure];
    const ta = ct * hn ** x, cup = CUP[zone];
    const t = given.tp !== undefined && given.tp > 0 ? Math.min(given.tp, cup * ta) : ta;
    sink.refs.push(NBR_15421('Tabela 3', 'fatores de amplificação sísmica no solo'), NBR_15421('6.3', 'espectro de resposta de projeto'), NBR_15421('Tabela 4', 'fator de importância I'),
      NBR_15421('Tabela 6', 'coeficientes de projeto R, Ω0 e Cd'), NBR_15421('9.2', 'período natural'), NBR_15421('9', 'método das forças horizontais equivalentes'));
    sink.derivation.push(msg('loads.nbr.seismic.derivation.spectrum', {
      ag, zone, site, ca: round(spec.ca, 3), cv: round(spec.cv, 3), ags0: round(spec.ags0, 4), ags1: round(spec.ags1, 4), plateau: round(2.5 * spec.ags0, 4),
    }));
    sink.derivation.push(msg(given.tp !== undefined && given.tp > 0 ? 'loads.nbr.seismic.derivation.periodGiven' : 'loads.nbr.seismic.derivation.period', {
      ct, x, hn: round(hn, 2), ta: round(ta, 3), tp: round(given.tp ?? 0, 3), t: round(t, 3), cup,
    }));
    const k = distributionK(t);
    const levelsHW = elevated.map((e) => ({ h: e.l.elevation - base, w: e.w }));
    for (const axis of ['x', 'y'] as const) {
      const s: SystemRow = (axis === 'x' ? sysX : sysY)!;
      const cs = responseCoefficient(spec, t, s.r, importance);
      const v = cs * W;
      const forces = storeyForces(levelsHW, v, k);
      byAxis[axis] = { t, ta, r: s.r, cs, k, v, forces };
      sink.derivation.push(msg('loads.nbr.seismic.derivation.shear', {
        dir: axis.toUpperCase(), system: msg(`loads.nbr.seismic.system.${s.key}`), r: s.r, i: importance, sa: round(sa(spec, t), 4), cs: round(cs, 4), w: round(W, 1), v: round(v, 1), k: round(k, 3),
      }));
    }
  }
  elevated.forEach((e, j) => {
    for (const axis of ['x', 'y'] as const) {
      if (dirs[axis]) sink.derivation.push(msg('loads.nbr.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(e.l.elevation, 2), f: round(byAxis[axis]!.forces[j]!, 2) }));
    }
  });
  sink.derivation.push(msg('loads.nbr.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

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
      elevated.forEach((e, j) => {
        const f = forces[j] ?? 0;
        const mt = sign * ACCIDENTAL * f * extent(e.l.nodeIds, other);
        for (const nd of seismicLevelLoads(input.model.nodes, e.l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: nd.nodeId, caseType: 'E', caseIndex: index, fx: nd.fx, fy: nd.fy, fz: 0, ...(nd.mz ? { mz: nd.mz } : {}) });
        }
      });
    }
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.nbr.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.nbr.seismic.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.v);
  const nbr: NbrDetail = { spectrum: spec, importance, hn, byAxis };
  const detail: NbrPlanDetail = { source: 'manual', stories: [], c: main.v / W, t: main.t, ta: main.ta, r: main.r, nbr };
  out.seismicWeight = derived(W, [NBR_15421('9.1')], 'kN');
  out.baseShear = derived(main.v, [NBR_15421(zone === 1 ? 'Tabela 1' : '9.1')], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** W takes 25 % of the live load of storage and parking areas only. */
export const nbrLiveInMass = (occupancy: string): number => (nbrStorage().has(occupancy) ? STORAGE_SHARE : 0);
