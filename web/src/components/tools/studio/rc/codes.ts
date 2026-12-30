import { concreteClasses } from '../../../../lib/rc-sheets/concrete-classes';
import type { MemberCode } from '../../../../lib/rc-sheets/codes/members';
import { i18n, publicI18n } from '../../../../lib/i18n/store.svelte';
import { browserLanguages } from '../../../../lib/i18n/browser-languages';
import { countryOf } from '../../../../lib/i18n/user-country';

export type RcCode = MemberCode;

export type CodeData = {
  name: string;
  /** Concrete strength a new section starts with, MPa, and the reinforcing steels, the first by default. */
  fc: number;
  steels: readonly { name: string; fy: number }[];
  /** Factored gravity combinations as [dead, live]; the first governs whenever there is live load. */
  factors: readonly (readonly [number, number])[];
  /** Diameters sold for main bars and for stirrups, mm. */
  bars: readonly number[];
  ties: readonly number[];
  /** Clear cover to the stirrup, m, of a beam and a column indoors. */
  cover: readonly [beam: number, column: number];
};

const EUROPE = { bars: [10, 12, 14, 16, 20, 25, 28, 32], ties: [6, 8, 10, 12] } as const;

export const RC: Record<RcCode, CodeData> = {
  'cirsoc201-2025': { name: 'CIRSOC 201-2025', fc: 25, steels: [{ name: 'ADN 420', fy: 420 }, { name: 'ADN 500', fy: 500 }], factors: [[1.2, 1.6], [1.4, 0]], bars: [10, 12, 16, 20, 25, 32], ties: [6, 8, 10, 12], cover: [0.03, 0.03] },
  'aci318-19': { name: 'ACI 318-19', fc: 27.6, steels: [{ name: 'A615 Gr 420', fy: 420 }], factors: [[1.2, 1.6], [1.4, 0]], bars: [10, 12, 16, 20, 25, 32], ties: [10, 12], cover: [0.04, 0.04] },
  'en1992-1-1': { name: 'Eurocode 2', fc: 25, steels: [{ name: 'B500B', fy: 500 }], factors: [[1.35, 1.5]], ...EUROPE, cover: [0.03, 0.03] },
  'bs-en1992-1-1': { name: 'Eurocode 2 + UK NA', fc: 30, steels: [{ name: 'B500B', fy: 500 }], factors: [[1.35, 1.5]], bars: [10, 12, 16, 20, 25, 32], ties: [8, 10, 12], cover: [0.03, 0.03] },
  'ts500-2000': { name: 'TS 500', fc: 30, steels: [{ name: 'B420C', fy: 420 }, { name: 'B500C', fy: 500 }], factors: [[1.4, 1.6]], bars: [12, 14, 16, 18, 20, 22, 25, 28, 32], ties: [8, 10, 12], cover: [0.025, 0.025] },
  'is456-2000': { name: 'IS 456', fc: 25, steels: [{ name: 'Fe 500', fy: 500 }, { name: 'Fe 415', fy: 415 }], factors: [[1.5, 1.5]], bars: [10, 12, 16, 20, 25, 32], ties: [8, 10, 12], cover: [0.03, 0.04] },
  'nbr6118-2023': { name: 'NBR 6118', fc: 25, steels: [{ name: 'CA-50', fy: 500 }], factors: [[1.4, 1.4]], bars: [10, 12.5, 16, 20, 25, 32], ties: [6.3, 8, 10, 12.5], cover: [0.03, 0.03] },
  'tcvn5574-2018': { name: 'TCVN 5574', fc: 25, steels: [{ name: 'CB400-V', fy: 400 }, { name: 'CB500-V', fy: 500 }, { name: 'CB300-V', fy: 300 }], factors: [[1.3, 1.3]], bars: [10, 12, 14, 16, 18, 20, 22, 25, 28, 32], ties: [6, 8, 10, 12], cover: [0.025, 0.025] },
};

export const RC_CODES = Object.keys(RC) as RcCode[];

/** The strengths a small job is built with: the code's own classes up to 50 MPa. */
export const strengths = (code: RcCode) => concreteClasses(code).filter((c) => c.fc >= 16 && c.fc <= 50);

export const steelOf = (code: RcCode, fy: number) => RC[code].steels.find((s) => s.fy === fy) ?? RC[code].steels[0]!;

const OWN: Record<string, RcCode> = { AR: 'cirsoc201-2025', GB: 'bs-en1992-1-1', TR: 'ts500-2000', IN: 'is456-2000', BR: 'nbr6118-2023', VN: 'tcvn5574-2018' };
const EUROCODE = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SK', 'SI', 'ES', 'SE', 'CH', 'MK']);

/** The concrete code of the reader's country: its own, the Eurocode, or else ACI 318, on which most others are based. */
export const rcCodeOfCountry = (country: string): RcCode => OWN[country] ?? (EUROCODE.has(country) ? 'en1992-1-1' : 'aci318-19');

export const readerRcCode = (): RcCode => rcCodeOfCountry(countryOf(publicI18n.locale, i18n.chosenVariant, typeof navigator === 'undefined' ? [] : browserLanguages()));
