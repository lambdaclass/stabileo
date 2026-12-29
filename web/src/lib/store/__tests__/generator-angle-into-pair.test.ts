import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { deserializeProject, serializeProject } from '../file';
import { initSolver } from '../../engine/wasm-solver';
import { angleSection } from '../../engine/steel/angle-section';
import { sectionStressModel } from '../../engine/member-stresses';
import { toSectionFields } from '../../section/section-choice';
import { withItsProfiles } from '../../section/migration';
import { pairOf } from '../../steel-sheets/built-up';
import { catalogueProfileOf, writeProfile } from '../steel-optimise.svelte';
import { profileByName } from '../../data/steel-profiles';
import type { Section } from '../model.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); modelStore.clear(); uiStore.analysisMode = 'pro'; });

const PAIR = { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 };
/** A bar with one angle, as a generator writes it. */
function generated() {
  const id = modelStore.addSection(toSectionFields({ kind: 'standard', spec: { profileName: 'L 76x76x9.5', arrangement: 'single', gapMm: 0, rotationDeg: 0 } }, 0) as never);
  const bar = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(3, 0, 0), 'truss');
  modelStore.updateElementSection(bar, id);
  return { bar, of: () => modelStore.sections.get(modelStore.elements.get(bar)!.sectionId)! as Section };
}

describe('a generator’s angle the steel sheets change for a pair', () => {
  it('says it is the pair, is checked as one, and is read as one', () => {
    const { bar, of } = generated();
    expect(of().composition).toMatchObject({ arrangement: 'single' });
    writeProfile(of().id, [bar], pairOf('L 102x102x12.7', 10)!, true);
    expect(of().composition).toEqual(PAIR);
    expect(angleSection(of() as never)).toMatchObject({ kind: 'angle', shape: '2L', angle: { gap: 0.01, backToBack: 'long' } });
    expect(sectionStressModel(of())!.basis).toBe('geometry');
  });

  it('undone it is the angle again, redone the pair, and a saved project keeps it', () => {
    const { bar, of } = generated();
    const before = JSON.stringify(of().composition);
    writeProfile(of().id, [bar], pairOf('L 102x102x12.7', 10)!, true);
    historyStore.undo();
    expect(JSON.stringify(of().composition)).toBe(before);
    expect(of().shape).toBe('L');
    historyStore.redo();
    expect(of().composition).toEqual(PAIR);
    deserializeProject(serializeProject());
    expect(of().composition).toEqual(PAIR);
  });

  it('changed for another single angle it stays one profile, by its new name', () => {
    const { bar, of } = generated();
    writeProfile(of().id, [bar], profileByName('L 102x102x12.7')!, true);
    expect(of().composition).toMatchObject({ profileName: 'L 102x102x12.7', arrangement: 'single' });
    expect(catalogueProfileOf(of())?.name).toBe('L 102x102x12.7');
  });
});

describe('a project saved with the pair marked as one profile', () => {
  const marked = (over: object = {}): Section => {
    const { composition: _c, ...fields } = toSectionFields({ kind: 'standard', spec: { ...PAIR, rotationDeg: 0 } as never }, 0)!;
    return { id: 1, ...fields, composition: { profileName: fields.name!, arrangement: 'single', gapMm: 0 }, ...over } as Section;
  };

  it('is given its two angles back, and nothing else of it changes', () => {
    const saved = marked();
    expect(angleSection(saved as never).kind).toBe('none');
    const { composition, ...rest } = withItsProfiles(saved);
    const { composition: _c, ...own } = saved;
    expect(composition).toEqual(PAIR);
    expect(rest).toEqual(own);
  });

  it.each([
    ['another area', { a: 0.004 }],
    ['a name that is not a pair’s', { composition: { profileName: 'L 102x102x12.7', arrangement: 'single', gapMm: 0 } }],
    ['a profile the catalogue does not have', { composition: { profileName: '2x L nowhere ][ (h=10mm)', arrangement: 'single', gapMm: 0 } }],
  ])('is left as it is with %s', (_what, over) => {
    const saved = marked(over);
    expect(withItsProfiles(saved)).toBe(saved);
  });
});
