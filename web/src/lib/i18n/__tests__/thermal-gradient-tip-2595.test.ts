import { describe, expect, it } from 'vitest';
import { allDictFor } from '../locales/all';
import { solve } from '../../engine/wasm-solver';
import type { SolverInput } from '../../engine/types';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it'] as const;

const DOWNWARD: Record<(typeof LOCALES)[number], RegExp> = {
  en: /downward/i, es: /hacia abajo/i, pt: /para baixo/i, de: /nach unten/i, fr: /vers le bas/i, tr: /aşağı/i, hu: /lefelé/i, zh: /向下/, it: /verso il basso/i,
};

function beam(supports: Array<[number, string]>, nodes: number): SolverInput {
  const ids = Array.from({ length: nodes }, (_, k) => k + 1);
  return {
    nodes: new Map(ids.map((id) => [id, { id, x: (id - 1) * 3, z: 0 }])),
    materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
    elements: new Map(ids.slice(0, -1).map((id) => [id, {
      id, type: 'frame', nodeI: id, nodeJ: id + 1, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false,
    }])),
    supports: new Map(supports.map(([nodeId, type], k) => [k + 1, { id: k + 1, nodeId, type }])),
    loads: ids.slice(0, -1).map((elementId) => ({ type: 'thermal', data: { elementId, dtUniform: 0, dtGradient: 10 } })),
  } as unknown as SolverInput;
}

const uz = (input: SolverInput, nodeId: number) => solve(input).displacements.find((d) => d.nodeId === nodeId)!.uz;

describe('positive thermal gradient (#2595)', () => {
  it('a simply supported span deflects downward at midspan and a cantilever tip rises', () => {
    expect(uz(beam([[1, 'pinned'], [3, 'rollerX']], 3), 2)).toBeLessThan(0);
    expect(uz(beam([[1, 'fixed']], 2), 2)).toBeGreaterThan(0);
  });

  it.fails.each(LOCALES)('known wrong result: #2595 %s tooltip says a simply supported span deflects downward', (locale) => {
    expect(allDictFor(locale)['float.thermalGradientTip']).toMatch(DOWNWARD[locale]);
  });
});
