import { describe, it, expect } from 'vitest';
import { catalogueProfileOf } from '../steel-optimise.svelte';

describe('catalogueProfileOf', () => {
  it('reads a section composed of one profile alone as that profile, so the sheet can change it', () => {
    const p = catalogueProfileOf({ name: 'IPE 300', profileFamily: 'IPE', composition: { profileName: 'IPE 300', arrangement: 'single', gapMm: 0 } });
    expect(p?.name).toBe('IPE 300');
  });

  it('leaves a built-up pair, or a single profile set apart from its name, unread', () => {
    expect(catalogueProfileOf({ name: '2 L 64x64x6.4', composition: { profileName: 'L 64x64x6.4', arrangement: 'doubleBack', gapMm: 10 } })).toBeNull();
    expect(catalogueProfileOf({ name: 'IPE 300', composition: { profileName: 'IPE 270', arrangement: 'single', gapMm: 0 } })).toBeNull();
  });
});
