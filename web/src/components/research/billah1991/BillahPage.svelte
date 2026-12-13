<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { billahStrings } from './strings';
  import {
    B, benchmark, COLLAPSE_WIND, CURVE_END, criticalWind, deadValues, deform, editorModel, geometry, hiddenCell, MODES, MPH, paper, reference,
    replayTorsion, shedding, simulate, sources, totalDamping, type ModeName,
  } from './case';
  import type { ModesReply, ModesRequest } from './modes.worker';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/billah-1991/VALIDATION.json';
  import published from '../../../../../research/case-studies/billah-1991/reference-results/published_comparison.json';

  type Show = 'flutter' | 'dead' | 'modes';
  type Params = { wind: number; zeta: number; logJ: number };
  const defaults = (): Params => ({ wind: 14, zeta: paper.fullModelDamping.value, logJ: 0 });
  const WIND_MAX = 20;
  const FRAME = 0.55;
  const SCALE = 15;
  const VIEW: [number, number, number, number] = [-790, -160, 1000, 110];
  const PHONE_VIEW: [number, number, number, number] = [-790, -140, 800, 100];
  const BELOW = 8;
  const ABOVE = 14;

  const t = $derived(billahStrings());
  const shared = $derived(rs());
  let narrow = $state(false);
  let params = $state<Params>(defaults());
  let show = $state<Show>('flutter');
  let modeName = $state<ModeName>('1-NT');
  let torsion = $state.raw<{ hz: number; shape: number[] }>(replayTorsion());
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let progress = $state<{ hz: number; iteration: number } | null>(null);
  let failed = $state(false);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let worker: Worker | null = null;
  let token = 0;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const playback = new Playback(60, 1800);

  const jScale = $derived(10 ** params.logJ);
  const history = $derived(simulate(params.zeta, params.wind, torsion.hz, 0.5, 240, 0.02, FRAME));
  const trace = $derived(simulate(params.zeta, params.wind, torsion.hz, 0.5, 240, 0.02, 0.1));
  const frame = $derived(history ? Math.min(playback.shown, history.t.length - 1) : 0);
  const alphaDeg = $derived(history ? history.alpha[frame] : 0);
  const critical = $derived(criticalWind(params.zeta, torsion.hz));
  const damping = $derived(totalDamping(params.zeta, params.wind, torsion.hz));
  const efold = $derived(damping === null || damping === 0 ? null : 1 / (Math.abs(damping) * 2 * Math.PI * torsion.hz));
  const windEnd = $derived(CURVE_END * torsion.hz * B);
  const modeShown = $derived(MODES.find((m) => m.name === modeName) ?? MODES[0]);

  const view = $derived.by(() => {
    if (show === 'dead') {
      const top = Math.max(...deadValues);
      return { values: deadValues, perCell: true, range: { min: -top, max: top }, map: 'diverging', title: t.viewerDead, unit: 'MN', disp: null };
    }
    if (show === 'modes') {
      const shape = modeShown.name === '1-NT' && source === 'live' ? torsion.shape : modeShown.shape;
      const d = deform(shape, modeShown.name === '1-NT' ? (5 * Math.PI) / 180 : 1);
      const top = Math.max(1e-9, ...d.uz.map(Math.abs));
      return { values: d.uz, perCell: false, range: { min: -top, max: top }, map: 'diverging', title: t.viewerTwist, unit: 'm', disp: d };
    }
    const d = deform(torsion.shape, (alphaDeg * Math.PI) / 180);
    const peak = history ? Math.max(...history.alpha.map(Math.abs)) : 1;
    const top = Math.max(1e-9, (peak * Math.PI) / 180 * benchmark.geometry.halfWidth);
    return { values: d.uz, perCell: false, range: { min: -top, max: top }, map: 'diverging', title: t.viewerTwist, unit: 'm', disp: d };
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const ms = (u: number, dp = 1) => num(u, { dp });
  const mph = (u: number, dp = 0) => num(u / MPH, { dp });
  const obs = validation.observations;
  const crossWind = obs.torsion1NT.hz * benchmark.geometry.girderDepth / paper.strouhalNumber.value;
  const words = $derived({
    span: num(sources.bridge.mainSpanFt.value), spanM: num(benchmark.geometry.span, { dp: 0 }), side: num(sources.bridge.sideSpanFt.value),
    width: num(sources.bridge.cableSpacingFt.value), depth: num(sources.bridge.girderDepthFt.value),
    wind: num(paper.collapseWindMph.value), f0: num(paper.torsionalFrequencyHz.value, { dp: 2 }), fOnset: num(sources.song2022.torsionalOnsetHz.value, { dp: 2 }),
    shed: num(obs.sheddingAt42MphHz, { dp: 2 }), coef: num(reference.aeroelastic.criticalCoefficientFt, { dp: 2 }), B: num(B, { dp: 2 }),
    I: num(paper.inertiaKgM2PerM.value), rho: num(paper.airDensityKgM3.value, { dp: 2 }), unc: num(paper.figure4.uncertainty, { dp: 3 }),
    r010: num(reference.aeroelastic.table1[2].ratio, { dp: 2 }), end: num(CURVE_END, { dp: 2 }),
    nodes: num(benchmark.nodes.length), members: num(benchmark.elements.length), tower: num(sources.bridge.towerAbovePiersFt.value * 0.3048, { dp: 0 }),
    cableA: num(benchmark.sections.cable.a, { dp: 4 }), girderI: num(2 * benchmark.sections.girder.iy, { dp: 2 }), mass: num(benchmark.mass.total * 1000, { dp: 0 }),
    H: num(obs.deadLoad.cableHorizontalKN[0] / 1000, { dp: 1 }), Hs: num(obs.deadLoad.staticsKN / 1000, { dp: 1 }),
    nt: num(obs.torsion1NT.hz, { dp: 3 }), noTies: num(obs.torsion1NT.withoutTiesHz, { dp: 3 }),
    ucrit: ms(criticalWind(0.005, obs.torsion1NT.hz)!), ucritMph: mph(criticalWind(0.005, obs.torsion1NT.hz)!),
    u: ms(defaults().wind, 0), uMph: mph(defaults().wind),
    efold: num(1 / (Math.abs(totalDamping(0.005, defaults().wind, obs.torsion1NT.hz)!) * 2 * Math.PI * obs.torsion1NT.hz), { dp: 0 }),
    cross: ms(crossWind), crossMph: mph(crossWind), ratio: num(obs.sheddingAt42MphHz / obs.torsion1NT.hz, { dp: 1 }),
  });

  const sampleWinds = Array.from({ length: 201 }, (_, k) => (WIND_MAX * k) / 200);
  const dampingSeries = (hz: number) => sampleWinds.flatMap((u) => {
    const d = totalDamping(params.zeta, u, hz);
    return d === null ? [] : [[u, d] as [number, number]];
  });
  const dampingChart = $derived<Series[]>([
    { name: fill(t.seriesThis, { f: num(torsion.hz, { dp: 3 }) }), color: 'var(--rs-plot-ours)', points: dampingSeries(torsion.hz) },
    { name: t.seriesPaper, color: 'var(--rs-plot-ref)', points: dampingSeries(paper.torsionalFrequencyHz.value), dashed: true },
  ]);
  const twistChart = $derived<Series[]>(history ? [{ name: t.seriesTwist, color: 'var(--rs-plot-ours)', points: trace!.t.map((s, k) => [s, trace!.alpha[k]] as [number, number]) }] : []);
  const freqChart = $derived<Series[]>([
    { name: t.seriesShedding, color: 'var(--rs-plot-ref)', points: [[0, 0], [WIND_MAX, shedding(WIND_MAX)]] },
    { name: t.seriesTorsion, color: 'var(--rs-plot-ours)', points: [[0, torsion.hz], [WIND_MAX, torsion.hz]] },
    { name: t.seriesVertical, color: 'var(--rs-plot-axis)', points: MODES.filter((m) => m.name !== '1-NT').flatMap((m) => [[0, m.hz], [WIND_MAX, m.hz], [NaN, NaN]] as [number, number][]) },
    { name: t.collapseWind, color: 'var(--fg-2)', points: [[COLLAPSE_WIND, 0], [COLLAPSE_WIND, shedding(WIND_MAX)]], dashed: true },
  ]);

  const sourceText = $derived(busy && progress ? fill(t.computing, { k: num(progress.iteration), f: num(progress.hz, { dp: 4 }) }) : source === 'replay' ? `${t.sourceReplayModes} · ${fill(t.replayNote, { u: ms(params.wind, 0) })}` : t.sourceLiveModes);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  function interact() {
    playback.interact();
  }

  function newHistory() {
    interact();
    playback.setCount(history?.t.length ?? 1);
    playback.shown = Math.max(0, (history?.t.length ?? 1) - 1);
  }

  function stopWorker() {
    worker?.terminate();
    worker = null;
  }

  function workerFailed() {
    stopWorker();
    busy = false;
    progress = null;
    failed = true;
  }

  function requestModes() {
    interact();
    clearTimeout(debounce);
    const id = ++token;
    if (params.logJ === 0) {
      stopWorker();
      busy = false;
      progress = null;
      failed = false;
      torsion = replayTorsion();
      source = 'replay';
      newHistory();
      return;
    }
    debounce = setTimeout(() => {
      busy = true;
      failed = false;
      progress = null;
      worker ??= new Worker(new URL('./modes.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = () => { if (id === token) workerFailed(); };
      worker.onmessage = ({ data }: MessageEvent<ModesReply>) => {
        if (data.token !== token) return;
        if ('progress' in data) progress = data.progress;
        else if ('result' in data) {
          torsion = data.result;
          source = 'live';
          busy = false;
          progress = null;
          newHistory();
        } else {
          workerFailed();
        }
      };
      worker.postMessage({ jScale, start: torsion.shape, token: id } satisfies ModesRequest);
    }, 250);
  }

  function slideWind(e: Event & { currentTarget: HTMLInputElement }) {
    params.wind = Number(e.currentTarget.value);
    newHistory();
  }

  function slideZeta(e: Event & { currentTarget: HTMLInputElement }) {
    params.zeta = Number(e.currentTarget.value);
    newHistory();
  }

  function slideJ(e: Event & { currentTarget: HTMLInputElement }) {
    params.logJ = Number(e.currentTarget.value);
    requestModes();
  }

  function seek(e: Event & { currentTarget: HTMLInputElement }) {
    playback.seek(Number(e.currentTarget.value));
  }

  function restart() {
    token++;
    stopWorker();
    clearTimeout(debounce);
    busy = false;
    progress = null;
    failed = false;
    exportFailed = false;
    params = defaults();
    show = 'flutter';
    modeName = '1-NT';
    torsion = replayTorsion();
    source = 'replay';
    playback.auto = true;
    playback.setCount(simulate(params.zeta, params.wind, torsion.hz, 0.5, 240, 0.02, FRAME)?.t.length ?? 1);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    interact();
    if (q.show === 'flutter' || q.show === 'dead' || q.show === 'modes') show = q.show;
    if (typeof q.wind === 'number' && Number.isFinite(q.wind)) params.wind = Math.min(WIND_MAX, Math.max(0, q.wind));
    if (typeof q.zeta === 'number' && Number.isFinite(q.zeta)) params.zeta = Math.min(0.03, Math.max(0, q.zeta));
    if (typeof q.logJ === 'number' && Number.isFinite(q.logJ)) {
      params.logJ = Math.min(5, Math.max(0, Math.round(q.logJ * 2) / 2));
      requestModes();
    }
    if ('wind' in q || 'zeta' in q) newHistory();
    if (show === 'flutter' && 'wind' in q) {
      playback.shown = 0;
      playback.play();
    }
  }

  async function openEditor() {
    interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel(jScale, { model: `${shared.notDesign} · ${t.modelName}`, load: t.loadCase, material: t.material, sections: t.sectionNames }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(history?.t.length ?? 1);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { token++; clearTimeout(debounce); worker?.terminate(); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });
</script>

<ExperimentShell paperId="billah-1991" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/billah-1991"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: () => interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.bridgeTitle}</h2><p>{fill(t.bridgeText, words)}</p>
    <h2>{t.dayTitle}</h2><p>{fill(t.dayText, words)}</p>
    <h2>{t.paperTitle}</h2><p>{fill(t.paperText, words)}</p>
    <h2>{t.flutterTitle}</h2><p>{fill(t.flutterText, words)}</p>
    <h2>{t.tableTitle}</h2><p>{fill(t.tableText, words)}</p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p>
    <h2>{t.modesTitle}</h2><p>{fill(t.modesText, words)}</p>
    <p><ExperimentLink params={{ show: 'modes' }}>{t.shows.modes}</ExperimentLink> · <ExperimentLink params={{ show: 'dead' }}>{t.shows.dead}</ExperimentLink></p>
    <h2>{t.runTitle}</h2><p>{fill(t.runText, words)}</p><p>{t.stiffText}</p>
    <p>
      <ExperimentLink params={{ show: 'flutter', wind: BELOW, zeta: 0.005, logJ: 0 }}>{fill(t.tryBelow, { u: num(BELOW) })}</ExperimentLink> ·
      <ExperimentLink params={{ show: 'flutter', wind: ABOVE, zeta: 0.005, logJ: 0 }}>{fill(t.tryAbove, { u: num(ABOVE) })}</ExperimentLink> ·
      <ExperimentLink params={{ show: 'flutter', zeta: 0.02 }}>{t.tryDamped}</ExperimentLink> ·
      <ExperimentLink params={{ show: 'flutter', logJ: 4 }}>{t.tryStiff}</ExperimentLink>
    </p>
    <h2>{t.resonanceTitle}</h2><p>{fill(t.resonanceText, words)}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{fill(t.limitsText, words)}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="tacoma" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.show} options={(['flutter', 'dead', 'modes'] as Show[]).map((s) => ({ id: s, label: t.shows[s] }))} bind:value={show} onchange={interact} />
      {#if show === 'modes'}
        <Segmented label={t.modeLabel} options={MODES.map((m) => ({ id: m.name, label: m.name }))} bind:value={modeName} onchange={interact} />
      {/if}
      <StabileoViewer plane="elevation" editorButton={false} xy={geometry.xy} depth={geometry.depth} cells={geometry.cells} cellSize={2} values={view.values} perCell={view.perCell}
        range={view.range} colourMap={view.map} title={view.title} unit={view.unit} displacement={view.disp?.inPlane ?? null} depthDisplacement={view.disp?.depth ?? null}
        deformScale={SCALE} lineWidth={2} view={narrow ? PHONE_VIEW : VIEW} hideCell={hiddenCell} initialProjection="orbit"
        status={show === 'flutter'
          ? [{ label: t.statusWind, value: `${ms(params.wind)} m/s` }, { label: t.statusTwist, value: `${num(alphaDeg, { dp: 1 })}°` }, { label: t.statusTime, value: `${num(history?.t[frame] ?? 0, { dp: 0 })} s` }]
          : show === 'modes' ? [{ label: t.statusMode, value: `${num(modeShown.name === '1-NT' ? torsion.hz : modeShown.hz, { dp: 3 })} Hz` }] : []}
        height="clamp(16rem, 42dvh, 26rem)" ariaLabel={t.alt} oninteract={interact} />
      <p class="hint">{show === 'dead' ? t.viewerDeadNote : fill(show === 'modes' ? t.viewerModesNote : t.viewerFlutterNote, { scale: num(SCALE) })}</p>
      {#if show === 'flutter' && history}
        <div class="row time">
          <button onclick={() => (playback.playing ? playback.pause() : playback.play())}>{playback.playing ? t.pause : t.play}</button>
          <label class="param"><span>{t.time} <strong>{num(history.t[frame], { dp: 0 })} s</strong></span>
            <input type="range" min="0" max={history.t.length - 1} step="1" value={frame} oninput={seek} aria-label={t.time} /></label>
        </div>
      {/if}
      <section>
        <label class="param"><span>{t.windLabel} <strong data-testid="wind">{ms(params.wind)} m/s</strong> <span class="tag">{`(${mph(params.wind)} mph)`}</span></span>
          <input type="range" min="0" max={WIND_MAX} step="0.1" value={params.wind} oninput={slideWind} /></label>
        <label class="param"><span>{t.dampingLabel} <strong data-testid="zeta">{num(params.zeta, { dp: 3 })}</strong></span>
          <input type="range" min="0" max="0.03" step="0.001" value={params.zeta} oninput={slideZeta} /></label>
        <label class="param"><span>{t.stiffnessLabel} <strong data-testid="stiffness">×{num(jScale, { sig: 2 })}</strong> <span class="tag">{fill(t.stiffnessHint, { j: num(2 * benchmark.sections.girder.j * jScale, { sig: 3 }), mult: num(jScale, { sig: 2 }) })}</span></span>
          <input type="range" min="0" max="5" step="0.5" value={params.logJ} oninput={slideJ} disabled={busy} /></label>
        <div class="row"><button onclick={restart}>{t.restart}</button></div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.readFrequency}</dt><dd data-testid="frequency">{num(torsion.hz, { dp: 4 })} Hz</dd>
          <dt>{t.readCritical}</dt><dd data-testid="critical">{critical === null ? t.noCritical : `${ms(critical)} m/s (${mph(critical)} mph)`}</dd>
          <dt>{t.readDamping}</dt><dd data-testid="damping">{damping === null ? fill(t.beyond, { end: num(CURVE_END, { dp: 2 }) }) : num(damping, { dp: 4 })}</dd>
          <dt>{t.readGrowth}</dt><dd>{damping === null || efold === null ? '…' : fill(damping < 0 ? t.growsEvery : t.decaysEvery, { s: num(efold, { dp: 0 }) })}</dd>
        </dl>
        <p class="hint">{t.flutterNote}</p>
      </section>
      <section>
        <h3>{t.chartDampingTitle}</h3>
        <LineChart series={dampingChart} dataTable xLabel={t.chartDampingX} yLabel={t.chartDampingY} height={220} rules={[{ y: 0, text: t.zeroRule }]} marker={params.wind} point={damping === null ? null : [params.wind, damping]} xFrom={0} />
        {#if damping === null}<p class="hint">{fill(t.beyondNote, { end: num(CURVE_END, { dp: 2 }), u: ms(windEnd) })}</p>{/if}
      </section>
      {#if history}
        <section>
          <h3>{t.chartTwistTitle}</h3>
          <LineChart series={twistChart} xLabel={t.chartTwistX} yLabel={t.chartTwistY} height={200} marker={history.t[frame]} xFrom={0} />
        </section>
      {/if}
      <section>
        <h3>{t.chartFreqTitle}</h3>
        <LineChart series={freqChart} dataTable xLabel={t.chartFreqX} yLabel={t.chartFreqY} height={240} point={[params.wind, shedding(params.wind)]} xFrom={0} />
        <p class="hint">{t.freqNote}</p>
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
  .tacoma { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  .time { flex-wrap: nowrap; }
  .time .param { flex: 1; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .readout { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 0.75rem; margin: 0; font-size: 0.85rem; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  button { min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .tag { color: var(--fg-2); font-size: 0.75rem; font-weight: 400; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
