import { beforeEach, describe, expect, it } from 'vitest';
import { uiStore } from '../../../store/ui.svelte';
import { appliedOutcome } from '../../applied-outcome';
import { requestCheckOfDraft } from '../held';
import { emptyPlane, place } from './solved';

beforeEach(() => emptyPlane());

describe.runIf(!__PUBLIC_FEATURES__.aiRequestCheck)('with the comparison switched off', () => {
  it('a draft that differs from its message is not compared', () => {
    place('create_beam', { span: 6, q: -1 });
    expect(requestCheckOfDraft('Viga simplemente apoyada de 6 m con 10 kN/m', { name: 'create_beam', input: { span: 6, q: -1 } })).toBeNull();
  });

  it('and a model applied is said as it was, whatever it is told of the message', () => {
    expect(appliedOutcome({ solvedError: null, results: true, solver: [], findings: [], requestDiffers: true }).tone).toBe('success');
  });

  it('nor one that holds what it says', () => {
    place('create_beam', { span: 6, q: -10 });
    uiStore.includeSelfWeight = true;
    expect(requestCheckOfDraft('Viga simplemente apoyada de 6 m con 10 kN/m', null)).toBeNull();
  });
});
