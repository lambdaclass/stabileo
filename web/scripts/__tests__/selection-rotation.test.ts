import { expect, it } from 'vitest';
import { createResponsiveFixtureRenderer } from '../responsive-fixture';

it('known wrong result: #2595 — selection turns in the direction of the clicked arrow', async () => {
  const renderer = await createResponsiveFixtureRenderer();
  try {
    const html = await renderer.render('selection-rotation', 900);
    const turns = JSON.parse(html.match(/<pre id="checks">(.*?)<\/pre>/s)![1]);
    expect(turns).toHaveLength(24);
    for (const turn of turns) {
      expect.soft([turn.y, turn.z], JSON.stringify(turn)).toEqual([turn.arrow === '↻' ? -1 : 1, 0]);
    }
  } finally {
    await renderer.close();
  }
}, 60_000);

it.skip('known wrong result: #2595 — both ends complete each quarter turn in either handedness', async () => {
  const renderer = await createResponsiveFixtureRenderer();
  try {
    const html = await renderer.render('selection-rotation', 900);
    const turns = JSON.parse(html.match(/<pre id="checks">(.*?)<\/pre>/s)![1]);
    for (const locale of ['en', 'zh', 'it']) for (const mode of ['2d', '3d', 'pro', 'edu']) {
      for (const hand of ['leftHand', 'rightHand']) for (const arrow of ['↻', '↺']) {
        const turn = turns.find(t => t.locale === locale && t.mode === mode && t.hand === hand && t.arrow === arrow);
        expect(turn, [locale, mode, hand, arrow].join(' ')).toBeDefined();
        const y = arrow === '↻' ? -1 : 1;
        expect(turn.left.x).toBeCloseTo(0, 15);
        expect(turn.right.x).toBeCloseTo(0, 15);
        expect([turn.left.y, turn.left.z, turn.right.y, turn.right.z]).toEqual([-y, 0, y, 0]);
      }
    }
  } finally {
    await renderer.close();
  }
}, 60_000);
