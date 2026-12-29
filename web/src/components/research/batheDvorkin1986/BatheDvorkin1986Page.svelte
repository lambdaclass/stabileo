<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { batheDvorkin1986Strings } from './strings';
  import { build, editorModel, MESHES, PROBLEMS, project, reference, solve, type Family, type Problem, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/bathe-dvorkin-1986/VALIDATION.json';

  const t = $derived(batheDvorkin1986Strings());
  const shared = $derived(rs());

  let problem = $state<Problem>('roof');
  let family = $state<Family>('curved');
  let nKey = $state('8');
  let rows = $state.raw<Solved[]>([]);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const n = $derived(Number(nKey));
  const exact = $derived(reference(problem));
  const shell = $derived(build(problem, family, n));
  const shown = $derived(rows.find((r) => r.family === family && r.n === n) ?? null);
  const xy = $derived(shell.xyz.flatMap((p) => project(problem, p, shell.side)));
  const values = $derived(shown?.u ? shell.xyz.map((_, k) => Math.hypot(shown.u![3 * k], shown.u![3 * k + 1], shown.u![3 * k + 2])) : null);
  const displacement = $derived.by(() => {
    if (!shown?.u) return null;
    const u = shown.u;
    const peak = Math.max(...u.map(Math.abs), 1e-30);
    const scale = 0.08 / peak;
    return shell.xyz.flatMap((p, k) => {
      const moved: [number, number, number] = [p[0] + scale * shell.side * u[3 * k], p[1] + scale * shell.side * u[3 * k + 1], p[2] + scale * shell.side * u[3 * k + 2]];
      const [a, b] = project(problem, moved, shell.side);
      const [c, d] = project(problem, p, shell.side);
      return [a - c, b - d];
    });
  });
  const peak = $derived(values ? Math.max(...values, 1e-30) : 1);
  const nodes = (m: number) => (m + 1) ** 2;
  const errorOf = (v: number) => Math.abs(v - exact) / exact;
  const series = $derived([
    { name: t.mitc4, color: 'var(--rs-plot-ref)', markers: true, points: rows.filter((r) => r.family === 'mitc4' && r.value !== null).map((r) => [Math.log10(nodes(r.n)), Math.max(errorOf(r.value!), 1e-9)] as [number, number]) },
    { name: t.curved, color: 'var(--rs-plot-ours)', markers: true, points: rows.filter((r) => r.family === 'curved' && r.value !== null).map((r) => [Math.log10(nodes(r.n)), Math.max(errorOf(r.value!), 1e-9)] as [number, number]) },
  ]);
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    try {
      const out: Solved[] = [];
      for (const f of ['curved', 'mitc4'] as Family[]) for (const m of MESHES) {
        if (id !== run) return;
        out.push(await solve(problem, f, m));
      }
      if (id !== run) return;
      rows = out;
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function changed() { rows = []; recompute(); }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.problem === 'string' && PROBLEMS.some((x) => x === p.problem)) { problem = p.problem as Problem; changed(); }
    if (p.family === 'curved' || p.family === 'mitc4') family = p.family;
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(n, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="bathe-dvorkin-1986" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/bathe-dvorkin-1986"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ problem: 'roof' }}>{t.problems.roof}</ExperimentLink> · <ExperimentLink params={{ problem: 'cylinder' }}>{t.problems.cylinder}</ExperimentLink> · <ExperimentLink params={{ problem: 'hemisphere' }}>{t.problems.hemisphere}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="bd86" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} cells={shell.cells} cellSize={4} values={values ?? shell.xyz.map(() => 0)} displayMode={values ? 'field' : 'geometry'}
        {displacement} deformScale={1} range={{ min: 0, max: peak }} colourMap="sequential" lineWidth={1} title={t.displacement} unit=""
        height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.problem} options={PROBLEMS.map((p) => ({ id: p, label: t.problems[p] }))} bind:value={problem} onchange={changed} /></div>
        <div class="row"><Segmented label={t.element} options={[{ id: 'curved', label: t.curved }, { id: 'mitc4', label: t.mitc4 }]} bind:value={family} /></div>
        <div class="row"><Segmented label={t.mesh} options={MESHES.map((m) => ({ id: String(m), label: `${nodes(m)}` }))} bind:value={nKey} /></div>
        <p class="hint">{t.meshHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <div class="rs-table-scroll"><table class="rows" data-testid="rows" aria-busy={busy}>
          <thead><tr><th>{t.nodes}</th><th>{t.curved}</th><th>{t.mitc4}</th></tr></thead>
          <tbody>{#each MESHES as m (m)}
            {@const a = rows.find((r) => r.family === 'curved' && r.n === m)}
            {@const b = rows.find((r) => r.family === 'mitc4' && r.n === m)}
            <tr class:on={m === n}><td>{nodes(m)}</td><td>{a ? (a.value === null ? t.withheld : `${num(100 * (a.value - exact) / exact, { dp: 2 })} %`) : '…'}</td><td>{b ? (b.value === null ? t.withheld : `${num(100 * (b.value - exact) / exact, { dp: 2 })} %`) : '…'}</td></tr>
          {/each}</tbody>
        </table></div>
        <p class="hint">{t.referenceNotes[problem].replace('{value}', num(exact, { sig: 5 }))}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <LineChart {series} xLabel={t.nodesAxis} yLabel={t.errorAxis} height={200} log xFrom={1} />
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .bd86 { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { margin: 0.35rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .rows, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .rows th, .rows td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .rows td:first-child, .rows th:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .rows tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
