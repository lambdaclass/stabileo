import { afterEach, expect, it, vi } from 'vitest';
import { fromLocalInput, toLocalInput } from '../exam-time';

afterEach(() => vi.unstubAllEnvs());

it.skip('known wrong result: #1927 — an unchanged repeated wall time keeps its original instant', () => {
  vi.stubEnv('TZ', 'America/New_York');
  const original = '2026-11-01T06:30:17.000Z';
  const text = toLocalInput(original);
  expect(text).toBe('2026-11-01T01:30');
  expect(fromLocalInput(text, original)).toBe(original);
  expect(fromLocalInput(text)).toBeNull();
  expect(fromLocalInput('2026-03-08T02:30')).toBeNull();
  expect(fromLocalInput('2026-11-01T02:30')).toBe('2026-11-01T07:30:00.000Z');
});
