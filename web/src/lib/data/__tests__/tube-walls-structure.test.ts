/**
 * A2 on an existing structure: the PRO example shed with its columns and braces given catalogue
 * tubes, checked by the steel sheet with the tubes' walls as tw/tf and without (main), member by
 * member; and a tube's outline as drawn from its section, with and without.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../pro-examples';
import { profileByName, profileToSectionFull } from '../steel-profiles';
import { solveForDesign } from '../../store/design-resize';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { sectionOutline } from '../../section/outline';

beforeAll(async () => { await initSolver(); });

async function sheetWith(walls: boolean) {
  uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); steelSheets.clear();
  await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
  const tube = (name: string) => {
    const full = profileToSectionFull(profileByName(name)!);
    const p = profileByName(name)!;
    return modelStore.addSection({ name, profileFamily: p.family, ...(walls ? full : { ...full, tw: undefined, tf: undefined }) } as never);
  };
  const column = tube('SHS 200x200x5'), brace = tube('CHS 88.9x4');
  for (const e of modelStore.elements.values()) {
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const vertical = Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
    if (vertical) modelStore.updateElementSection(e.id, column);
    else if (e.type === 'truss') modelStore.updateElementSection(e.id, brace);
  }
  expect(solveForDesign()).toBe(true);
  await steelSheets.verify();
  const sheet = steelSheets.sheet!;
  return new Map(sheet.groups.flatMap((g) => g.members.map((m) => [m.elementId, { verdict: m.verdict, ratio: m.ratio }] as const)));
}

describe('tube walls as tw and tf on an existing structure (A2)', () => {
  it('leave every member\'s steel-sheet verdict and ratio as main gives them', async () => {
    const after = await sheetWith(true), before = await sheetWith(false);
    expect(after.size).toBeGreaterThan(0);
    const changed = [...after].filter(([id, a]) => JSON.stringify(a) !== JSON.stringify(before.get(id)));
    expect(changed).toEqual([]);
  }, 300_000);

  it('draw a catalogue tube read from its section with the same outline: the drawing reads the wall from t', () => {
    const full = profileToSectionFull(profileByName('SHS 200x200x5')!);
    const withWalls = sectionOutline({ id: 1, name: 'SHS 200x200x5', ...full } as never);
    const without = sectionOutline({ id: 1, name: 'SHS 200x200x5', ...full, tw: undefined, tf: undefined } as never);
    expect(withWalls).toEqual(without);
  });
});
