<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { turnerStrings } from './strings';
  import { benchmark, beamTheoryTip, editorModel, exactTip, grid, precomputed, solve, tipOf, type Mesh, type Result } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/turner-1956/VALIDATION.json';

  const t = $derived(turnerStrings());
  const shared = $derived(rs());
  const meshes = benchmark.meshes as Mesh[];
  const pageMesh = benchmark.pageMesh as Mesh;
  const replayIndex = meshes.findIndex((m) => m[0] === pageMesh[0]);

  let results = $state.raw<(Result | null)[]>(precomputed.frames as Result[]);
  let meshKey = $state(String(replayIndex));
  let field = $state<'vonMises' | 'uy'>('vonMises');
  let scale = $state(60);
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let auto = $state(true);
  let host: HTMLDivElement;
  let run = 0;

  const index = $derived(Number(meshKey));
  const mesh = $derived(meshes[index]);
  const result = $derived(results[index]);
  const geometry = $derived(grid(mesh));
  const displacement = $derived(result ? result.ux.flatMap((ux, k) => [scale * ux, scale * result.uy[k]]) : null);
  const values = $derived(result ? (field === 'vonMises' ? result.vonMises.map((v) => v / 1000) : result.uy.map((v) => 1000 * v)) : []);
  const range = $derived(values.length ? { min: Math.min(0, ...values), max: Math.max(...values, 1e-9) } : { min: 0, max: 1 });
  const rows = $derived(meshes.map((m, i) => {
    const r = results[i];
    const tip = r ? tipOf(r) : Number.NaN;
    return { label: `${m[0]} × ${m[1]}`, triangles: 2 * m[0] * m[1], tip, error: (100 * (tip - exactTip)) / exactTip };
  }));
  const series = $derived([
    { name: t.exact, color: 'var(--rs-plot-ref)', dashed: true, points: rows.map((r) => [r.triangles, 1000 * exactTip] as [number, number]) },
    { name: t.beamTheory, color: 'var(--rs-plot-variant)', dashed: true, points: rows.map((r) => [r.triangles, 1000 * beamTheoryTip] as [number, number]) },
    { name: shared.benchmark.stabileo, color: 'var(--rs-plot-ours)', markers: true, points: rows.filter((r) => Number.isFinite(r.tip)).map((r) => [r.triangles, 1000 * r.tip] as [number, number]) },
  ]);
  const passed = validation.checks.filter((c) => c.passed).length;
  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? shared.replaySource : shared.liveSource);

  function interact() {
    auto = false;
  }

  async function recompute() {
    interact();
    const id = ++run;
    busy = true;
    failed = false;
    try {
      const next: (Result | null)[] = [];
      for (const m of meshes) {
        next.push(await solve(m));
        if (id !== run) return;
      }
      results = next;
      source = 'live';
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function restart() {
    interact();
    run++;
    busy = false;
    failed = false;
    results = precomputed.frames as Result[];
    source = 'replay';
    meshKey = String(replayIndex);
  }

  function setParams(p: Record<string, number | string | boolean>) {
    interact();
    if (typeof p.mesh === 'number' && p.mesh >= 0 && p.mesh < meshes.length) meshKey = String(p.mesh);
    if (p.field === 'vonMises' || p.field === 'uy') field = p.field;
  }

  async function openEditor() {
    interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel(mesh, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(host);
    if (auto) meshKey = '0';
    const timer = setInterval(() => { if (auto && visible) meshKey = String((index + 1) % meshes.length); }, 2200);
    return () => { clearInterval(timer); observer.disconnect(); };
  });
</script>

<ExperimentShell paperId="turner-1956" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/turner-1956"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: (i) => setParams({ mesh: i }), setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <p><ExperimentLink params={{ mesh: 0 }}>{t.coarse}</ExperimentLink> · <ExperimentLink params={{ mesh: 3 }}>{t.fine}</ExperimentLink> · <ExperimentLink params={{ field: 'uy' }}>{t.fields.uy}</ExperimentLink></p>
    <h2>{t.referenceTitle}</h2><p>{t.referenceText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="turner" role="group" aria-label={t.title} onpointerdowncapture={interact} onwheelcapture={interact}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="plan" editorButton={false} xy={geometry.xy} cells={geometry.triangles} cellSize={3} {values} {displacement} deformScale={1}
        perCell={field === 'vonMises'} {range} colourMap="sequential" showMesh={true} title={t.fields[field]} unit={field === 'vonMises' ? 'MPa' : 'mm'}
        view={[-0.6, -3.2, benchmark.beam.length + 0.6, 3.2]} height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <div class="row">
        <Segmented label={t.mesh} options={meshes.map((m, i) => ({ id: String(i), label: `${m[0]}×${m[1]}` }))} bind:value={meshKey} onchange={interact} />
      </div>
      <section>
        <h3>{t.parameters}</h3>
        <Segmented label={t.field} options={(['vonMises', 'uy'] as const).map((id) => ({ id, label: t.fields[id] }))} bind:value={field} onchange={interact} />
        <label class="param"><span>{t.scale} <strong>× {scale}</strong></span>
          <input type="range" min="0" max="120" step="10" bind:value={scale} oninput={interact} /></label>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="results" data-testid="tips">
          <thead><tr><th>{t.mesh}</th><th>{t.triangles}</th><th>{t.tip}</th><th>{t.error}</th></tr></thead>
          <tbody>{#each rows as r, i (r.label)}<tr class:current={i === index}><td>{r.label}</td><td>{r.triangles}</td><td>{num(1000 * r.tip, { dp: 3 })}</td><td>{num(r.error, { dp: 2 })} %</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.exactNote.replace('{exact}', num(1000 * exactTip, { dp: 3 })).replace('{beam}', num(1000 * beamTheoryTip, { dp: 3 }))}</p>
        <LineChart {series} xLabel={t.triangles} yLabel={t.tip} height={200} marker={2 * mesh[0] * mesh[1]} />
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
  .turner { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; margin-top: 0.4rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .results, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .results th, .results td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .results th:first-child, .results td:first-child, .checks td:first-child, .checks th:first-child { text-align: left; white-space: normal; }
  .results tr.current td { font-weight: 600; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
