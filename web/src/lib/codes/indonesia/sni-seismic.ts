import { msg } from '../message';
import type { LoadCombinationSpec } from '../cirsoc101/combinations';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import { STORAGE_SHARE, planSeismic716, vertical716, type SeismicCode716 } from '../asce7-16/seismic';
import { ID_ADAPTER, RISK_CATEGORIES, SEISMIC_DEFAULTS, codeInput, riskOf, type IdBasisInput, type IdSeismicInput } from './inputs';
import { idStorage } from './sni-loads';
import { idSpectrum } from './sni-spectrum';
import { SNI1726 } from './refs';

/** Tabel 12 prints ASCE's 160, 100 and 35 ft as 48, 30 and 10 m. */
const HEIGHT_M: Readonly<Record<number, number>> = { 160: 48, 100: 30, 35: 10 };
export const heightLimitM = (ft: number): number => HEIGHT_M[ft] ?? 0;

/** 7.7.2: 25 % of the floor live load in areas used for storage. */
export const idLiveInMass = (occupancy: string): number => (idStorage().has(occupancy) ? STORAGE_SHARE : 0);

const ID: SeismicCode716<IdSeismicInput> = {
  prefix: 'loads.id', adapterId: ID_ADAPTER.seismic, defaults: SEISMIC_DEFAULTS,
  riskOf: (input) => riskOf(input),
  invalidBasis: (input) => invalidField(codeInput<IdBasisInput>(input, ID_ADAPTER.basis), { riskCategory: [...RISK_CATEGORIES] }),
  spectrum: (ci) => {
    const sp = idSpectrum(ci.ss, ci.s1, ci);
    if (sp === 'siteResponse') return sp;
    const rock = ci.siteClass === 'B' && !ci.rockMeasured;
    return {
      ...sp, derivation: 'loads.id.seismic.derivation.site',
      assumptions: [...(ci.siteClass === undefined ? [msg('loads.id.seismic.assumption.site')] : []), ...(rock ? [msg('loads.id.seismic.assumption.rock')] : [])],
    };
  },
  // 6.9 asks for a site response only on SF, and for a ground motion study only with isolation or damping systems.
  exception: () => null,
  heightLimitM,
  evIsZero: (d) => d.sdc === 'A' || d.sdc === 'B',
  liveInMass: idLiveInMass,
  notes: [],
  refs: {
    site: [
      SNI1726('6.1.2', 'mapped acceleration parameters'), SNI1726('Tabel 6', 'site coefficient Fa'), SNI1726('Tabel 7', 'site coefficient Fv'),
      SNI1726('6.3', 'design spectral acceleration parameters'), SNI1726('6.5', 'seismic design category'),
      SNI1726('Tabel 4', 'importance factors'), SNI1726('Tabel 12', 'seismic force-resisting systems'), SNI1726('7.3.4', 'redundancy'),
    ],
    w: SNI1726('7.7.2', 'effective seismic weight'), ta: SNI1726('7.8.2.1', 'approximate fundamental period'), ct: SNI1726('Tabel 18', 'period parameters Ct and x'),
    cs: SNI1726('7.8.1.1', 'seismic response coefficient'), fx: SNI1726('7.8.3', 'vertical distribution'), siteSpecific: SNI1726('6.9', 'site-specific ground motion procedures'),
    torsion: SNI1726('7.8.4.2', 'accidental torsion'), direction: SNI1726('7.5', 'direction of loading'), ev: SNI1726('7.4.2.2', 'vertical seismic load effect'), v: SNI1726('7.8.1', 'seismic base shear'),
  },
};

export const planIdSeismic = (input: LoadPlanInput, levels: LevelMass[], sink: PlanSink) => planSeismic716(ID, input, levels, sink);
export const idVertical = (combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink) => vertical716(ID, combinations, detail, sink);
