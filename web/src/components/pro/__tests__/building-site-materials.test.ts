import { render } from 'svelte/server';
import { afterEach, describe, expect, it } from 'vitest';
import BuildingSite from '../building/BuildingSite.svelte';
import { modelStore } from '../../../lib/store';
import { setLocale } from '../../../lib/i18n/store.svelte';
import { seedProStarterLibrary } from '../../../lib/pro/pro-starter-library';

const select = (html: string, kind: string) => html.match(new RegExp(`<select[^>]*data-testid="building-material-${kind}"[^>]*>[\\s\\S]*?</select>`))?.[0] ?? '';

describe('the building materials of a model', () => {
  afterEach(() => { modelStore.clear(); setLocale('en'); });

  it('with only steel, opens every concrete list on its empty state and the way to add one', () => {
    setLocale('es');
    modelStore.clear();
    const column = select(render(BuildingSite).body, 'column');
    expect(column).not.toMatch(/<select[^>]*disabled/);
    expect(column).toContain('Sin hormigón en el modelo');
    expect(column).toContain('data-testid="building-material-new-column"');
    expect(column).toContain('Agregar material nuevo…');
  });

  it('with the starter library, lists its concrete before the way to add one', () => {
    modelStore.clear();
    seedProStarterLibrary();
    const beam = select(render(BuildingSite).body, 'beam');
    expect(beam).toContain('>H-30<');
    expect(beam.indexOf('H-30')).toBeLessThan(beam.indexOf('Add a new material…'));
    expect(beam).not.toContain('No concrete in the model');
  });
});
