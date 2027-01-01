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
  import { courantStrings } from './strings';
  import { ASPECTS, AUTOMATIC, editorModel, exact, LEVELS, shaft, solve, twistOf, uniformRows, WIDTH, type Level } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/courant-1943/VALIDATION.json';

  const t = $derived(courantStrings());
  const shared = $derived(rs());

  let aspectKey = $state('1');
  let levelKey = $state(String(AUTOMATIC));
  let levels = $state.raw<Level[]>([]);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const aspect = $derived(Number(aspectKey));
  const level = $derived(Number(levelKey));
  const reference = $derived(exact(aspect));
  const current = $derived(levels.find((l) => l.level === level) ?? null);
  const xy = $derived(current ? current.field.nodes.flat() : []);
  const cells = $derived(current ? current.field.triangles.flat() : []);
  const values = $derived(current ? current.field.tau.map(([a, b]) => Math.hypot(a, b) * 1000) : null);
  const peak = $derived(values ? values.reduce((m, v) => (v > m ? v : m), 1e-12) : 1);
  const view = $derived([-0.56 * aspect * WIDTH, -0.62 * WIDTH, (0.5 + 0.62) * aspect * WIDTH, 0.62 * WIDTH] as [number, number, number, number]);
  const uniform = $derived(uniformRows(aspect));
  const series = $derived([
    { name: t.uniformName, color: 'var(--rs-plot-ref)', markers: true, points: uniform.rows.map((r) => [Math.log10(r.triangles), (uniform.exactJ - r.j) / uniform.exactJ] as [number, number]) },
    { name: t.delaunayName, color: 'var(--rs-plot-ours)', markers: true, points: levels.map((l) => [Math.log10(l.triangles), l.error] as [number, number]) },
  ]);
  const passed = validation.checks.filter((x) => x.passed).length;
  const cm4 = (j: number) => j * 1e8;

  async function recompute() {
    const id = ++run;
    failed = false;
    try {
      const result = await solve(aspect);
      if (id !== run) return;
      levels = result;
    } catch {
      if (id === run) failed = true;
    }
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.aspect === 'number' && ASPECTS.includes(p.aspect) && String(p.aspect) !== aspectKey) { aspectKey = String(p.aspect); levels = []; recompute(); }
    if (typeof p.level === 'number' && p.level >= 0 && p.level < LEVELS.length) levelKey = String(p.level);
  }

  async function openEditor() {
    exportFailed = false;
    if (!current) return;
    try {
      await openInEditor(editorModel(aspect, current.j, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="courant-1943" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/courant-1943"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ aspect: 1, level: 0 }}>{t.coarsest}</ExperimentLink> · <ExperimentLink params={{ aspect: 4, level: LEVELS.length - 1 }}>{t.finestLong}</ExperimentLink></p>
    <h2>{t.boundTitle}</h2><p>{t.boundText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="courant" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      {#if current}
        <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={3} {values} perCell={true}
          range={{ min: 0, max: peak }} colourMap="sequential" lineWidth={1} title={t.shear} unit="mm"
          {view} height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      {:else}
        <div class="placeholder" aria-hidden="true"></div>
      {/if}
      <section>
        <div class="row"><Segmented label={t.aspect} options={ASPECTS.map((a) => ({ id: String(a), label: `${a} : 1` }))} bind:value={aspectKey} onchange={() => { levels = []; recompute(); }} /></div>
        <div class="row"><Segmented label={t.mesh} options={LEVELS.map((_, i) => ({ id: String(i), label: i === AUTOMATIC ? `${i + 1} · ${t.app}` : String(i + 1) }))} bind:value={levelKey} /></div>
        <p class="hint">{t.meshHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <div class="rs-table-scroll"><table class="levels" data-testid="levels">
          <thead><tr><th>{t.mesh}</th><th>{t.triangles}</th><th>J (cm⁴)</th><th>{t.error}</th></tr></thead>
          <tbody>{#each levels as l (l.level)}<tr class:on={l.level === level}><td>{l.level + 1}</td><td>{l.triangles}</td><td>{num(cm4(l.j), { dp: 3 })}</td><td>{num(100 * l.error, { dp: 3 })} %</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.exactNote.replace('{j}', num(cm4(reference.j), { dp: 4 })).replace('{tau}', num(reference.tauMax * 1000, { dp: 2 }))}</p>
        {#if current}<p class="hint">{t.tauNote}: <strong data-testid="tau">{num(current.tauMax * 1000, { dp: 2 })} mm</strong></p>{/if}
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
        <LineChart {series} xLabel={t.trianglesAxis} yLabel={t.errorAxis} height={200} log xFrom={1} />
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote.replace('{twist}', current ? num((twistOf(shaft(aspect, current.j)) * 180) / Math.PI, { sig: 3 }) : '…')}</p>
        <button class="primary" onclick={openEditor} disabled={!current}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .courant { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .placeholder { height: clamp(12rem, 30dvh, 17rem); border: 1px solid var(--hair); border-radius: 4px; }
  .row { margin: 0.4rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .levels, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .levels th, .levels td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .levels td:first-child, .levels th:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .levels tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
