/**
 * The gallery's Bombonera offers its fourth stand, and only it: the button is there while the model
 * open is the example as the gallery opened it, and the completed stadium is the example again,
 * symmetric across the pitch, with no boxes left.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BomboneraComplete from '../pro/BomboneraComplete.svelte';
import { setLocale } from '../../lib/i18n';
import { modelStore } from '../../lib/store/model.svelte';
import { uiStore } from '../../lib/store/ui.svelte';
import '../../lib/store';
import { initSolver } from '../../lib/engine/wasm-solver';
import { BOMBONERA_COMPLETE, PRO_EXAMPLES, completeBombonera } from '../../lib/data/pro-examples';
import { openedExample } from '../../lib/store/opened-example.svelte';

const text = (html: string) => html.replace(/<!--[^>]*-->/g, '').replace(/<[^>]+>/g, '').trim();
const open = (id: string) => PRO_EXAMPLES.find((e) => e.id === id)!.load();

beforeAll(async () => { await initSolver(); });
afterEach(() => { setLocale('en'); openedExample.set(null); });

describe('¡Completala!', () => {
  it('is offered on the Bombonera the gallery opened, and nowhere else', async () => {
    setLocale('es');
    uiStore.analysisMode = 'pro';
    await open('pro-rc-house');
    expect(openedExample.id).toBe('pro-rc-house');
    expect(text(render(BomboneraComplete).body)).toBe('');
    expect(uiStore.showLoads3D).toBe(true);
    await open('la-bombonera');
    expect(openedExample.id).toBe('la-bombonera');
    expect(uiStore.showLoads3D, 'its thousands of load arrows are not drawn as it opens').toBe(false);
    expect(text(render(BomboneraComplete).body)).toContain('¡Completala!');
    modelStore.clear();
    expect(openedExample.id).toBeNull();
    expect(text(render(BomboneraComplete).body)).toBe('');
  }, 300_000);

  it('opens the stadium with its fourth stand in place of the boxes, mirrored across the pitch', async () => {
    uiStore.analysisMode = 'pro';
    await completeBombonera();
    expect(openedExample.id).toBe(BOMBONERA_COMPLETE);
    expect(uiStore.showLoads3D).toBe(false);
    const at = (n: { x: number; y: number; z?: number }) => `${n.x.toFixed(4)},${n.y.toFixed(4)},${(n.z ?? 0).toFixed(4)}`;
    const where = new Set([...modelStore.nodes.values()].map(at));
    for (const n of modelStore.nodes.values()) expect(where.has(at({ ...n, y: -n.y }))).toBe(true);
    const boxes = [...modelStore.sections.values()].filter((sec) => /50×50|25×55/.test(sec.name)).map((sec) => sec.id);
    expect([...modelStore.elements.values()].filter((e) => boxes.includes(e.sectionId))).toEqual([]);
    expect(modelStore.model.loadCases.map((c) => c.type).sort()).toEqual(['D', 'L', 'W', 'W']);
    expect(text(render(BomboneraComplete).body)).toBe('');
  }, 300_000);
});
