<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import ResearchLink from '../ResearchLink.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num, qty } from '../shell/format';
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { jakobsenStrings } from './strings';
  import {
    defaults, editorModel, gridRow, hand, mesh, MESHES, paper, pressureAt, REPLAY_MESHES, replay, replayRun, SECTION, SKEWS, solve, WATER,
    type Field, type Mesh, type Params, type Run,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/jakobsen-1994/VALIDATION.json';
  import published from '../../../../../research/case-studies/jakobsen-1994/reference-results/published_comparison.json';

  const t = $derived(jakobsenStrings());
  const shared = $derived(rs());
  const VIEW: [number, number, number, number] = [-0.25, -0.55, 6.45, 2.25];
  const PHONE_VIEW: [number, number, number, number] = [-0.25, -1.6, 6.45, 2.25];
  const HEAD_MIN = 10;
  const HEAD_MAX = 110;
  let narrow = $state(false);

  let params = $state<Params>(defaults());
  let field = $state<Field>('tau');
  let live = $state.raw<{ n: number; skew: number; mesh: Mesh; run: Run } | null>(null);
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(1400, 2200);

  const frames = new Map<number, { mesh: Mesh; run: Run }>();
  const frameAt = (n: number) => {
    let f = frames.get(n);
    if (!f) frames.set(n, (f = { mesh: mesh(n, 0), run: replayRun(n) }));
    return f;
  };

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const frameN = $derived(REPLAY_MESHES[Math.min(playback.shown, REPLAY_MESHES.length - 1)]);
  const shownN = $derived(source === 'live' && live ? live.n : frameN);
  const shownSkew = $derived(source === 'live' && live ? live.skew : 0);
  const view = $derived(source === 'live' && live ? live : frameAt(frameN));
  const run = $derived(view.run);
  let meshKey = $state(String(REPLAY_MESHES[0]));
  $effect(() => {
    meshKey = String(source === 'live' && live ? live.n : frameN);
  });
  const skewControl = $derived(replaying ? 0 : params.skew);
  const p = $derived(pressureAt(params.head));

  const exactAtColumn = $derived(SECTION.midspanX - run.firstX);
  const wallEnd = hand.wallEndShear;
  const values = $derived(field === 'tau' ? run.tau.map((v) => (v * p) / 1000) : run.local.map((v) => v ?? 0));
  const tauRange = $derived((6 * p) / 1000);
  const range = $derived(field === 'tau' ? { min: -tauRange, max: tauRange } : { min: 0, max: Math.max(50, ...values) });

  const kn = (perKPa: number, dp = 0) => qty(perKPa * p, 'kN/m', { dp });
  const pct = (v: number, dp = 0) => `${num(100 * v, { dp })} %`;
  const signed = (v: number) => `${v > 0 ? '+' : ''}${num(100 * v, { dp: 0 })}`;
  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const deg = (d: number) => `${d > 0 ? '+' : ''}${num(d)}°`;

  const obs = validation.observations;
  const skew1 = obs.skewed.find((s) => s.skewDeg === -30 && s.n === 1)!;
  const skew4 = obs.skewed.find((s) => s.skewDeg === -30 && s.n === 4)!;
  const c = paper.collins;
  const nf = paper.nafems;
  const words = $derived({
    short: num(c.depthShortfallM.value), cost: num(c.structureCostMUSD.value), loss: num(c.totalLossMUSD.value),
    height: num(c.heightM.value), cells: num(c.cells.value), radius: num(c.cellRadiusM.value), shafts: num(c.shafts.value), tricells: num(c.tricells.value),
    code: num(c.codeHeadM.value), inquiry: num(100 * nf.inquiryUnderprediction.value), predicted: num(c.predictedHeadM.value), failure: num(c.failureHeadM.value),
    extra: num(c.extraHeadM.value), required: num(c.requiredHeadM.value), factored: num(c.factoredHeadM.value),
    axial: num(nf.convergedNodalForces.axialN, { dp: 2 }), moment: num(nf.convergedNodalForces.momentNm, { dp: 2 }),
    gauss: num(100 * nf.distortedMeshErrorAtGaussSection.value), design: num(100 * nf.distortedMeshErrorAtDesignSection.value),
    rho: num(WATER.densityKgM3), basic: num(100 * obs.basicMesh.overWallEnd), fine: num(100 * obs.finest.overWallEnd, { dp: 1 }),
    skew: num(-30), own1: signed(skew1.ownError), end1: signed(skew1.wallEndError), own4: signed(skew4.ownError), end4: signed(skew4.wallEndError),
    eta1: num(100 * (obs.basicMesh.eta ?? 0)), eta32: num(100 * (obs.finest.eta ?? 0)),
    fineLow: num((100 * gridRow(-30).at(-1)!.first) / wallEnd), fineHigh: num((100 * gridRow(30).at(-1)!.first) / wallEnd),
  });

  const rows = $derived([
    { id: 'read', value: kn(run.first) },
    { id: 'exact', value: kn(exactAtColumn) },
    { id: 'end', value: kn(wallEnd) },
    { id: 'ratio', value: pct(run.first / wallEnd) },
    { id: 'axial', value: kn(run.axial) },
    { id: 'moment', value: qty(run.moment * p, 'kN·m/m', { dp: 0 }) },
    { id: 'eta', value: run.eta === null ? '—' : pct(run.eta, 1) },
  ] as const);

  const series = $derived.by((): Series[] => {
    const row = gridRow(shownSkew);
    const lg = (n: number) => Math.log2(n);
    const out: Series[] = [
      { name: t.seriesEnd, color: 'var(--rs-plot-axis)', points: [[0, 1], [5, 1]], dashed: true },
      { name: t.seriesExact, color: 'var(--rs-plot-exact)', points: row.map((r) => [lg(r.n), (SECTION.midspanX - r.firstX) / wallEnd] as [number, number]), dashed: true },
      { name: t.seriesSkew, color: 'var(--rs-plot-ours)', points: row.map((r) => [lg(r.n), r.first / wallEnd] as [number, number]), markers: true },
    ];
    if (shownSkew !== 0) out.splice(1, 0, { name: t.seriesStraight, color: 'var(--rs-plot-ref)', points: gridRow(0).map((r) => [lg(r.n), r.first / wallEnd] as [number, number]) });
    return out;
  });
  const chartPoint = $derived<[number, number]>([Math.log2(shownN), run.first / wallEnd]);

  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? `${shared.replaySource} · ${t.replayNote}` : shared.liveSource);
  const passed = validation.checks.filter((x) => x.passed).length;
  const comparison = published.checks;
  const comparisonNames = $derived(t.comparisonNames);

  async function recompute() {
    adopt();
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const { n, skew } = $state.snapshot(params);
    busy = true;
    failed = false;
    try {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      if (id !== request) return;
      const next = await solve(n, skew);
      if (id !== request) return;
      live = { n, skew, ...next };
      source = 'live';
    } catch {
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  function changed(delay = 0) {
    playback.interact();
    clearTimeout(debounce);
    debounce = setTimeout(recompute, delay);
  }

  let adopted = false;
  function adopt() {
    if (!adopted && source === 'replay') params.n = frameN;
    adopted = true;
  }

  function pickMesh() {
    adopt();
    params.n = Number(meshKey);
    changed();
  }

  function slideSkew(e: Event & { currentTarget: HTMLInputElement }) {
    adopt();
    params.skew = Number(e.currentTarget.value);
    changed(150);
  }

  function slideHead(e: Event & { currentTarget: HTMLInputElement }) {
    playback.interact();
    params.head = Number(e.currentTarget.value);
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    exportFailed = false;
    params = defaults();
    adopted = false;
    field = 'tau';
    live = null;
    source = 'replay';
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    if (q.field === 'tau' || q.field === 'error') field = q.field;
    adopt();
    if (typeof q.n === 'number' && MESHES.includes(q.n)) params.n = q.n;
    if (typeof q.skew === 'number' && SKEWS.includes(q.skew)) params.skew = q.skew;
    if ('n' in q || 'skew' in q) recompute();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      const at = source === 'live' && live ? { ...params, n: live.n, skew: live.skew } : { ...params, n: shownN, skew: 0 };
      await openInEditor(editorModel(at, { model: `${shared.notDesign} · ${t.modelName}`, load: t.loadCase, material: t.material }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(REPLAY_MESHES.length);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });
</script>

<ExperimentShell paperId="jakobsen-1994" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/jakobsen-1994"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} {comparisonNames}
  actions={{ goToStep: () => playback.interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.accidentTitle}</h2><p>{fill(t.accidentText, words)}</p>
    <h2>{t.structureTitle}</h2><p>{fill(t.structureText, words)}</p>
    <h2>{t.causeTitle}</h2><p>{fill(t.causeText, words)}</p>
    <h2>{t.torontoTitle}</h2><p>{fill(t.torontoText, words)}</p>
    <h2>{t.trapTitle}</h2><p>{fill(t.trapText, words)}</p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p>
    <h2>{t.readTitle}</h2><p>{fill(t.readText, words)}</p>
    <p><ExperimentLink params={{ n: 1, skew: 0 }}>{t.tryBasic}</ExperimentLink> · <ExperimentLink params={{ n: 32, skew: 0 }}>{t.tryFine}</ExperimentLink></p>
    <h2>{t.skewTitle}</h2><p>{fill(t.skewText, words)}</p>
    <p><ExperimentLink params={{ n: 4, skew: -30 }}>{t.trySkewed}</ExperimentLink></p>
    <h2>{t.errorTitle}</h2><p>{t.errorText1} <ResearchLink to="/research/benchmarks/zienkiewicz-zhu-1987">{t.errorLink}</ResearchLink>{fill(t.errorText2, words)}</p>
    <p><ExperimentLink params={{ field: 'error' }}>{t.tryError}</ExperimentLink></p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <p><ExperimentLink params={{ n: 1, skew: 0 }}>{t.tryBasic}</ExperimentLink> · <ExperimentLink params={{ n: 32, skew: 0 }}>{t.tryFine}</ExperimentLink> · <ExperimentLink params={{ n: 4, skew: -30 }}>{t.trySkewed}</ExperimentLink> · <ExperimentLink params={{ field: 'error' }}>{t.tryError}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="sleipner" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.field} options={(['tau', 'error'] as Field[]).map((f) => ({ id: f, label: t.fields[f] }))} bind:value={field} onchange={() => playback.interact()} />
      <StabileoViewer plane="plan" editorButton={false} xy={view.mesh.xy} cells={view.mesh.triangles} cellSize={3} {values} perCell
        {range} colourMap={field === 'tau' ? 'diverging' : 'sequential'} title={t.viewerTitle[field]} unit={t.fieldUnits[field]} showMesh={!narrow && view.mesh.triangles.length <= 1000} lineWidth={1}
        view={narrow ? PHONE_VIEW : VIEW}
        status={[{ label: t.statusMesh, value: `${num(shownN)} × ${num(shownN)}` }, { label: t.statusRead, value: kn(run.first) }]}
        height="clamp(15rem, 40dvh, 24rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{t.viewerNote}</p>
      <section>
        <Segmented label={t.mesh} options={MESHES.map((n) => ({ id: String(n), label: num(n) }))} bind:value={meshKey} onchange={pickMesh} />
        <p class="hint" data-testid="triangles">{fill(t.meshNote, { tris: num(view.mesh.triangles.length / 3) })}</p>
        <label class="param"><span>{t.skew} <strong data-testid="skew">{deg(skewControl)}</strong></span>
          <input type="range" min={SKEWS[0]} max={SKEWS[SKEWS.length - 1]} step="5" value={skewControl} oninput={slideSkew} /></label>
        <p class="hint">{fill(t.skewNote, { offset: num(SECTION.thickness * Math.tan((skewControl * Math.PI) / 180), { dp: 2 }) })}</p>
        <label class="param"><span>{t.head} <strong data-testid="head">{qty(params.head, 'm')}</strong></span>
          <input type="range" min={HEAD_MIN} max={HEAD_MAX} step="1" value={params.head} oninput={slideHead} /></label>
        <p class="hint">{fill(t.headNote, { p: num(p, { dp: 0 }), failure: num(WATER.failureHeadM) })}</p>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="results" data-testid="readout" aria-busy={busy}>
          <thead><tr><th>{t.quantity}</th><th>{t.value}</th></tr></thead>
          <tbody>{#each rows as r (r.id)}<tr data-row={r.id}><td>{t.rows[r.id]}</td><td data-testid={`row-${r.id}`}>{r.value}</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.resultsNote}</p>
        <LineChart {series} dataTable xLabel={t.chartX} yLabel={t.chartY} height={240} point={chartPoint} />
        <p class="hint">{t.chartNote}</p>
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
  .sleipner { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button { min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .results, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .results th, .results td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .results th, .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .results th:first-child, .results td:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
