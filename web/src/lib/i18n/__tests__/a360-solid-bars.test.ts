import { describe, it, expect } from 'vitest';
import { withA360 } from '../locales/steel/a360';

describe('the working of a solid round bar\'s bending', () => {
  it('writes the cap the check used, 1,5·Fy·S under CIRSOC 301 (F.11.1) and 1,6·Fy·S under AISC 360-22 (F11-2), in every language', () => {
    for (const lang of ['es', 'en', 'pt', 'de', 'fr', 'it', 'tr', 'hu', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const) {
      const dict = withA360({}, lang);
      for (const ns of ['c301', 'a360']) {
        const line = dict[`${ns}.f.roundBar`]!;
        expect(line, `${lang} ${ns}`).toContain('{cap}');
        expect(line, `${lang} ${ns}`).not.toMatch(/1[.,]5·Fy·S/);
      }
    }
  });
});
