import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import AxesPicker from '../AxesPicker.svelte';
import { axesStore } from '../../../lib/axes/axes.svelte';
import { allChoices, DEFAULT_AXES, makeFrame, planeSigns } from '../../../lib/axes/frame';
import { axesInWords } from '../../../lib/axes/in-words';
import { newProjects } from '../../../lib/store/new-projects.svelte';
import { projectSetup } from '../../../lib/store/project-setup.svelte';
import { t } from '../../../lib/i18n';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  axesStore.pickerOpen = true;
});
afterEach(() => { vi.unstubAllGlobals(); projectSetup.startNew(); axesStore.reset(); axesStore.pickerOpen = false; });

const page = () => render(AxesPicker).body;

it('offers the axes to new projects, and a new project starts with them once they are taken', () => {
  for (const c of allChoices()) {
    newProjects.set({ axes: undefined });
    projectSetup.startNew();
    expect(axesStore.choice).toEqual(DEFAULT_AXES);
    expect(page()).toContain('axes-new-same');

    axesStore.choice = c;
    const own = JSON.stringify(c) === JSON.stringify(DEFAULT_AXES);
    expect(page().includes('axes-new-use'), JSON.stringify(c)).toBe(!own);
    projectSetup.startNew();
    expect(axesStore.choice, 'one project\'s axes are not another\'s').toEqual(DEFAULT_AXES);

    newProjects.set({ axes: { ...c } });
    expect(page()).toContain(axesInWords(c));
    projectSetup.startNew();
    expect(axesStore.choice).toEqual(c);
    expect(page()).toContain('axes-new-same');
  }
});

it('says the axes belong to the project, and which way each one points in the plane', () => {
  for (const c of allChoices()) {
    axesStore.choice = c;
    const html = page(), p = planeSigns(makeFrame(c));
    expect(html).toContain(t('axes.note'));
    expect(html).toContain(t('axes.planeCaption').replace('{axis}', p.n));
    const summary = t('axes.summary').replace('{gravity}', `${c.up[0] === '+' ? '−' : '+'}${c.up[1]}`)
      .replace('{h}', `${p.sx < 0 ? '−' : ''}${p.h}`).replace('{v}', `${p.sz < 0 ? '−' : ''}${p.v}`);
    expect(html, JSON.stringify(c)).toContain(summary);
  }
});
