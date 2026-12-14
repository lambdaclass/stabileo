import { it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { setLocale } from '../../i18n';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { adoptStoredProject } from '../../store/file';
import { sectionGroups } from '../../store/steel-optimise.svelte';
import { verdictGroups, searchGroups } from '../group-jobs';
import { resultsStore } from '../../store/results.svelte';

beforeAll(async () => { await initSolver(); });

it('nave', { timeout: 3_000_000 }, async () => {
  setLocale('es');
  const f = JSON.parse(readFileSync(process.env.NAVE!, 'utf8'));
  uiStore.analysisMode = 'pro';
  adoptStoredProject(f.snapshot, f.name, f.analysisMode);
  console.log('solve', JSON.stringify(await runGlobalSolve()).slice(0, 200));
  const { autoSizeSteel } = await import('../auto-size');
  const t0 = Date.now();
  const run = await autoSizeSteel((p) => console.log('PASS', p.pass, JSON.stringify(p.changed), JSON.stringify(p.split), 'unres', JSON.stringify(p.unresolved.map((u) => [u.name, u.members, u.ratio])), Math.round(p.kg / 100) / 10, 't'));
  console.log('RUN', run.converged, run.worst, run.failed, (Date.now() - t0) / 1000, 's');
  const { seniorReview } = await import('../senior-review');
  const r = await seniorReview();
  for (const i of r.items) console.log('REV', i.status, i.key, i.title);
});
