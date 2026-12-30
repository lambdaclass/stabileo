import { describe, expect, it } from 'vitest';
import { onView } from '../press-target';

const el = (tagName: string) => ({ tagName }) as unknown as EventTarget;

describe('a press over the 3D view', () => {
  const view = el('DIV');
  it('reaches the model on the view and its canvas', () => {
    expect(onView({ target: view }, view)).toBe(true);
    expect(onView({ target: el('canvas') }, view)).toBe(true);
  });
  it('stays with what is drawn over it', () => {
    for (const tag of ['BUTTON', 'INPUT', 'DIV', 'SPAN', 'svg', 'path', 'SELECT']) expect(onView({ target: el(tag) }, view), tag).toBe(false);
    expect(onView({ target: null }, view)).toBe(false);
  });
});
