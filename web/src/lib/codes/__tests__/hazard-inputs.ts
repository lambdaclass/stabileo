import fc from 'fast-check';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { LoadFamilyChoice } from '../families/stacks';

type CodeInputs = NonNullable<LoadPlanInput['codeInputs']>;
export interface Hazard { codeInputs: CodeInputs; wind: Partial<NonNullable<LoadPlanInput['wind']>>; seismic: Partial<NonNullable<LoadPlanInput['seismic']>> }

const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const of = <T>(...xs: readonly T[]) => fc.constantFrom(...xs);
const ci = (r: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<Hazard> => fc.record(r).map((codeInputs) => ({ codeInputs, wind: {}, seismic: {} }));

/** Site data each family accepts, one generator for wind and one for earthquake per code. */
export const HAZARD: Readonly<Record<LoadFamilyChoice, fc.Arbitrary<Hazard>>> = {
  cirsoc: fc.record({ v: num(35, 70), exposure: of('B' as const, 'C' as const, 'D' as const), zone: of(1 as const, 2 as const, 3 as const, 4 as const), site: of('SA', 'SB', 'SC', 'SD', 'SE'), group: of('Ao', 'A', 'B', 'C') }).map((h) => ({
    codeInputs: {}, wind: { basicSpeed: h.v, exposure: h.exposure },
    seismic: { code: { zone: h.zone, site: h.site, group: h.group, systemKey: 'rc_frame_full_ductility', periodSystem: 'concreteMomentFrame', regularity: 'regular', occupancy: 'reduced' } as never },
  })),
  eurocode: ci({ 'en1991-1-4': fc.record({ vb0: num(20, 40), terrain: of('0', 'I', 'II', 'III', 'IV') }), 'en1998-1': fc.record({ agR: num(0.03, 0.4), groundType: of('A', 'B', 'C', 'D', 'E'), q: num(1.5, 5) }) }),
  uk: ci({ 'en1991-1-4-uk': fc.record({ vbMap: num(21, 31), altitude: num(0, 300), terrain: of('0', 'II', 'III') }) }),
  us: ci({ 'asce7-22-wind': fc.record({ V: num(40, 80), exposure: of('B', 'C', 'D') }), 'asce7-22-seismic': fc.record({ sds: num(0.1, 1.5), sd1: num(0.05, 0.9), s1: num(0.04, 0.5), tl: of(4, 8, 12), systemKey: fc.constant('steelSMF'), periodKey: fc.constant('steelMRF') }) }),
  turkey: ci({ tbdy2018: fc.record({ ss: num(0.2, 2), s1: num(0.05, 0.6), soil: of('ZA', 'ZB', 'ZC', 'ZD'), bks: of(1, 2, 3), system: fc.constant('A11'), tp: num(0.1, 2) }) }),
  ecuador: ci({ 'nec15-wind': fc.record({ speed: num(21, 45), exposure: of('A', 'B', 'C') }), 'nec15-seismic': fc.record({ zone: of('I', 'II', 'III', 'IV', 'V', 'VI'), region: of('coast', 'sierra', 'east'), soil: of('A', 'B', 'C', 'D', 'E') }) }),
  brazil: ci({ 'nbr6123-wind': fc.record({ v0: num(30, 50), category: of('I', 'II', 'III', 'IV', 'V') }), 'nbr15421-seismic': fc.record({ ag: num(0.03, 0.15), site: of('A', 'B', 'C', 'D', 'E') }) }),
  mexico: ci({ 'ntc23-wind': fc.record({ vr: num(28, 45), roughness: of('R1', 'R2', 'R3', 'R4') }), 'ntc23-seismic': fc.record({ zone: fc.constant('B'), a0: num(0.1, 0.3), c: num(0.35, 1), ta: num(0.2, 0.8), tb: num(1, 2), k: num(0.4, 1), q: of(2, 3, 4) }) }),
  india: ci({ 'is875-3-wind': fc.record({ zone: of(33, 39, 44, 47, 50, 55), terrain: of(1, 2, 3, 4) }), 'is1893-seismic': fc.record({ seismicZone: of('II', 'III', 'IV', 'V'), soil: of('I', 'II', 'III'), importance: of('critical', 'crowded', 'other') }) }),
  colombia: ci({ 'nsr10-wind': fc.record({ region: of(1, 2, 3, 4, 5), exposure: of('B', 'C', 'D') }), 'nsr10-seismic': fc.record({ aa: num(0.05, 0.5), av: num(0.05, 0.5), soil: of('A', 'B', 'C', 'D', 'E') }) }),
  peru: ci({ 'e020-wind': fc.record({ speedKmh: num(75, 130) }), 'e030-seismic': fc.record({ zone: of(1, 2, 3, 4), soil: of('S0', 'S1', 'S2', 'S3') }) }),
  bangladesh: ci({ 'bnbc2020-wind': fc.record({ V: num(40, 80), exposure: of('A', 'B', 'C') }), 'bnbc2020-seismic': fc.record({ bnbcZone: of(1, 2, 3, 4), site: of('SA', 'SB', 'SC', 'SD', 'SE') }) }),
  pakistan: ci({ 'bcp2021-wind': fc.record({ speedRegion: of('interior', 'coast'), exposure: of('B', 'C', 'D') }), 'bcp2021-seismic': fc.record({ ss: num(0.1, 2), s1: num(0.04, 0.7), siteClass: of('A', 'B', 'C', 'D') }) }),
  chile: ci({ 'nch432-wind': fc.record({ latitudeS: num(18, 55), altitudeM: num(0, 1500), exposure: of('B', 'C', 'D'), caseSet: fc.constant('case1') }), 'nch433-seismic': fc.record({ comuna: fc.constant('Metropolitana de Santiago/Santiago'), site: of('A', 'B', 'C', 'D', 'E'), tx: num(0.1, 2), ty: num(0.1, 2) }) }),
  bolivia: ci({ 'nb1225003-wind': fc.record({ windCity: of('Cochabamba', 'La Paz', 'Sucre'), exposure: of('B', 'C', 'D'), caseSet: fc.constant('case1') }), 'nbds2023-seismic': fc.record({ nbdsTown: fc.constant('Cochabamba/Cochabamba'), soil: of('S0', 'S1', 'S2', 'S3', 'S4') }) }),
  vietnam: ci({ 'tcvn2737-wind': fc.record({ w0: num(0.55, 1.85) }), 'tcvn9386-seismic': fc.record({ agR: num(0.02, 0.2), groundType: of('A', 'B', 'C', 'D', 'E'), q: num(1.5, 4), combine30: fc.constant(false) }) }),
  indonesia: ci({ 'sni1727-wind': fc.record({ V: num(30, 60), exposure: of('B', 'C', 'D') }), 'sni1726-seismic': fc.record({ ss: num(0.1, 1.5), s1: num(0.05, 0.6), siteClass: of('A', 'C', 'D') }) }),
};
