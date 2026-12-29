import { beforeEach, describe, expect, it } from 'vitest';
import '../../../store/index';
import { modelStore } from '../../../store/model.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { caseNamed, comboNamed } from '../loads-named';

beforeEach(() => {
  uiStore.analysisMode = '2d';
  modelStore.clear();
});

describe('a load case or a combination by the name the AI writes', () => {
  it('a case shown without its marks is found by the name it was shown under', () => {
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    modelStore.updateLoadCase(dead.id, 'Peso #1');
    expect(caseNamed('Peso 1')?.id).toBe(dead.id);
    expect(caseNamed('peso #1')?.id).toBe(dead.id);
  });

  it('with another case written exactly so, that one is meant', () => {
    const [first, second] = modelStore.model.loadCases;
    modelStore.updateLoadCase(first!.id, 'Peso #1');
    modelStore.updateLoadCase(second!.id, 'Peso 1');
    expect(caseNamed('Peso 1')?.id).toBe(second!.id);
    expect(caseNamed('Peso #1')?.id).toBe(first!.id);
  });

  it('by its id and by its type, as before', () => {
    const live = modelStore.model.loadCases.find((c) => c.type === 'L')!;
    expect(caseNamed(String(live.id))?.id).toBe(live.id);
    expect(caseNamed('L')?.id).toBe(live.id);
    expect(caseNamed('no such case')).toBeUndefined();
  });

  it('a combination the same way', () => {
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    const a = modelStore.addCombination('ELU [1]', [{ caseId: dead.id, factor: 1.4 }]);
    const b = modelStore.addCombination('ELU 1', [{ caseId: dead.id, factor: 1.2 }]);
    expect(comboNamed('ELU 1')?.id).toBe(b);
    expect(comboNamed('elu [1]')?.id).toBe(a);
  });
});
