import { plateRemeshMessage } from '../engine/plate-analysis-refusal';
import { t, tp } from '../i18n';
import { plateEntry, type PlateMeshReport } from './physical-plates';

export function plateMeshReportMessage(report: PlateMeshReport): string {
  const parts = [tp('plates.meshApplied', { plates: report.plates, cells: report.cells })];
  if (report.refused.length) parts.push(tp('plates.meshRefusedSome', { n: report.refused.length }));
  if (report.droppedLocalLoads) parts.push(tp('plates.localLoadsDropped', { n: report.droppedLocalLoads }));
  for (const { id, reason } of report.refused) parts.push(plateRefusalMessage(id, reason));
  if (report.analysisBlock) parts.push(report.analysisBlock);
  return parts.join(' ');
}

export function plateRefusalMessage(id: number, reason: PlateMeshReport['refused'][number]['reason']): string {
  const name = plateEntry(id)?.name ?? '#' + id;
  return plateRemeshMessage(name, reason) ?? `${name} (${t(`plates.refused.${reason}`)})`;
}
