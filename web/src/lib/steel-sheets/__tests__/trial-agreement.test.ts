import { describe, it, expect, beforeAll } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { solveForDesign } from '../../store/design-resize';
import { buildSheet } from '../sheet';
import { checkerFor } from '../checkers';
import { familyByWeight } from '../../engine/steel/profile-optimise';

describe('a trial reads a profile as the sheet does', () => {
  beforeAll(async () => {
    await initSolver();
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    expect(solveForDesign()).toBe(true);
  }, 60_000);

  for (const code of ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1'] as const) {
    it(`${code}: every piece of the gallery shed, tried with its own profile, gives the sheet's ratio and verdict`, { timeout: 60_000 }, () => {
      const sheet = buildSheet(code);
      const read = sheet.pieces.filter((p) => p.profile && p.ratio !== null);
      expect(read.length).toBeGreaterThan(10);
      for (const p of read) {
        const t = checkerFor(code).trial(p.elementIds, p.profile!);
        expect(t, p.key).not.toBeNull();
        expect(t!.ratio, p.key).toBeCloseTo(p.ratio!, 9);
        expect(t!.verdict, p.key).toBe(p.verdict);
      }
    });
  }
  it('a profile turned in its section is tried turned, as the sheet reads it', { timeout: 60_000 }, () => {
    const sheet = buildSheet('cirsoc301-2018');
    const p = sheet.pieces.find((x) => x.profile && x.role === 'column' && x.ratio !== null)!;
    const sid = modelStore.elements.get(p.elementIds[0]!)!.sectionId;
    const { id: _id, ...own } = modelStore.sections.get(sid)!;
    const turnedId = modelStore.addSection({ ...own, rotation: (own.rotation ?? 0) + 90 } as never);
    for (const id of p.elementIds) modelStore.updateElementSection(id, turnedId);
    try {
      expect(solveForDesign()).toBe(true);
      const turned = buildSheet('cirsoc301-2018').pieces.find((x) => x.key === p.key)!;
      expect(turned.ratio).not.toBeCloseTo(p.ratio!, 3);
      expect(checkerFor('cirsoc301-2018').trial(turned.elementIds, turned.profile!)!.ratio).toBeCloseTo(turned.ratio!, 9);
      const ipe = familyByWeight('IPE');
      const other = ipe[ipe.findIndex((x) => x.name === turned.profile!.name) + 1]!;
      const upright = checkerFor('cirsoc301-2018').trial(turned.elementIds, other)!.ratio;
      expect(upright).toBeGreaterThan(turned.ratio! * 0.5);
    } finally {
      for (const id of p.elementIds) modelStore.updateElementSection(id, sid);
    }
  });

});
