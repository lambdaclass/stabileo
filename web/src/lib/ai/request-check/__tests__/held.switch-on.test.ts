import { beforeEach, describe, expect, it, vi } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { requestCheckOfDraft, requestCheckStands } from '../held';
import { emptyPlane, place, solvesRun } from './solved';

const TEXT = 'Viga simplemente apoyada de 6 m con 10 kN/m';

beforeEach(() => emptyPlane());

describe('the message of the turn against the draft on the canvas', () => {
  it('a draft that differs is compared, with the plane and the self-weight it was compared under', () => {
    place('create_beam', { span: 6, q: -1 });
    const held = requestCheckOfDraft(TEXT, { name: 'create_beam', input: { span: 6, q: -1 } })!;
    expect(held.differs).toBe(true);
    expect(held.source).toBe('read');
    expect([held.plane, held.selfWeight]).toEqual(['xy', false]);
    expect(requestCheckStands(held)).toBe(true);
  });

  it('it reads the model on the canvas and solves nothing', () => {
    place('create_beam', { span: 6, q: -10 });
    const before = solvesRun();
    expect(requestCheckOfDraft(TEXT, null)!.differs).toBe(false);
    expect(solvesRun()).toBe(before);
  });

  it('it stands no longer once self-weight is switched, the plane changes or the model becomes a space one', () => {
    place('create_beam', { span: 6, q: -10 });
    const held = requestCheckOfDraft(TEXT, null)!;
    uiStore.includeSelfWeight = true;
    expect(requestCheckStands(held)).toBe(false);
    uiStore.includeSelfWeight = false;
    expect(requestCheckStands(held)).toBe(true);
    uiStore.analysisPlane2D = 'xz';
    expect(requestCheckStands(held)).toBe(false);
    uiStore.analysisPlane2D = 'xy';
    uiStore.analysisMode = '3d';
    expect(requestCheckStands(held)).toBe(false);
  });

  it('none is made of a space model, of a project that has not chosen its plane, or of a message that is not a request', () => {
    place('create_beam', { span: 6, q: -10 });
    expect(requestCheckOfDraft('hola', null)).toBeNull();
    uiStore.analysisPlane2D = undefined;
    expect(requestCheckOfDraft(TEXT, null)).toBeNull();
    uiStore.analysisPlane2D = 'xy';
    uiStore.analysisMode = '3d';
    expect(requestCheckOfDraft(TEXT, null)).toBeNull();
  });

  it('none stands for no comparison', () => {
    expect(requestCheckStands(null)).toBe(false);
    expect(requestCheckStands(undefined)).toBe(false);
  });
});

describe('a message that is not read costs nothing of the model', () => {
  it('the model on the canvas is not even read', () => {
    place('create_multi_story_frame', { n_bays: 20, n_floors: 30, bay_width: 5, floor_height: 3, q_beam: -10 });
    const taken = vi.spyOn(modelStore, 'snapshot');
    try {
      expect(requestCheckOfDraft('Pórtico de 20 vanos de 5 m y 30 pisos de 3 m con 10 kN/m', null)).toBeNull();
      expect(taken).toHaveBeenCalledTimes(0);
      expect(requestCheckOfDraft(TEXT, null)!.rows.map((r) => r.key)).toEqual(['structure']);
      expect(taken).toHaveBeenCalledTimes(1);
    } finally {
      taken.mockRestore();
    }
  });
});
