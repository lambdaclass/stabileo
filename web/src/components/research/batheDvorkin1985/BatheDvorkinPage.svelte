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
  import { batheDvorkin1985Strings } from './strings';
  import { coefficientOf, editorModel, mesh, MESHES, nativeRow, RATIOS, reference, solve, type Solved, type Support } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/bathe-dvorkin-1985/VALIDATION.json';

  const t = $derived(batheDvorkin1985Strings());
  const shared = $derived(rs());

  let support = $state<Support>('hard');
  let distortedKey = $state('regular');
  let nKey = $state('8');
  let ratioKey = $state(String(RATIOS[2]));
  let rows = $state.raw<Solved[]>([]);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const n = $derived(Number(nKey));
  const ratio = $derived(Number(ratioKey));
  const distorted = $derived(distortedKey === 'distorted');
  const exact = $derived(reference(support, ratio));
  const shown = $derived(rows.find((r) => r.plate.n === n) ?? null);
  const geometry = $derived(mesh(n, distorted));
  const xy = $derived(geometry.nodes.flatMap((p) => [p.x, p.y]));
  const cells = $derived(geometry.quads.flat());
  const values = $derived(shown ? shown.w.map((w) => coefficientOf(ratio, w)) : null);
  const peak = $derived(values ? Math.max(...values, 1e-12) : 1);
  const series = $derived([
    { name: t.referenceName, color: 'var(--rs-plot-ref)', dashed: true, points: MESHES.map((m) => [m, exact] as [number, number]) },
    { name: t.ourName, color: 'var(--rs-plot-ours)', markers: true, points: rows.map((r) => [r.plate.n, r.coefficient] as [number, number]) },
  ]);
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    try {
      const result = await solve(MESHES.map((m) => ({ n: m, ratio, support, distorted })));
      if (id !== run) return;
      rows = result;
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function changed() { rows = []; recompute(); }

  function setParams(p: Record<string, number | string | boolean>) {
    if (p.support === 'hard' || p.support === 'clamped') support = p.support;
    if (typeof p.distorted === 'boolean') distortedKey = p.distorted ? 'distorted' : 'regular';
    if (typeof p.ratio === 'number' && RATIOS.includes(p.ratio)) ratioKey = String(p.ratio);
    changed();
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel({ n, ratio, support, distorted }, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="bathe-dvorkin-1985" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/bathe-dvorkin-1985"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ support: 'hard', ratio: RATIOS[0], distorted: false }}>{t.linkThick}</ExperimentLink> · <ExperimentLink params={{ support: 'hard', ratio: RATIOS[3], distorted: false }}>{t.linkThin}</ExperimentLink> · <ExperimentLink params={{ support: 'clamped', ratio: RATIOS[2], distorted: true }}>{t.linkDistorted}</ExperimentLink></p>
    <h2>{t.rankTitle}</h2><p>{t.rankText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="bd" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={4} values={values ?? geometry.nodes.map(() => 0)} displayMode={values ? 'field' : 'geometry'}
        range={{ min: 0, max: peak }} colourMap="sequential" lineWidth={1} title={t.deflection} unit=""
        view={[-0.08, -0.08, 1.62, 1.08]} height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.ratio} options={RATIOS.map((r) => ({ id: String(r), label: `1/${Math.round(1 / r)}` }))} bind:value={ratioKey} onchange={changed} /></div>
        <div class="row"><Segmented label={t.support} options={[{ id: 'hard', label: t.hard }, { id: 'clamped', label: t.clamped }]} bind:value={support} onchange={changed} /></div>
        <div class="row"><Segmented label={t.meshShape} options={[{ id: 'regular', label: t.regular }, { id: 'distorted', label: t.distorted }]} bind:value={distortedKey} onchange={changed} /></div>
        <div class="row"><Segmented label={t.mesh} options={MESHES.map((m) => ({ id: String(m), label: `${m} × ${m}` }))} bind:value={nKey} /></div>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <div class="rs-table-scroll"><table class="rows" data-testid="rows" data-ratio={rows[0]?.plate.ratio ?? ''} aria-busy={busy}>
          <thead><tr><th>{t.mesh}</th><th>{t.coefficient}</th><th>{t.difference}</th></tr></thead>
          <tbody>{#each rows as r (r.plate.n)}<tr class:on={r.plate.n === n}><td>{r.plate.n} × {r.plate.n}</td><td>{num(r.coefficient, { dp: 7 })}</td><td>{num((100 * (r.coefficient - exact)) / exact, { dp: 2 })} %</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{(support === 'hard' ? t.mindlinNote : t.tableNote).replace('{value}', num(exact, { dp: support === 'hard' ? 7 : 5 }))}</p>
        {#if support === 'hard' && !distorted}<p class="hint">{t.replayNote.replace('{value}', num(nativeRow(ratio).at(-1)!, { dp: 7 }))}</p>{/if}
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <LineChart {series} xLabel={t.divisions} yLabel={'w D / (q a⁴)'} height={200} marker={n} />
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
  .bd { min-width: 0; font-size: 0.9rem; }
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
