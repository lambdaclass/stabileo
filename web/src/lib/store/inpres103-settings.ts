import { DEFAULT_103, type Edition103, type Settings103 } from '../codes/inpres103/basis';
import { patchSeismic, seismicSettings } from './seismic-design.svelte';

export const patchInpres103 = (p: Partial<Settings103>): void => patchSeismic({ inpres103: { ...DEFAULT_103, ...seismicSettings().inpres103, ...p } });

/** The rules a CIRSOC 201 frame meets the earthquake by: an edition of INPRES-CIRSOC 103 Parte II, or chapter 18 of ACI 318. */
export const setSeismicBasis = (v: Edition103 | 'aci'): void => (v === 'aci' ? patchSeismic({ inpres103: undefined }) : patchInpres103({ edition: v }));
