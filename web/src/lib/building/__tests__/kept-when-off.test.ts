import { expect, it } from 'vitest';
import { modelStore, uiStore } from '../../store';
import { loadFile, serializeProject } from '../../store/file';
import { removeRoom, saveRoom } from '../../store/architecture';
import { removePhase, savePhase, siteData } from '../../store/site.svelte';
import { designData, patchOwnDesignData } from '../../store/design-data';
import type { ArchitectureData } from '../../engine/architecture/architecture';
import { emptyWorks, type WorksData } from '../works/types';

it('a build without the modes keeps all they wrote, through its own edits and its own saving', async () => {
  const architecture: ArchitectureData = {
    constructions: [], rooms: [{ id: 'r', name: 'Estar', number: '001', levelId: 'l', z: 0, outline: [], height: 3, seed: { x: 1, y: 1 }, finishes: { floor: 'Roble' } }],
    walls: [{ id: 'w', name: 'MA1', levelId: 'l', z: 0, a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, height: 3, constructionId: 'c', topLevelId: 'm', exterior: true, openings: [{ id: 'o', typeId: 'd', at: 2, mark: 'P1' }] }],
    openingTypes: [{ id: 'd', name: 'P90', kind: 'door', width: 0.9, height: 2.05, sill: 0, leaves: 1, operation: 'swing' }], roofs: [{ id: 'u', name: 'CU1', levelId: 'm', z: 3, outline: [], slopes: [], offset: 0, constructionId: 'c' }],
    register: [{ uid: 's1', ref: 'g1', kind: 'column', mark: 'C1', box: [0, 0, 0, 1, 1, 3], gone: true }],
  };
  const works: WorksData = { ...emptyWorks(), people: [{ name: 'Ana', role: '' }], records: [{ id: 'h', kind: 'pour', number: 1, at: '2026-01-01T00:00:00Z', by: 'Ana', date: '2026-01-01', elements: [{ uid: 's1', kind: 'column', mark: 'C1', levelId: 'l', sign: 'x', volume: 0.3 }], fc: 30, age: 28, deliveries: [{ id: 'd', ticket: '1', volume: 7 }], samples: [{ id: 's', mark: 'M1' }] }] };
  modelStore.clear(); uiStore.analysisMode = 'pro';
  patchOwnDesignData({ architecture, site: { ...siteData(), works } });
  savePhase({ id: 'p', name: 'x', start: '2026-01-01', days: 1 }); removePhase('p');
  saveRoom({ id: 'q', name: 'x', levelId: 'l', z: 0, outline: [], height: 3 }); removeRoom('q');
  const text = serializeProject();
  modelStore.clear();
  await loadFile({ text: async () => text } as File);
  expect(designData().architecture).toEqual(architecture);
  expect(siteData().works).toEqual(works);
});
