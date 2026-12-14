import { describe, it, expect, afterEach, vi } from 'vitest';
import { axialColors, axialPair } from '../axial-colors.svelte';
import { canvasTheme } from '../../canvas/theme';
import { axialForceColor } from '../../three/selection-helpers';

afterEach(() => { axialColors.swapped = false; });

describe('the axial force colours', () => {
  it('draw tension red and compression blue by default', () => {
    expect(axialColors.swapped).toBe(false);
    expect(axialForceColor(10)).toBe(0xe5482a);
    expect(axialForceColor(-10)).toBe(0x2c6cb4);
    expect(canvasTheme().tension).toBe('#e5482a');
    expect(canvasTheme().compression).toBe('#2c6cb4');
  });

  it('swap both colours everywhere they are drawn, and leave a member at zero grey', () => {
    const grid = canvasTheme().grid;
    axialColors.swapped = true;
    expect(axialForceColor(10)).toBe(0x2c6cb4);
    expect(axialForceColor(-10)).toBe(0xe5482a);
    expect(axialForceColor(0)).toBe(0x888888);
    expect(canvasTheme().tension).toBe('#2c6cb4');
    expect(canvasTheme().compression).toBe('#e5482a');
    expect(axialPair('t', 'c')).toEqual({ tension: 'c', compression: 't' });
    expect(canvasTheme().grid, 'the rest of the palette is untouched').toBe(grid);
  });

  it('remember the choice in this browser', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    axialColors.swapped = true;
    expect(localStorage.getItem('stabileo-axial-swapped')).toBe('1');
    axialColors.swapped = false;
    expect(localStorage.getItem('stabileo-axial-swapped')).toBe('0');
    vi.unstubAllGlobals();
  });
});
