import { describe, it, expect } from 'vitest';
import { researchLink } from '../research-link';
import { DED_HASH, decodeDed, encodeDed } from '../../lib/utils/ded-link';

describe('the link to a research project', () => {
  it('carries the .ded whole, for the app of its mode', () => {
    const ded = JSON.stringify({ version: '2.0', name: 'Nave', snapshot: { nodes: [[1, { id: 1, x: 0, y: 0 }]] } });

    const basic = researchLink(ded, 'basic', 'https://stabileo.com');
    expect(basic.url.startsWith(`https://stabileo.com/app/basic${DED_HASH}`)).toBe(true);
    expect(basic.length).toBe(basic.url.length);
    expect(decodeDed(basic.url.slice(basic.url.indexOf(DED_HASH) + DED_HASH.length))).toBe(ded);

    expect(researchLink(ded, 'pro', 'https://stabileo.com').url.startsWith('https://stabileo.com/app/pro#ded=')).toBe(true);
  });

  it('reads nothing from a damaged payload', () => {
    expect(decodeDed('%%%')).toBeNull();
    expect(decodeDed(encodeDed('ok').slice(0, 3))).toBeNull();
  });
});
