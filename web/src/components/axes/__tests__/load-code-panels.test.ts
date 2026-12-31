/** Every wind and seismic panel offers its two directions, on the project's own axes. */
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import { axesStore } from '../../../lib/axes/axes.svelte';
import { allChoices } from '../../../lib/axes/frame';
import { axisName } from '../../../lib/axes/display';

const PANELS = Object.entries(import.meta.glob('../../pro/load-codes/*/*{Seismic,Wind}Input.svelte', { eager: true, import: 'default' }) as Record<string, Component<Record<string, unknown>>>)
  .map(([path, panel]) => [path.split('/').slice(-2).join('/'), panel] as const);
const body = (panel: Component<Record<string, unknown>>) => render(panel, { props: { value: {}, onchange: () => {}, codeInputs: {}, basis: {} } as never }).body;
const directions = (html: string) => Object.fromEntries([...html.matchAll(/data-testid="[\w-]*?(?:dir-?)?(x|y)"[^>]*\/?>(?:<!--[^>]*-->)*\s*(±?)\s*(?:<!--[^>]*-->)*([XYZ])/g)].map((m) => [m[1], m[3]]));

afterEach(() => axesStore.reset());

describe('the panels of the load codes', () => {
  it('are all here', () => expect(PANELS.length).toBeGreaterThanOrEqual(26));

  it.each(PANELS)('%s is drawn, with its directions on the axes chosen', (_name, panel) => {
    axesStore.reset();
    const plain = body(panel);
    expect(plain.length).toBeGreaterThan(400);
    const said = directions(plain);
    expect(said).toEqual({ x: 'X', y: 'Y' });
    for (const c of allChoices()) {
      axesStore.choice = c;
      expect(directions(body(panel)), JSON.stringify(c)).toEqual({ x: axisName(0), y: axisName(1) });
    }
  });
});
