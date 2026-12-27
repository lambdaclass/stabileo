import { describe, expect, it } from 'vitest';
import '../../store/index';
import { t } from '../../i18n';
import type { ModelProvenance } from '../../model/provenance';
import { aiProvenance } from '../ai-provenance';
import { snapshotAssumptions } from '../assumptions';

const AT = '2026-12-26T00:00:00Z';
const model = (over: object = {}) => ({
  materials: [[1, { id: 1, name: 'F-24', e: 200000 }]],
  sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
  loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fz: -10, caseId: 1 } }],
  ...over,
});
const keys = (after: object, before?: object) => snapshotAssumptions(after as never, '', before as never).map((a) => a.key);

describe('what a change of a model says it assumes', () => {
  it('lists only what was not in the model it was asked on', () => {
    expect(keys(model())).toEqual(['material-F-24', 'sections', 'supports', 'loads']);
    expect(keys(model(), model())).toEqual([]);
    const cast = model({ materials: [...model().materials, [2, { id: 2, name: 'H-25', e: 23500 }]], sections: [...model().sections, [2, { id: 2, name: 'H.A. 30x50', a: 0.15 }]] });
    const said = snapshotAssumptions(cast as never, '', model() as never);
    expect(said.map((a) => a.key)).toEqual(['material-H-25', 'sections']);
    expect(said[1]!.value).not.toContain('IPE 300');
    expect(keys(model({ supports: [[1, { id: 1, nodeId: 1, type: 'pinned3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]] }), model())).toEqual(['supports']);
    expect(keys(model({ loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fz: -20, caseId: 1 } }] }), model())).toEqual(['loads']);
  });

  it('names supports in the person\'s language', () => {
    const said = snapshotAssumptions(model() as never, '').find((a) => a.key === 'supports')!;
    expect(said.value).toBe(`2 × ${t('selEntity.supFixed3d')}`);
  });
});

describe('where a model comes from after the AI changes a part of it', () => {
  const draft = { assistant: 'Stabileo AI', request: 'concrete columns', assumptions: [], atIso: AT };
  const shed = { generator: 'shed', params: { spanM: 20 } };
  const first = aiProvenance({ ...draft, request: 'a 20 m shed', params: shed, extraLines: ['Purlins every 1.5 m'] });

  it('keeps what it was drafted with, what it assumed and both requests, unreviewed again', () => {
    const now = aiProvenance({ ...draft, extraLines: ['Columns in H-25'] }, { ...first, status: 'reviewed' });
    expect(now.generatorParams).toEqual({ request: 'a 20 m shed · concrete columns', answer: shed });
    expect(now.assumptions).toEqual(['Purlins every 1.5 m', 'Columns in H-25']);
    expect(now.status).toBe('generated-unreviewed');
    expect(aiProvenance({ ...draft, extraLines: ['Columns in H-25'] }, now).assumptions).toEqual(now.assumptions);
  });

  it('reads what a generator\'s dialog or a CAD import left', () => {
    const byDialog = { source: 'generator-structure', fileName: 'Shed', importedAtIso: AT, status: 'reviewed', assumptions: ['generator.assume.tieRodsThreaded'], assumptionsAreKeys: true, layerMappings: [], generatorParams: { generator: 'shed', spanM: 20 } } as unknown as ModelProvenance;
    const now = aiProvenance(draft, byDialog);
    expect(now.generatorParams).toEqual({ request: 'concrete columns', answer: { generator: 'shed', spanM: 20 } });
    expect([now.assumptions, now.assumptionsAreKeys]).toEqual([[t('generator.assume.tieRodsThreaded')], undefined]);
    const layers = [{ layer: 'COL', role: 'column' }];
    expect(aiProvenance(draft, { ...byDialog, source: 'cad-dxf', generatorParams: undefined, layerMappings: layers } as unknown as ModelProvenance).layerMappings).toEqual(layers);
  });

  it('starts over with a model built again', () => {
    const again = aiProvenance({ ...draft, params: { generator: 'truss' } });
    expect(again.generatorParams).toEqual({ request: 'concrete columns', answer: { generator: 'truss' } });
    expect(again.assumptions).toEqual([]);
  });
});
