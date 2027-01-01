<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num, sci } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { chapelleStrings } from './strings';
  import { editorModel, exponent, MESHES, octant, project, ring, solve, THICKNESSES, type Family, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/chapelle-1998/VALIDATION.json';

  const t = $derived(chapelleStrings());
  const shared = $derived(rs());

  let endsKey = $state('free');
  let family = $state<Family>('curved');
  let nKey = $state('16');
  let tKey = $state(String(THICKNESSES[1]));
  let runs = $state.raw<Solved[]>([]);
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const clamped = $derived(endsKey === 'clamped');
  const n = $derived(Number(nKey));
  const thickness = $derived(Number(tKey));
  const shell = $derived(octant(family, n, thickness, clamped));
  const shown = $derived(runs.find((r) => r.t === thickness) ?? null);
  const xy = $derived(shell.xyz.flatMap((p) => project(p)));
  const values = $derived(shown ? shell.xyz.map((p, k) => (shown.u[3 * k + 1] * p[1] + shown.u[3 * k + 2] * p[2]) * thickness ** (clamped ? 1 : 3)) : null);
  const peak = $derived(values ? Math.max(...values.map(Math.abs), 1e-30) : 1);
  const displacement = $derived.by(() => {
    if (!shown) return null;
    const big = Math.max(...shown.u.map(Math.abs), 1e-30);
    return shell.xyz.flatMap((p, k) => {
      const s = 0.15 / big;
      const [a, b] = project([p[0] + s * shown.u[3 * k], p[1] + s * shown.u[3 * k + 1], p[2] + s * shown.u[3 * k + 2]]);
      const [c, d] = project(p);
      return [a - c, b - d];
    });
  });
  const rho = $derived(runs.length === THICKNESSES.length ? runs.slice(1).map((r, i) => exponent(runs[i], r)) : []);
  const target = $derived(clamped ? 1 : 3);
  const series = $derived([
    { name: t.slopeName.replace('{rho}', String(target)), color: 'var(--rs-plot-ref)', dashed: true, points: runs.length ? THICKNESSES.map((h) => [-Math.log10(h), Math.log10(runs[0].w) + target * (Math.log10(runs[0].t) - Math.log10(h))] as [number, number]).map(([x, y]) => [x, 10 ** y] as [number, number]) : [] },
    { name: t.ourName, color: 'var(--rs-plot-ours)', markers: true, points: runs.map((r) => [-Math.log10(r.t), r.w] as [number, number]) },
  ]);
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    failed = false;
    try {
      const out: Solved[] = [];
      const [f, m, c] = [family, n, clamped];
      for (const h of THICKNESSES) {
        if (id !== run) return;
        out.push(await solve(f, m, h, c));
      }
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
    if (p.ends === 'free' || p.ends === 'clamped') endsKey = p.ends;
    if (p.family === 'curved' || p.family === 'mitc4') family = p.family;
    changed();
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(n, thickness, clamped, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="chapelle-1998" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/chapelle-1998"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ ends: 'free' }}>{t.free}</ExperimentLink> · <ExperimentLink params={{ ends: 'clamped' }}>{t.clamped}</ExperimentLink></p>
    <h2>{t.lockingTitle}</h2><p>{t.lockingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="chapelle" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} cells={shell.cells} cellSize={4} values={values ?? shell.xyz.map(() => 0)} displayMode={values ? 'field' : 'geometry'}
        {displacement} deformScale={1} range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={1} title={clamped ? t.scaledMembrane : t.scaledBending} unit=""
        height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.ends} options={[{ id: 'free', label: t.free }, { id: 'clamped', label: t.clamped }]} bind:value={endsKey} onchange={changed} /></div>
        <div class="row"><Segmented label={t.element} options={[{ id: 'curved', label: t.curved }, { id: 'mitc4', label: t.mitc4 }]} bind:value={family} onchange={changed} /></div>
        <div class="row"><Segmented label={t.mesh} options={MESHES.map((m) => ({ id: String(m), label: `${m} × ${m}` }))} bind:value={nKey} onchange={changed} /></div>
        <div class="row"><Segmented label={t.thickness} options={THICKNESSES.map((h) => ({ id: String(h), label: `t = ${h}` }))} bind:value={tKey} /></div>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <div class="rs-table-scroll"><table class="rows" data-testid="rows" aria-busy={busy}>
          <thead><tr><th>t</th><th>w</th><th>{clamped ? 't w' : 't³ w'}</th></tr></thead>
          <tbody>{#each runs as r (r.t)}{@const a = sci(r.w, 5, publicI18n.locale)}{@const b = sci(r.w * r.t ** (clamped ? 1 : 3), 5, publicI18n.locale)}<tr class:on={r.t === thickness}><td>{r.t}</td><td>{a.mantissa} × 10<sup>{a.exp}</sup></td><td>{b.mantissa} × 10<sup>{b.exp}</sup></td></tr>{/each}</tbody>
        </table></div>
        <p class="hint" data-testid="rho">{rho.length ? t.rhoLine.replace('{a}', num(rho[0], { dp: 4 })).replace('{b}', num(rho[1], { dp: 4 })).replace('{target}', String(target)) : '…'}</p>
        {#if !clamped}<p class="hint">{t.ringNote.replace('{value}', num(ring(THICKNESSES[2]), { sig: 5 }))}</p>{/if}
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <LineChart {series} xLabel={t.thinAxis} yLabel={t.displacementAxis} height={200} log xFrom={2} />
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
  .chapelle { min-width: 0; font-size: 0.9rem; }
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
