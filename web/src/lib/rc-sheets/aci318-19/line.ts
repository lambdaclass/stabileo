import { CIRSOC_LINE, type LineCode } from '../beam-line';
import { aciHook } from './hook';

/** The provisions CIRSOC 201-2025 adopts with ACI's numbering, and ACI's own hooks (§25.4.3). */
export const ACI318_19_LINE: LineCode = {
  ...CIRSOC_LINE,
  hooked: (c, dia) => aciHook(c.mat, dia),
  hookedAt: (c, dia, site) => aciHook(c.mat, dia, site),
  flatHooked: (c, k) => aciHook(c.mat, k.dia, { pitch: k.pitch, side: k.pitch }),
};
