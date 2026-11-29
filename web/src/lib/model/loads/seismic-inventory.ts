import type { LoadModelData } from '../../engine/loads/load-plan';
import { fromLoadPlan } from './generation-owner';

export function seismicInventory(model: Pick<LoadModelData, 'loadCases' | 'loads' | 'massSource' | 'floorMassDefinitions'>) {
  const types = new Map(model.loadCases.map(c => [c.id, c]));
  const generated: number[] = [], authored: number[] = [];
  const records = [];
  for (const l of model.loads ?? []) {
    const c = types.get(l.data.caseId ?? 1);
    if (c && !['D', 'L', 'Lr', 'S'].includes(c.type)) continue;
    const { fromDef, generatedBy } = l.data as { fromDef?: number; generatedBy?: string };
    const definition = model.floorMassDefinitions?.find(d => d.id === fromDef);
    if (fromLoadPlan(definition?.generatedBy ?? generatedBy)) generated.push(l.data.id);
    else {
      authored.push(l.data.id);
      records.push([c?.type, c?.alternatives, c?.pattern, l]);
    }
  }
  return { generated, authored, state: JSON.stringify([records, model.massSource, model.floorMassDefinitions ?? []]) };
}
