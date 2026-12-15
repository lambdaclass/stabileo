import { modelStore } from '../store/model.svelte';
import type { Underlay } from '../model/underlay';
import { readingFrames } from './align';
import { templateSegments } from './to-structure';
import type { PlanReading } from './types';

export const READING_TEMPLATE_SOURCE = 'plan-reading';

export function readingTemplates(r: PlanReading, stamp = Date.now().toString(36)): Underlay[] {
  const out: Underlay[] = [];
  const frames = readingFrames(r);
  for (const l of r.levels) {
    const sheet = r.sheets.find((s) => s.id === l.sheetId);
    if (!sheet) continue;
    const segments = templateSegments(sheet, frames.get(sheet.id));
    if (segments.length < 4) continue;
    out.push({
      id: `ul-pr-${stamp}-${l.id}`, name: `${l.name} · ${sheet.name}`, z: l.elevationM, segments,
      dx: 0, dy: 0, rotationDeg: 0, visible: true, unit: 'm', source: READING_TEMPLATE_SOURCE, opacity: 0.7,
    });
  }
  return out;
}

export function layReadingTemplates(r: PlanReading): void {
  const kept = modelStore.underlays.filter((u) => u.source !== READING_TEMPLATE_SOURCE);
  modelStore.setUnderlays([...kept, ...readingTemplates(r)]);
}
