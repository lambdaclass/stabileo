import { msg } from '../message';
import type { LoadCombinationSpec } from '../cirsoc101/combinations';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import { STORAGE_SHARE, planSeismic716, vertical716, type SeismicCode716 } from '../asce7-16/seismic';
import { PK_ADAPTER, RISK_CATEGORIES, SEISMIC_DEFAULTS, codeInput, riskOf, type PkBasisInput, type PkSeismicInput } from './inputs';
import { pkStorage } from './bcp-loads';
import { pkSpectrum, siteSpecificException } from './bcp-spectrum';
import { A716, BCP } from './refs';

/** ASCE 7-16 Section 12.4.2.2: Ev may be zero where SDS is 0.125 or less. */
export const EV_SDS_LIMIT = 0.125;

/** ASCE 7-16 Section 12.7.2: 25 % of the floor live load in areas used for storage. */
export const pkLiveInMass = (occupancy: string): number => (pkStorage().has(occupancy) ? STORAGE_SHARE : 0);

const PK: SeismicCode716<PkSeismicInput> = {
  prefix: 'loads.pk', adapterId: PK_ADAPTER.seismic, defaults: SEISMIC_DEFAULTS,
  riskOf: (input) => riskOf(input),
  invalidBasis: (input) => invalidField(codeInput<PkBasisInput>(input, PK_ADAPTER.basis), { riskCategory: [...RISK_CATEGORIES] }),
  spectrum: (ci, site) => {
    const sp = pkSpectrum(site, ci.ss, ci.s1, ci.siteClass === undefined);
    if (sp === 'siteResponse') return sp;
    return {
      ...sp, derivation: sp.faFromC ? 'loads.pk.seismic.derivation.siteFaC' : 'loads.pk.seismic.derivation.site',
      assumptions: ci.siteClass === undefined ? [msg('loads.pk.seismic.assumption.site')] : [],
    };
  },
  exception: siteSpecificException,
  evIsZero: (d) => d.sds <= EV_SDS_LIMIT,
  liveInMass: pkLiveInMass,
  notes: ['provisions2007'],
  refs: {
    site: [
      BCP('1613.2.1', 'mapped acceleration parameters'), BCP('Table 1613.2.3(1)', 'site coefficient Fa'), BCP('Table 1613.2.3(2)', 'site coefficient Fv'),
      BCP('1613.2.4', 'design spectral acceleration parameters'), BCP('1613.2.5', 'seismic design category'),
      A716('Table 1.5-2', 'importance factors'), A716('Table 12.2-1', 'seismic force-resisting systems'), A716('12.3.4', 'redundancy'),
    ],
    w: A716('12.7.2', 'effective seismic weight'), ta: A716('12.8-7', 'approximate fundamental period'), ct: A716('Table 12.8-2', 'period parameters Ct and x'),
    cs: A716('12.8.1.1', 'seismic response coefficient'), fx: A716('12.8.3', 'vertical distribution'), siteSpecific: A716('11.4.8', 'site-specific ground motion procedures'),
    torsion: A716('12.8.4.2', 'accidental torsion'), direction: A716('12.5', 'direction of loading'), ev: A716('12.4.2.2', 'vertical seismic load effect'), v: A716('12.8.1'),
  },
};

export const planPkSeismic = (input: LoadPlanInput, levels: LevelMass[], sink: PlanSink) => planSeismic716(PK, input, levels, sink);
export const pkVertical = (combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink) => vertical716(PK, combinations, detail, sink);
