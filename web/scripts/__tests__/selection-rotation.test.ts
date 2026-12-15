import { afterAll, beforeAll, expect, it } from 'vitest';
import { createResponsiveFixtureRenderer } from '../responsive-fixture';

// The dev server and the browser start outside the test's own time, as in the other rendered checks. The page mounts
// the context menu with the application's stores and loads four whole dictionaries unbundled, so it gets a longer
// budget than a fixture of its own markup: on a busy CI worker it has needed more than the default 45 seconds.
let renderer: Awaited<ReturnType<typeof createResponsiveFixtureRenderer>>;
beforeAll(async () => { renderer = await createResponsiveFixtureRenderer(); }, 120_000);
afterAll(async () => { await renderer?.close(); });

it('known wrong result: #2595 — both ends complete each quarter turn in either handedness', async () => {
  const html = await renderer.render('selection-rotation', 900, 150_000);
  type Point = { x: number; y: number; z: number };
  type Turn = { locale: string; mode: string; hand: string; arrow: string; left: Point; right: Point; top: Point; bottom: Point };
  const turns: Turn[] = JSON.parse(html.match(/<pre id="checks">(.*?)<\/pre>/s)![1]);
  expect(turns).toHaveLength(64);
  for (const locale of ['en', 'zh', 'it', 'nl']) for (const mode of ['2d', '3d', 'pro', 'edu']) {
    for (const hand of ['leftHand', 'rightHand']) for (const arrow of ['↻', '↺']) {
      const turn = turns.find(t => t.locale === locale && t.mode === mode && t.hand === hand && t.arrow === arrow);
      expect(turn, [locale, mode, hand, arrow].join(' ')).toBeDefined();
      if (!turn) throw new Error('Missing rotation');
      expect((turn.left.x + turn.right.x) / 2).toBeCloseTo(4, 15);
      expect((turn.left.y + turn.right.y) / 2).toBeCloseTo(2, 15);
      const spatial = mode === '3d' || mode === 'pro';
      const y = arrow === '↻' ? -1 : 1;
      expect(turn.top).toEqual({ x: 4 - y, y: 2 - 2 * y, z: spatial ? 3 : 0 });
      expect(turn.bottom).toEqual({ x: 4 + y, y: 2 + 2 * y, z: spatial ? 4 : 0 });
      expect(turn.left.x).toBeCloseTo(4, 15);
      expect(turn.right.x).toBeCloseTo(4, 15);
      expect([turn.left.y, turn.left.z, turn.right.y, turn.right.z]).toEqual([2 - y, spatial ? 1 : 0, 2 + y, spatial ? 2 : 0]);
    }
  }
}, 180_000);
