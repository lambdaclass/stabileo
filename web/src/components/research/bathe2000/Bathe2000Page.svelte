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
  import { bathe2000Strings } from './strings';
  import { editorModel, FAMILIES, LIVE, nodesOf, octant, project, reference, solve, THICKNESSES, type Family, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/bathe-2000/VALIDATION.json';

  const t = $derived(bathe2000Strings());
  const shared = $derived(rs());
  const COLOURS = ['var(--rs-plot-ref)', 'var(--rs-plot-ours)', 'var(--st-warning, #b7791f)'];

  let family = $state<Family>('curved');
  let tKey = $state(String(THICKNESSES[2]));
  let runs = $state.raw<Solved[]>([]);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const thickness = $derived(Number(tKey));
  const meshes = $derived(LIVE[family]);
  const shownN = $derived(meshes[1]);
  const shell = $derived(octant(family, shownN, thickness));
  const shown = $derived(runs.find((r) => r.t === thickness && r.n === shownN) ?? null);
  const xy = $derived(shell.xyz.flatMap((p) => project(p)));
  const values = $derived(shown ? shell.xyz.map((p, k) => {
    const g = Math.hypot(p[0], p[1], p[2]);
    return ((shown.u[3 * k] * p[0] - shown.u[3 * k + 1] * p[1] + shown.u[3 * k + 2] * p[2]) / g) * thickness;
  }) : null);
  const peak = $derived(values ? Math.max(...values.map(Math.abs), 1e-30) : 1);
  const errorOf = (r: Solved) => Math.abs(r.scaled - reference(r.t)) / reference(r.t);
  const series = $derived(THICKNESSES.map((h, i) => ({
    name: `t/L = 1/${Math.round(1 / h)}`, color: COLOURS[i], markers: true,
    points: runs.filter((r) => r.t === h).map((r) => [Math.log10(nodesOf(r.family, r.n)), Math.max(errorOf(r), 1e-9)] as [number, number]),
  })));
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    try {
      const out: Solved[] = [];
      for (const h of THICKNESSES) for (const n of LIVE[family]) out.push(await solve(family, n, h));
      if (id !== run) return;
      runs = out;
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function changed() { runs = []; recompute(); }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.family === 'string' && (FAMILIES as string[]).includes(p.family)) { family = p.family as Family; changed(); }
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(16, thickness, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="bathe-2000" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/bathe-2000"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ family: 'curved' }}>{t.families.curved}</ExperimentLink> · <ExperimentLink params={{ family: 'mitc4' }}>{t.families.mitc4}</ExperimentLink> · <ExperimentLink params={{ family: 'mitc9' }}>{t.families.mitc9}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="bathe2000" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} cells={shell.cells} cellSize={4} values={values ?? shell.xyz.map(() => 0)} displayMode={values ? 'field' : 'geometry'}
        range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={1} title={t.field} unit=""
        height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.element} options={FAMILIES.map((f) => ({ id: f, label: t.families[f] }))} bind:value={family} onchange={changed} /></div>
        <div class="row"><Segmented label={t.thickness} options={THICKNESSES.map((h) => ({ id: String(h), label: `1/${Math.round(1 / h)}` }))} bind:value={tKey} /></div>
        <p class="hint">{t.meshHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <div class="rs-table-scroll"><table class="rows" data-testid="rows" aria-busy={busy}>
          <thead><tr><th>{t.nodes}</th>{#each THICKNESSES as h (h)}<th>1/{Math.round(1 / h)}</th>{/each}</tr></thead>
          <tbody>{#each meshes as n (n)}<tr class:on={n === shownN}><td>{nodesOf(family, n)}</td>{#each THICKNESSES as h (h)}{@const r = runs.find((x) => x.t === h && x.n === n)}<td>{r ? `${num(100 * errorOf(r), { dp: 2 })} %` : '…'}</td>{/each}</tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.referenceNote}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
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
  .bathe2000 { min-width: 0; font-size: 0.9rem; }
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
