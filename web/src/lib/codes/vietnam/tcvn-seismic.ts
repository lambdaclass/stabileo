import { msg, round, type EngineMessage } from '../message';
import type { LoadCombinationSpec } from '../cirsoc101/combinations';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { SEISMIC_ADAPTER, type EcSeismicInput, type ImportanceClass, type Occupancy } from '../eurocode/inputs';
import { GAMMA_I, ecVertical, planEcSeismic, type Ec8Country } from '../eurocode/seismic';
import { invalidField } from '../families/code-input-guard';
import { GROUND_TYPES, IMPORTANCE_OF, PERIOD_SYSTEMS, SEISMIC_DEFAULTS, VN_ADAPTER, basisOf, codeInput, type VnSeismicInput } from './inputs';
import { seismicPlaceOf } from './places';
import { PSI2 } from './tcvn-combinations';
import { areaOf } from './tcvn-loads';
import { QCVN02, TCVN9386 } from './refs';

/** 3.2.1(4) and (5): ag from which the code asks for simplified rules, and for none, g. */
export const LOW_SEISMICITY = 0.08;
export const VERY_LOW_SEISMICITY = 0.04;

/** ψE = φ ψ2, eq. (4.2) with Table 4.2. */
export function vnPsiE(occupancyKey: string, top: boolean, occupancy: Occupancy): number {
  const area = areaOf(occupancyKey);
  if (!area) return 0;
  const phi = area !== 'A' && area !== 'B' && area !== 'C' ? 1 : top ? 1 : occupancy === 'correlated' ? 0.8 : 0.5;
  return phi * PSI2[area];
}

const COUNTRY: Ec8Country = { cite: TCVN9386, psi2: TCVN9386('Bảng 3.5', 'psi2'), psiE: vnPsiE };

/** The messages of the Eurocode 8 plan that name EN 1998-1, in the words of the Vietnamese code, whose clauses keep its numbers. */
export const VN_MESSAGES: Readonly<Record<string, string>> = {
  'loads.ec.blocked.agR': 'loads.vn.seismic.blocked.agR',
  'loads.ec.blocked.groundType': 'loads.vn.seismic.blocked.groundType',
  'loads.ec.blocked.lateralForceMethod': 'loads.vn.seismic.blocked.lateralForceMethod',
  'loads.ec.blocked.q': 'loads.vn.seismic.blocked.q',
  'loads.ec.seismic.baseShear': 'loads.vn.seismic.baseShear',
  'loads.ec.seismic.cases': 'loads.vn.seismic.cases',
  'loads.ec.seismic.cases30': 'loads.vn.seismic.cases30',
  'loads.ec.seismic.level': 'loads.vn.seismic.level',
  'loads.ec.seismic.levelRoof': 'loads.vn.seismic.levelRoof',
  'loads.ec.seismic.period': 'loads.vn.seismic.period',
  'loads.ec.seismic.regularAssumed': 'loads.vn.seismic.regularAssumed',
  'loads.ec.seismic.spectrum': 'loads.vn.seismic.spectrum',
  'loads.ec.seismic.verticalOn': 'loads.vn.seismic.verticalOn',
  'loads.ec.seismic.verticalOff': 'loads.vn.seismic.verticalOff',
  'loads.ec.seismic.verticalBelow': 'loads.vn.seismic.verticalBelow',
};
function rename(...lists: EngineMessage[][]): void {
  for (const list of lists) list.forEach((m, i) => { const key = VN_MESSAGES[m.key]; if (key) list[i] = { ...m, key }; });
}

export const importanceClass = (ci: VnSeismicInput, input?: Pick<LoadPlanInput, 'codeInputs'>): ImportanceClass => ci.importance ?? IMPORTANCE_OF[basisOf(input).consequence];

/** The site of the district where one is named, and the values typed otherwise. */
export function seismicSite(ci: VnSeismicInput): { agR?: number; spectrumType: 1 | 2 } {
  const place = seismicPlaceOf(ci.seismicPlace);
  if (place) return { agR: place.agR, spectrumType: place.spectrumType };
  return { ...(ci.agR !== undefined && ci.agR > 0 ? { agR: ci.agR } : {}), spectrumType: ci.spectrumType ?? SEISMIC_DEFAULTS.spectrumType };
}

export function europeanInput(ci: VnSeismicInput, input?: Pick<LoadPlanInput, 'codeInputs'>): EcSeismicInput {
  const { seismicPlace: _place, ...rest } = ci;
  return { ...rest, periodSystem: ci.periodSystem ?? SEISMIC_DEFAULTS.periodSystem, importance: importanceClass(ci, input), ...seismicSite(ci) };
}

export function seismicInputRefusal(ci: VnSeismicInput): EngineMessage | null {
  return invalidField(ci, {
    seismicPlace: (v) => typeof v === 'string' && seismicPlaceOf(v) !== undefined, spectrumType: [1, 2], groundType: GROUND_TYPES, importance: ['I', 'II', 'III', 'IV'],
    periodSystem: PERIOD_SYSTEMS, occupancy: ['correlated', 'independent'],
  });
}

export function planVnSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): ReturnType<typeof planEcSeismic> {
  const ci = codeInput<VnSeismicInput>(input, VN_ADAPTER.seismic);
  const refusal = seismicInputRefusal(ci);
  if (refusal) { sink.blockedKeys.push(refusal); return { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined }; }
  const european = europeanInput(ci, input), place = seismicPlaceOf(ci.seismicPlace);
  if (place) {
    sink.refs.push(QCVN02('Bảng 6.1', 'đỉnh gia tốc nền tham chiếu'), TCVN9386('Phụ lục E', 'dạng phổ theo địa danh'));
    sink.derivation.push(msg('loads.vn.seismic.place', { district: place.district, province: place.province, agr: place.agR, type: place.spectrumType }));
  }
  const plan = planEcSeismic({ ...input, codeInputs: { ...input.codeInputs, [SEISMIC_ADAPTER]: european } }, levels, sink, COUNTRY);
  rename(sink.derivation, sink.assumptions, sink.unsupportedKeys, sink.blockedKeys);
  if (plan.baseShear) {
    const ag = GAMMA_I[european.importance!] * european.agR!;
    if (ag <= VERY_LOW_SEISMICITY + 1e-9) sink.assumptions.push(msg('loads.vn.seismic.veryLow', { ag: round(ag, 3), limit: VERY_LOW_SEISMICITY }));
    else if (ag <= LOW_SEISMICITY + 1e-9) sink.assumptions.push(msg('loads.vn.seismic.low', { ag: round(ag, 3), limit: LOW_SEISMICITY }));
  }
  return plan;
}

export function vnVertical(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[] {
  return ecVertical(combinations, detail, sink, TCVN9386);
}
