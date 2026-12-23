/**
 * The joints analysed by finite elements as elements of the memoria: one per study whose last
 * analysis is of the joint as it stands, with the worst check of each kind in the combination that
 * governs, each with its working. A study not analysed, or changed since, does not enter.
 */
import { partLabel } from '../../connection/fe/labels';
import { governingCase } from '../run';
import { jointStudies } from '../../store/joint-studies.svelte';
import type { MemoriaElement } from '../../report/memoria/types';
import type { MemoriaElementsOf } from '../../report/memoria/extra';
import { rowOf, rowsAt } from './working';
import { boltAware } from './render';

export const jointStudyElements: MemoriaElementsOf = (tr, locale) => {
  const fmt = (v: number, d: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const out: MemoriaElement[] = [];
  for (const study of jointStudies.list()) {
    if (!jointStudies.current(study.id)) continue;
    const run = jointStudies.runOf(study.id), build = jointStudies.build(study.id);
    if (!run?.geometry || !build || !('input' in build)) continue;
    const worst = governingCase(run.cases);
    if (!worst) continue;
    const name = (id: number) => study.members.find((m) => m.id === id)?.name;
    const label = boltAware((p: string) => partLabel(p, (k) => tr(k), name), { tr });
    const combination = study.cases[run.cases.indexOf(worst)]?.name || tr('jointFe.allLoads');
    const rows = rowsAt(worst.checks.filter((c) => c.decides).map((c) => rowOf(c, { input: build.input, geometry: run.geometry!, label, tr, fmt, combination, result: worst })), 'extremes');
    const notes = worst.analysis.loadFactor < 1 - 1e-9 ? [tr('jointReport.verdict.short', { share: Math.round(100 * worst.analysis.loadFactor) })] : [];
    out.push({
      id: `fe-${study.id}`, family: 'connection', name: `${study.name} — ${tr('jointReport.methodShort')}`,
      data: [[tr('jointReport.col.members'), study.members.map((m) => `${m.name} (${m.profile ?? '—'})`).join(', ')]],
      rows, notes, ...(notes.length ? { heldBy: notes } : {}),
    });
  }
  return out;
};
