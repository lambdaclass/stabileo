import { describe, expect, it } from 'vitest';
import { displayWidth } from '../../../../lib/i18n/__tests__/display-width';
import { STUDIO_IDS, studioTitles } from '../titles';

describe('titles of the studios', () => {
  it.each(Object.keys(studioTitles))('%s: each one has its own title and a description that fills a search result', (locale) => {
    const said = studioTitles[locale], subtitles = STUDIO_IDS.map(id => said[`tools.${id}.subtitle`]);
    for (const [k, text] of subtitles.entries()) {
      expect(displayWidth(text), `${STUDIO_IDS[k]}: ${text}`).toBeGreaterThanOrEqual(90);
      expect(displayWidth(text), `${STUDIO_IDS[k]}: ${text}`).toBeLessThanOrEqual(200);
    }
    for (const id of STUDIO_IDS) {
      const title = `${said[`tools.${id}`]}: ${said[`tools.${id}.case`]} — Stabileo`;
      expect(displayWidth(title), title).toBeGreaterThanOrEqual(25);
      expect(displayWidth(title), title).toBeLessThanOrEqual(120);
    }
    expect(new Set(subtitles).size).toBe(STUDIO_IDS.length);
    expect(new Set(STUDIO_IDS.map(id => said[`tools.${id}`])).size).toBe(STUDIO_IDS.length);
    if (locale !== 'en') for (const id of STUDIO_IDS) for (const key of ['', '.subtitle', '.case']) expect(said[`tools.${id}${key}`], id).not.toBe(studioTitles.en[`tools.${id}${key}`]);
  });
});
