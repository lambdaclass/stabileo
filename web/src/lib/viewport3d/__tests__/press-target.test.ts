import { describe, expect, it } from 'vitest';
import { onView } from '../press-target';

const el = (tagName: string) => ({ tagName }) as unknown as EventTarget;

describe('a press over the 3D view', () => {
  const view = el('DIV'), canvas = el('CANVAS');
  it('reaches the model on the view and its canvas', () => {
    expect(onView({ target: view }, view, canvas)).toBe(true);
    expect(onView({ target: canvas }, view, canvas)).toBe(true);
  });
  it('stays with what is drawn over it', () => {
    for (const tag of ['BUTTON', 'INPUT', 'DIV', 'SPAN', 'svg', 'path', 'SELECT']) expect(onView({ target: el(tag) }, view, canvas), tag).toBe(false);
    expect(onView({ target: null }, view, canvas)).toBe(false);
  });
  it('stays with another canvas over it, such as the frame of the construction film, and before the view has one', () => {
    expect(onView({ target: el('CANVAS') }, view, canvas)).toBe(false);
    expect(onView({ target: el('CANVAS') }, view, undefined)).toBe(false);
    expect(onView({ target: null }, view, undefined)).toBe(false);
  });
});
