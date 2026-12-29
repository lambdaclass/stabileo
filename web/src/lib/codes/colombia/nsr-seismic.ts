import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { CO_ADAPTER, GROUPS, SEISMIC_DEFAULTS, codeInput, groupOf, type NsrBasisInput, type NsrSeismicInput, type Soil } from './inputs';
import { nsrStorage } from './nsr-loads';
import { NSR_A, NSR_B } from './refs';
import { invalidField } from '../families/code-input-guard';
import { municipality } from './nsr-municipios';
import { PERIOD, cu, distributionK, findSystem, nsrSpectrum, sa, storeyForces, systemRefusal, type NsrSpectrum, type SystemRow } from './nsr-spectrum';
import { governingAxis } from '../families/governing-axis';

export const STORAGE_SHARE = 0.25;
export const ACCIDENTAL = 0.05;

export interface NsrDetail {
  spectrum: NsrSpectrum; hn: number; phi: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; ta: number; r: number; sa: number; k: number; vs: number; e: number; forces: number[] }>>;
}
export type NsrPlanDetail = SeismicPlanDetail & { nsr: NsrDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

export function planNsrSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<NsrSeismicInput>(input, CO_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, { soil: ['A', 'B', 'C', 'D', 'E', 'F'], structure: Object.keys(PERIOD) }) ?? invalidField(codeInput<NsrBasisInput>(input, CO_ADAPTER.basis), { group: [...GROUPS] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const place = municipality(given.municipality);
  if (given.municipality !== undefined && !place) return block('loads.nsr.seismic.blocked.municipality', { code: given.municipality });
  const aa = given.aa ?? place?.aa, av = given.av ?? place?.av;
  if (place?.appendix && given.aa === undefined && given.av === undefined) sink.assumptions.push(msg('loads.nsr.seismic.assumption.discrepancy', { place: place.name, aa: place.aa, av: place.av, aa4: place.appendix.aa, av4: place.appendix.av }));
  if (aa === undefined || av === undefined) return block('loads.nsr.seismic.blocked.hazard');
  if (!(aa >= 0.05 && aa <= 0.5) || !(av >= 0.05 && av <= 0.5)) return block('loads.nsr.seismic.blocked.hazardRange');
  const soil: Soil = given.soil ?? SEISMIC_DEFAULTS.soil;
  if (soil === 'F') return block('loads.nsr.seismic.blocked.soilF');
  const phiA = given.phiA ?? SEISMIC_DEFAULTS.phiA, phiP = given.phiP ?? SEISMIC_DEFAULTS.phiP, phiR = given.phiR ?? SEISMIC_DEFAULTS.phiR;
  if (![phiA, phiP, phiR].every((p) => p > 0 && p <= 1)) return block('loads.nsr.seismic.blocked.phi');
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system);
  if (!sysX || !sysY) return block('loads.nsr.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  const group = groupOf(input);
  if (given.soil === undefined) sink.assumptions.push(msg('loads.nsr.seismic.assumption.soil', { soil }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.nsr.seismic.assumption.system'));
  if (given.phiA === undefined || given.phiP === undefined || given.phiR === undefined) sink.assumptions.push(msg('loads.nsr.seismic.assumption.regular'));

  const spec = nsrSpectrum(aa, av, soil, group);
  sink.refs.push(
    NSR_A('Apéndice A-4', 'Aa y Av de los municipios'), NSR_A('A.2.3', 'zonas de amenaza sísmica'), NSR_A('Tabla A.2.4-3', 'coeficiente Fa'), NSR_A('Tabla A.2.4-4', 'coeficiente Fv'),
    NSR_A('Tabla A.2.5-1', 'coeficiente de importancia'), NSR_A('A.2.6.1', 'espectro de aceleraciones'),
  );
  sink.derivation.push(msg(place && given.aa === undefined && given.av === undefined ? 'loads.nsr.seismic.derivation.municipality' : 'loads.nsr.seismic.derivation.hazard', {
    place: place ? `${place.name} (${place.department}, ${place.code})` : '', aa, av, zone: msg(`loads.nsr.seismic.zone.${spec.zone}`),
  }));
  sink.derivation.push(msg('loads.nsr.seismic.derivation.spectrum', {
    soil, fa: round(spec.fa, 3), fv: round(spec.fv, 3), group, i: spec.i, tc: round(spec.tc, 3), tl: round(spec.tl, 2), plateau: round(2.5 * aa * spec.fa * spec.i, 4),
  }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const share = nsrStorage().has(input.occupancyKey) ? STORAGE_SHARE : 0;
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey ? (nsrStorage().has(roofKey) ? STORAGE_SHARE : 0) : share;
  const weigh = familySeismicMass(input, levels, sink, -1);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, share, roofShare, 0, 0); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(NSR_A('A.4.3.1', 'masa total de la edificación'));
  sink.derivation.push(msg(share > 0 ? 'loads.nsr.seismic.derivation.massStorage' : 'loads.nsr.seismic.derivation.mass', { share, w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.nsr.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const hn = Math.max(...elevated.map((x) => x.l.elevation)) - base;
  for (const s of new Set([sysX, sysY])) {
    const why = systemRefusal(s, spec.zone, group, hn, elevated.length);
    if (why) {
      const limit = s[spec.zone];
      return block(`loads.nsr.seismic.blocked.limited.${why}`, {
        system: msg(`loads.nsr.seismic.system.${s.key}`), zone: msg(`loads.nsr.seismic.zone.${spec.zone}`), hn: round(hn, 1), max: typeof limit === 'number' ? limit : '', storeys: elevated.length, maxStoreys: s.highStoreys ?? '',
      });
    }
  }
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  if (given.structure === undefined) sink.assumptions.push(msg('loads.nsr.seismic.assumption.structure'));
  const { ct, alpha } = PERIOD[structure];
  const ta = ct * hn ** alpha, cap = cu(spec);
  const t = given.tp !== undefined && given.tp > 0 ? Math.min(given.tp, cap * ta) : ta;
  sink.refs.push(NSR_A('A.4.2', 'período fundamental'), NSR_A('A.4.3', 'fuerzas sísmicas horizontales equivalentes'), NSR_A('A.3.3.3', 'coeficiente R'), NSR_B('B.2.4.2.1', 'E = Fs/R'));
  sink.derivation.push(msg(given.tp !== undefined && given.tp > 0 ? 'loads.nsr.seismic.derivation.periodGiven' : 'loads.nsr.seismic.derivation.period', {
    ct, alpha, hn: round(hn, 2), ta: round(ta, 3), tp: round(given.tp ?? 0, 3), t: round(t, 3), cu: round(cap, 3),
  }));
  const saT = sa(spec, t), k = distributionK(t), phi = phiA * phiP * phiR;
  const vs = saT * W;
  const levelsHW = elevated.map((x) => ({ h: x.l.elevation - base, w: x.w }));
  const byAxis: NsrDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const s: SystemRow = axis === 'x' ? sysX : sysY;
    const r = phi * s.r0;
    const forces = storeyForces(levelsHW, vs / r, k);
    byAxis[axis] = { t, ta, r, sa: saT, k, vs, e: vs / r, forces };
    sink.derivation.push(msg('loads.nsr.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.nsr.seismic.system.${s.key}`), table: s.table, r0: s.r0, phiA, phiP, phiR, r: round(r, 3),
      sa: round(saT, 4), w: round(W, 1), vs: round(vs, 1), e: round(vs / r, 1), k: round(k, 3),
    }));
    elevated.forEach((x, j) => sink.derivation.push(msg('loads.nsr.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(x.l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(NSR_A('A.3.6.7.1', 'torsión accidental'));
  sink.derivation.push(msg('loads.nsr.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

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
  if (spec.zone !== 'low') { sink.refs.push(NSR_A('A.3.6.3', 'efectos ortogonales')); sink.unsupportedKeys.push(msg('loads.nsr.seismic.note.orthogonal')); }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.nsr.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.nsr.seismic.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.e);
  const nsr: NsrDetail = { spectrum: spec, hn, phi, byAxis };
  const detail: NsrPlanDetail = { source: 'manual', stories: [], c: main.e / W, t: main.t, ta: main.ta, r: main.r, nsr };
  out.seismicWeight = derived(W, [NSR_A('A.4.3.1')], 'kN');
  out.baseShear = derived(main.e, [NSR_A('A.4.3.1'), NSR_B('B.2.4.2.1')], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** A.4.3.1: the live load enters the seismic mass only in storage, at 25 %. */
export const nsrLiveInMass = (occupancy: string): number => (nsrStorage().has(occupancy) ? STORAGE_SHARE : 0);
