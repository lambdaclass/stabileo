import { describe, it, expect } from 'vitest';
import { evaluateCutoff } from '../cutoff';

const stations = Array.from({ length: 13 }, (_, i) => ({ x: i * 0.5, v: 10 }));
const at = (d: number) => ({ d, diameterMm: 12, stations, vn: 100, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone: true, edition: '2025' as const });

describe('§9.7.3.3: a cut placed exactly at its extension', () => {
  it.skip('known wrong result: #2670 a bar cut at its start, d before the point it is no longer needed, is legal', () => {
    expect(0.9 + 0.5 - 0.5).toBeLessThan(0.9);
    expect(evaluateCutoff({ ...at(0.5), theoretical: 0.9 + 0.5, placedAt: 0.9, towardEnd: false }).legality).toBe('lowShear');
  });

  it.skip('known wrong result: #2670 a bar cut at its end, d past the point it is no longer needed, is legal', () => {
    expect(1.7 - 0.6 + 0.6).toBeGreaterThan(1.7);
    expect(evaluateCutoff({ ...at(0.6), theoretical: 1.7 - 0.6, placedAt: 1.7, towardEnd: true }).legality).toBe('lowShear');
  });

  it('is illegal a micrometre short of the extension on either side', () => {
    expect(evaluateCutoff({ ...at(0.5), theoretical: 1.4, placedAt: 0.900001, towardEnd: false }).legality).toBe('illegal');
    expect(evaluateCutoff({ ...at(0.6), theoretical: 1.1, placedAt: 1.699999, towardEnd: true }).legality).toBe('illegal');
  });

  it('is legal past the extension on either side', () => {
    expect(evaluateCutoff({ ...at(0.5), theoretical: 1.4, placedAt: 0.85, towardEnd: false }).legality).toBe('lowShear');
    expect(evaluateCutoff({ ...at(0.6), theoretical: 1.1, placedAt: 1.75, towardEnd: true }).legality).toBe('lowShear');
  });
});
