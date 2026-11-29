import { expect, it } from 'vitest';
import { fieldCovered } from '../../../../scripts/results-snapshot/applicability.mjs';
import preview from '../result-changes/plate-mesh-preview.json';
import sharedEdges from '../result-changes/plate-mesh-shared-edges.json';
import offsets from '../result-changes/plate-offset-layout.json';
import landings from '../result-changes/wind-at-landings.json';
import cuts from '../result-changes/wind-pressure-at-member-cuts.json';
import { concernsLoadBasis } from '../registry';

it.skip.each([preview, sharedEdges])('known wrong result: #2670 — $id preserves the reaction comparison on an isolated plate', entry => {
  const features = ['physicalPlateDefinitions', 'analysis:linear'];
  expect(fieldCovered(entry, 'base.reactions[1].fz', features)).toBe(false);
  expect(fieldCovered(entry, 'base.displacements[1].uz', features)).toBe(false);
});

it.skip('known wrong result: #2670 — an offset-induced refusal authorizes only the matching verdict', () => {
  const features = ['physicalPlateSubthresholdOffsets', 'analysis:linear'];
  expect(fieldCovered(offsets, 'solve.ok', features)).toBe(true);
  expect(fieldCovered(offsets, 'solve.ok', ['analysis:linear'])).toBe(false);
  expect(fieldCovered(offsets, 'base.reactions[1].fz', features)).toBe(false);
});

it.skip.each([landings, cuts])('known wrong result: #2670 — $id requests load regeneration', entry => {
  expect(entry).toHaveProperty('requiresLoadRegeneration', true);
  expect(concernsLoadBasis(entry as Parameters<typeof concernsLoadBasis>[0])).toBe(true);
});
