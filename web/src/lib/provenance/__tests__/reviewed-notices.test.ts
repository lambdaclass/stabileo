import { expect, it } from 'vitest';
import { conditionHolds, fieldCovered } from '../../../../scripts/results-snapshot/applicability.mjs';
import { RESULT_CHANGES } from '../full-registry';
import { modelFeatures, type FeatureSnapshot } from '../model-features';
import preview from '../result-changes/plate-mesh-preview.json';
import sharedEdges from '../result-changes/plate-mesh-shared-edges.json';
import offsets from '../result-changes/plate-offset-layout.json';
import landings from '../result-changes/wind-at-landings.json';
import cuts from '../result-changes/wind-pressure-at-member-cuts.json';
import { concernsLoadBasis } from '../registry';

it.each([preview, sharedEdges])('known wrong result: #2670 — $id preserves the reaction comparison on an isolated plate', entry => {
  const features = ['physicalPlateDefinitions', 'analysis:linear'];
  expect(fieldCovered(entry, 'base.reactions[1].fz', features)).toBe(false);
  expect(fieldCovered(entry, 'base.displacements[1].uz', features)).toBe(false);
});

it('known wrong result: #2670 — an offset-induced refusal authorizes only the matching verdict', () => {
  const features = ['physicalPlateSubthresholdOffsets', 'analysis:linear'];
  expect(fieldCovered(offsets, 'solve.ok', features)).toBe(true);
  expect(fieldCovered(offsets, 'solve.ok', ['analysis:linear'])).toBe(false);
  expect(fieldCovered(offsets, 'base.reactions[1].fz', features)).toBe(false);
});

it.each([landings, cuts])('known wrong result: #2670 — $id requests load regeneration', entry => {
  expect(entry).toHaveProperty('requiresLoadRegeneration', true);
  expect(concernsLoadBasis(entry as Parameters<typeof concernsLoadBasis>[0])).toBe(true);
});

const regionalEntries = [
  'beam-cutoff-section-shear',
  'bulk-load-and-constraint-edits',
  'bvbs-large-bar-mandrel',
  'closed-pier-section',
  'default-covers-table-20-5-1-3-1',
  'deferred-slab-cell-edits',
  'deferred-slab-resizing',
  'drawn-quad-formulation',
  'example-core-foundation',
  'footing-placement-property-lines',
  'independent-load-producers',
  'individual-flange-span',
  'load-generator-physical-plates',
  'manual-occupancy-reduction',
  'member-force-table-scope',
  'ordinary-bar-development',
  'ordinary-detail-compression-lap',
  'pending-load-regulation-review',
  'physical-design-thickness',
  'plate-foundation-springs',
  'plate-mesh-cell-fields',
  'plate-mesh-preview',
  'plate-mesh-shared-edges',
  'plate-offset-layout',
  'point-footing-strap-cone',
  'positive-split-load-overlaps',
  'saved-uk-beam-design',
  'schedule-actual-offcuts',
  'schedule-spliced-stock',
  'seismic-column-confinement',
  'standard-beam-minimum',
  'unified-pro-mesh-preparation',
  'wall-axial-tension',
  'wall-base-edge-supports',
  'wall-strip-reaction-points',
  'wind-at-landings',
  'wind-pressure-at-member-cuts',
];
const locales = 'en es pt de fr tr zh hu ar hi id it ja ko ru nl vi pl'.split(' ');
it.each(regionalEntries)('known wrong result: #2670 %s supplies a localized title and action for every supported reader', id => {
  const entry = RESULT_CHANGES.changes.find(change => change.id === id)!;
  for (const field of [entry.title, entry.explanation]) {
    expect(Object.keys(field).sort()).toEqual([...locales].sort());
    expect(new Set(Object.values(field).map(text => text?.trim())).size).toBe(locales.length);
  }
});

it('known wrong result: #2670 the offcut advice needs a concrete schedule', () => {
  const entry = RESULT_CHANGES.changes.find(c => c.id === 'schedule-actual-offcuts')!;
  const applies = (s: FeatureSnapshot) => conditionHolds(entry.when!, modelFeatures(s));
  const base = { materials: [[1, { id: 1, name: 'Steel', fy: 355 }]], elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1 }]], designData: { foreignCodes: { concrete: 'aci' } } } as FeatureSnapshot;
  expect(conditionHolds(entry.when!, new Set(['aci318']))).toBe(false);
  expect(conditionHolds(entry.when!, new Set(['cirsoc201']))).toBe(false);
  expect(applies(base)).toBe(false);
  expect(applies({ ...base, materials: [[1, { id: 1, fc: 25, fy: 25 }]] })).toBe(true);
  expect(applies({ materials: [[1, { id: 1, fc: 25, fy: 25 }]], quads: [[5, { id: 5, materialId: 1 }]] })).toBe(true);
  expect(applies({ footings: [[4, {}]] })).toBe(true);
  expect(applies({ designData: { stairs: [{}] } })).toBe(true);
});

it('known wrong result: #2670 cover notices avoid a universal capacity percentage and all splice notices name the workbook', () => {
  const covers = RESULT_CHANGES.changes.find(c => c.id === 'default-covers-table-20-5-1-3-1')!;
  const stock = RESULT_CHANGES.changes.find(c => c.id === 'schedule-spliced-stock')!;
  for (const msg of Object.values(covers.explanation)) expect(msg).not.toMatch(/[%％]/);
  const workbook = ['workbook', 'libro', 'pasta', 'Arbeitsmapp', 'classeur', 'çalışma kitap', '工作簿', 'munkafüzet', 'المصنف', 'कार्यपुस्त', 'buku kerja', 'cartell', 'ワークブック', '통합 문서', 'книг', 'werkboek', 'sổ tính', 'skoroszyt'];
  locales.forEach((locale, i) => expect((stock.explanation as Record<string,string>)[locale]?.toLocaleLowerCase()).toContain(workbook[i]!.toLocaleLowerCase()));
  expect(RESULT_CHANGES.changes.find(c => c.id === 'unified-pro-mesh-preparation')?.explanation.es).toContain('láminas con malla gruesa');
});
