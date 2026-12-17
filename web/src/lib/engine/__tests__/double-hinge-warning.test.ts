import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { checkModel } from '../model-diagnostics';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });
const hinged = () => checkModel(modelStore.model as never).filter((d) => d.code === 'MODEL_DOUBLE_HINGE').flatMap((d) => d.elementIds ?? []);
const pin = (e: number) => modelStore.updateElement(e, { releaseI: { my: true, mz: true }, releaseJ: { my: true, mz: true } } as never);

describe('a member hinged at both ends', () => {
  it('is no mechanism between two columns, as a simply supported runway beam is', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 6), c = modelStore.addNode(5, 0, 0), d = modelStore.addNode(5, 0, 6);
    modelStore.addElement(a, b, 'frame'); modelStore.addElement(c, d, 'frame');
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(c, 'fixed3d');
    pin(modelStore.addElement(b, d, 'frame'));
    expect(hinged()).toEqual([]);
  });

  it('is flagged where one of its ends hangs on nothing else', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 6), c = modelStore.addNode(5, 0, 6);
    modelStore.addElement(a, b, 'frame'); modelStore.addSupport(a, 'fixed3d');
    const loose = modelStore.addElement(b, c, 'frame');
    pin(loose);
    expect(hinged()).toEqual([loose]);
  });
});
