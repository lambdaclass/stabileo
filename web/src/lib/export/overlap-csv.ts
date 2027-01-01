import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { downloadText } from '../store/file';
import { t } from '../i18n';
import { overlappingMemberPairs, type OverlapPair } from '../engine/model-diagnostics';
import { toCsv } from '../engine/result-tables';
import { toDisplay, unitLabel } from '../utils/units';

export function overlapCsvText(pairs: readonly OverlapPair[]): string {
  const sys = uiStore.unitSystem;
  const unit = unitLabel('length', sys);
  const header = [
    t('overlap.csv.memberA'),
    t('overlap.csv.memberB'),
    t('overlap.csv.kind'),
    t('overlap.csv.length').replace('{u}', unit),
    t('overlap.csv.nodesA'),
    t('overlap.csv.nodesB'),
    t('overlap.csv.kept'),
    t('overlap.csv.message'),
  ];
  const nodesOf = (id: number): string => {
    const e = modelStore.elements.get(id);
    return e ? `${e.nodeI}-${e.nodeJ}` : '';
  };
  const rows = pairs.map((p) => {
    const ea = modelStore.elements.get(p.a), eb = modelStore.elements.get(p.b);
    const shared = `${+toDisplay(p.length, 'length', sys).toFixed(3)} ${unit}`;
    const message = p.duplicate
      ? t('overlap.duplicate').replace('{b}', String(p.b)).replace('{a}', String(p.a))
      : t('overlap.overlaps').replace('{b}', String(p.b)).replace('{a}', String(p.a)).replace('{len}', shared);
    const kept = !!ea?.keptOver?.includes(p.b) || !!eb?.keptOver?.includes(p.a);
    return [
      p.a,
      p.b,
      p.duplicate ? t('overlap.csv.duplicate') : t('overlap.csv.partial'),
      +toDisplay(p.length, 'length', sys).toFixed(3),
      nodesOf(p.a),
      nodesOf(p.b),
      kept ? t('overlap.csv.keptYes') : t('overlap.csv.keptNo'),
      message,
    ];
  });
  return toCsv(header, rows);
}

function filename(): string {
  const name = (modelStore.model.name || 'model').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
  return `overlaps-${name}.csv`;
}

export function exportOverlapsCsv(): void {
  const pairs = overlappingMemberPairs(modelStore.elements, modelStore.nodes);
  downloadText(`\uFEFF${overlapCsvText(pairs)}`, filename(), 'text/csv;charset=utf-8');
}
