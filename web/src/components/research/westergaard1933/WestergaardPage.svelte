<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import Sci from '../shell/Sci.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num } from '../shell/format';
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { westergaardStrings } from './strings';
  import {
    baseStress, beamPeriod, clamp, cn, COLUMNS, combine, DEFAULT, DEFORM_SCALE, ellipse, FRAMES, FT, GAMMA_W, linearBase, live, mesh, MODES, parabola, phase,
    pressure, RANGES, replay, replayRun, resonanceDepth, ROWS, series, wasm, type Run, type Settings,
  } from './case';
  import validation from '../../../../../research/benchmarks/westergaard-1933/VALIDATION.json';
  import published from '../../../../../research/benchmarks/westergaard-1933/reference-results/published_comparison.json';

  type View = 'stress' | 'mode1' | 'mode2' | 'mode3';
  type Reservoir = 'empty' | 'full';
  const VIEWS: View[] = ['stress', 'mode1', 'mode2', 'mode3'];
  const RESERVOIRS: Reservoir[] = ['empty', 'full'];

  const t = $derived(westergaardStrings());
  const shared = $derived(rs());

  let params = $state<Settings>({ ...DEFAULT });
  let run = $state.raw<Run>(replayRun());
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let reduced = $state(false);
  let view = $state<View>('stress');
  let reservoir = $state<Reservoir>('full');
  let viewChoice = $state<string>('stress');
  let reservoirChoice = $state<string>('full');
  let host: HTMLDivElement;
  let request = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const playback = new Playback(110, 2000);

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const mpa = (kpa: number, dp = 2) => num(kpa / 1000, { dp });

  const geo = $derived(mesh(run.depth));
  const cells = $derived(geo.tris.map((k) => k - 1));
  const resonant = $derived(!(cn(1, params.depth, params.period) > 0));
  const factor = $derived(phase(Math.min(playback.shown, FRAMES - 1)));
  const state = $derived(combine(run, params.alpha, factor));
  const modeIndex = $derived(view === 'stress' ? -1 : Number(view.slice(4)) - 1);
  const mode = $derived(modeIndex >= 0 && run.modes ? run.modes[reservoir][modeIndex] : null);
  const amplitude = $derived(0.1 * run.depth);

  const values = $derived.by(() => {
    if (view === 'stress') return state.syy.map((v) => v / 1000);
    if (!mode) return null;
    const mags = mode.ux.map((u, i) => Math.hypot(u, mode.uy[i]));
    const top = Math.max(...mags) || 1;
    return mags.map((m) => m / top);
  });
  const stressRange = $derived.by(() => {
    const lo = Math.min(...state.syy) / 1000;
    const hi = Math.max(...state.syy) / 1000;
    return { min: Math.floor(lo * 2) / 2, max: Math.max(Math.ceil(hi * 2) / 2, Math.floor(lo * 2) / 2 + 0.5) };
  });
  const displacement = $derived.by(() => {
    if (view === 'stress') return state.ux.flatMap((u, i) => [u, state.uy[i]]);
    if (!mode) return null;
    return mode.ux.flatMap((u, i) => [u * amplitude, mode.uy[i] * amplitude]);
  });

  const closed = $derived(resonant ? null : series(params.depth, params.period, 20000));
  const shownSeries = $derived(closed ?? { p0: NaN, q0: NaN, m0: NaN });
  const cParabola = $derived(parabola(params.depth, params.period, 1) / Math.sqrt(params.depth));
  const hydroBottom = $derived(GAMMA_W * params.depth);

  const pressureSeries = $derived.by<Series[]>(() => {
    if (resonant) return [];
    const h = params.depth;
    const ys = Array.from({ length: 41 }, (_, k) => (h * k) / 40);
    const a = params.alpha;
    return [
      { name: t.sExact, color: 'var(--rs-plot-ours)', points: ys.map((y) => [a * pressure(h, params.period, y, 2000), h - y] as [number, number]) },
      { name: t.sParabola, color: 'var(--rs-plot-exact)', points: ys.map((y) => [a * parabola(h, params.period, y), h - y] as [number, number]) },
      { name: t.sEllipse, color: 'var(--rs-plot-axis)', dashed: true, points: ys.map((y) => [a * ellipse(h, params.period, y), h - y] as [number, number]) },
    ];
  });

  const still = $derived(linearBase(combine(run, params.alpha, 0), run.depth));
  const down = $derived(linearBase(combine(run, params.alpha, 1), run.depth));
  const up = $derived(linearBase(combine(run, params.alpha, -1), run.depth));
  const b = $derived(0.8 * run.depth);
  const lowRow = $derived.by(() => {
    const out: [number, number][] = [];
    for (let e = 0; e < 2 * COLUMNS; e++) {
      const ks = geo.tris.slice(3 * e, 3 * e + 3).map((k) => k - 1);
      out.push([ks.reduce((s, k) => s + geo.xy[2 * k], 0) / 3, state.syy[e] / 1000]);
    }
    return out.sort((p, q) => p[0] - q[0]);
  });
  const baseSeries = $derived<Series[]>([
    { name: t.sAtRest, color: 'var(--rs-plot-axis)', points: [[0, still.heel / 1000], [b, still.toe / 1000]] },
    { name: t.sDown, color: 'var(--rs-plot-ours)', points: [[0, down.heel / 1000], [b, down.toe / 1000]] },
    { name: t.sUp, color: 'var(--rs-plot-exact)', dashed: true, points: [[0, up.heel / 1000], [b, up.toe / 1000]] },
    { name: t.sTriangles, color: 'var(--fg)', markers: true, points: lowRow },
  ]);
  const heelLinear = $derived(linearBase(state, run.depth));
  const zeroAlpha = $derived.by(() => {
    const h0 = linearBase(combine(run, 0, 1), run.depth).heel;
    const h1 = linearBase(combine(run, 1, 1), run.depth).heel;
    return h1 > h0 && h0 < 0 ? -h0 / (h1 - h0) : null;
  });
  const baseShear = $derived(-state.reactions.reduce((s, r) => s + r[0], 0));

  const periods = $derived(run.modes ? { empty: run.modes.empty.map((m) => m.period), full: run.modes.full.map((m) => m.period) } : run.depth === DEFAULT.depth ? { empty: replay.modes.empty.periods, full: replay.modes.full.periods } : null);

  const row = (id: string) => published.checks.find((c) => c.id === id)!;
  const per100k = (id: string) => num(row(id).observed * 1e5, { dp: 1 });
  const passedRows = published.checks.filter((c) => c.passed).length;
  const replayState = replayRun();
  const heelAt = (a: number) => linearBase(combine(replayState, a, 1), DEFAULT.depth);
  const zeroDefault = (() => { const h0 = heelAt(0).heel; const h1 = heelAt(1).heel; return -h0 / (h1 - h0); })();
  const words = $derived({
    sound: num(row('sound').computed, { dp: 0 }), preliminary: num(row('preliminary').computed, { dp: 2 }), quarter: num(row('quarter-wave').computed, { dp: 0 }),
    rows: String(published.checks.length), passed: String(passedRows),
    m5lo: per100k('table2-5-600'), m5hi: per100k('table2-5-200'), p800: per100k('table2-1-800'),
    triangles: String(2 * COLUMNS * (ROWS - 1) + COLUMNS), rows2: String(ROWS), depth: num(DEFAULT.depth, { dp: 1 }),
    q0: num(row('table2-4-600').computed, { dp: 1 }), m0: num(row('table2-6-600').computed, { dp: 0 }), q0p: num(row('table2-4-600').reference, { dp: 1 }), m0p: num(row('table2-6-600').reference, { dp: 0 }),
    heel0: mpa(heelAt(0).heel), heel1: mpa(heelAt(DEFAULT.alpha).heel), toe0: mpa(heelAt(0).toe), toe1: mpa(heelAt(DEFAULT.alpha).toe), alphaZero: num(zeroDefault, { dp: 3 }),
    beam: num(beamPeriod(DEFAULT.depth), { dp: 3 }), t1: num(replay.modes.empty.periods[0], { dp: 3 }), t1full: num(replay.modes.full.periods[0], { dp: 3 }),
    slow: num(replay.modes.empty.periods[0] / beamPeriod(DEFAULT.depth), { dp: 2 }), ratio: num(replay.modes.full.periods[0] / replay.modes.empty.periods[0], { dp: 2 }),
    tt: num(replay.modes.full.periods[0] / DEFAULT.period, { dp: 2 }),
  });

  const comparisonNames = $derived.by(() => {
    const out: Record<string, string> = {};
    for (const c of published.checks) {
      const m = /^table2-(\d+)-(\w+)$/.exec(c.id);
      const t1 = /^table1-(\d+)$/.exec(c.id);
      if (m) {
        const name = fill(t.rowTable2, { item: m[1], col: m[2] === 'small' ? t.rowSmall : `h = ${m[2]} ft` });
        out[c.id] = m[2] === '600' && (m[1] === '4' || m[1] === '6') ? fill(t.rowEngine, { name })
          : m[1] === '7' || m[1] === '8' ? fill(t.rowChain, { name, from: m[1] === '7' ? '5' : '7' }) : name;
      } else if (t1) {
        out[c.id] = fill(t.rowTable1, { x: num([0.1, 1, 5, 10, 20][Number(t1[1])], {}) });
      } else out[c.id] = t.rowNames[c.id] ?? c.name;
    }
    return out;
  });

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;

  async function runLive() {
    const id = ++request;
    if (resonant) { busy = false; return; }
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      if (id !== request) return;
      const next = live(w, params.depth, params.period);
      if (id !== request) return;
      run = next;
      source = 'live';
    } catch (error) {
      console.error('westergaard-1933 live run', error);
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void runLive(); }, 150);
  }

  function takeOver() {
    if (playback.auto) playback.interact();
  }

  function settle() {
    playback.shown = FRAMES - 1;
  }

  function chooseView(v: View) {
    takeOver();
    view = v;
    if (v !== 'stress' && (!run.modes || source === 'replay')) void runLive();
  }

  function restart() {
    request++;
    if (timer) clearTimeout(timer);
    busy = false;
    failed = false;
    params = { ...DEFAULT };
    run = replayRun();
    source = 'replay';
    view = 'stress';
    reservoir = 'full';
    playback.auto = true;
    playback.setCount(FRAMES);
    startReplay();
  }

  function startReplay() {
    playback.startAutoplay({ reducedMotion: reduced, narrow: matchMedia('(max-width: 600px)').matches });
  }

  const PRESETS: Record<string, Partial<Settings> & { view?: View; reservoir?: Reservoir }> = {
    paper: { ...DEFAULT, view: 'stress' }, alpha2: { alpha: 0.2, view: 'stress' }, resonance: { depth: 250, period: 0.75, view: 'stress' }, modes: { view: 'mode1', reservoir: 'full' },
  };

  function setParams(q: Record<string, number | string | boolean>) {
    takeOver();
    settle();
    const preset = typeof q.preset === 'string' && Object.hasOwn(PRESETS, q.preset) ? PRESETS[q.preset] : null;
    const next: Settings = { ...params, ...(preset ? { depth: preset.depth ?? params.depth, period: preset.period ?? params.period, alpha: preset.alpha ?? params.alpha } : {}) };
    next.depth = clamp(q.depth, RANGES.depthM) ?? next.depth;
    next.period = clamp(q.period, RANGES.period) ?? next.period;
    next.alpha = clamp(q.alpha, RANGES.alpha) ?? next.alpha;
    const moved = next.depth !== run.depth || next.period !== run.period;
    params = next;
    const v = typeof q.view === 'string' && VIEWS.some((x) => x === q.view) ? (q.view as View) : preset?.view;
    const r = typeof q.reservoir === 'string' && RESERVOIRS.some((x) => x === q.reservoir) ? (q.reservoir as Reservoir) : preset?.reservoir;
    if (r) reservoir = r;
    if (v) view = v;
    if (q.preset === 'paper') { run = replayRun(); source = 'replay'; void runLive(); }
    else if (moved || (view !== 'stress' && !run.modes)) void runLive();
  }

  $effect(() => { viewChoice = view; });
  $effect(() => { reservoirChoice = reservoir; });
  $effect(() => { playback.setCount(FRAMES); });

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    narrow = phone.matches;
    reduced = motionQuery.matches;
    const onPhone = () => { narrow = phone.matches; };
    const onMotion = () => { reduced = motionQuery.matches; };
    phone.addEventListener('change', onPhone);
    motionQuery.addEventListener('change', onMotion);
    playback.setCount(FRAMES);
    startReplay();
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    if (host) observer.observe(host);
    return () => {
      request++;
      if (timer) clearTimeout(timer);
      observer.disconnect();
      playback.dispose();
      phone.removeEventListener('change', onPhone);
      motionQuery.removeEventListener('change', onMotion);
    };
  });

  const viewBox = $derived.by<[number, number, number, number]>(() => {
    const h = run.depth;
    return narrow ? [-0.3 * h, -0.1 * h, 1.62 * h, 1.12 * h] : [-0.2 * h, -0.08 * h, 1.25 * h, 1.12 * h];
  });
  const isDefault = $derived(params.depth === DEFAULT.depth && params.period === DEFAULT.period && params.alpha === DEFAULT.alpha && view === 'stress');
  const phaseText = $derived(factor <= -0.999 ? t.phaseUp : factor >= 0.999 ? t.phaseDown : fill(t.phaseValue, { f: num(factor, { dp: 2 }) }));
</script>

<ExperimentShell paperId="westergaard-1933" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/westergaard-1933"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  comparison={published.checks} {comparisonNames}
  actions={{ goToStep: () => {}, setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.waterTitle}</h2><p>{fill(t.waterText, words)}</p>
    <h2>{t.seriesTitle}</h2><p>{fill(t.seriesText, words)}</p>
    <p><ExperimentLink params={{ preset: 'resonance' }}>{t.tryResonance}</ExperimentLink></p>
    <h2>{t.parabolaTitle}</h2><p>{t.parabolaText}</p>
    <h2>{t.tableTitle}</h2><p>{fill(t.tableText, words)}</p>
    <h2>{t.damTitle}</h2><p>{fill(t.damText, { ...words, rows: words.rows2 })}</p>
    <h2>{t.stressTitle}</h2><p>{fill(t.stressText, words)}</p>
    <p><ExperimentLink params={{ preset: 'alpha2' }}>{t.tryAlpha}</ExperimentLink> · <ExperimentLink params={{ preset: 'paper' }}>{t.tryPaper}</ExperimentLink></p>
    <h2>{t.modesTitle}</h2><p>{fill(t.modesText, words)}</p>
    <p><ExperimentLink params={{ preset: 'modes' }}>{t.tryModes}</ExperimentLink></p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{#if x.observed === 0}0{:else}<Sci value={x.observed} />{/if}</td><td><Sci value={x.tolerance} sig={1} /></td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="dam" role="group" aria-label={t.title}>
      {#snippet dots(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
        {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="3" style:fill={s.color} style:stroke={s.color} />{/each}
      {/snippet}
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} {cells} cellSize={3} {values} perCell={view === 'stress'}
        {displacement} deformScale={view === 'stress' ? DEFORM_SCALE : 1}
        range={view === 'stress' ? stressRange : { min: 0, max: 1 }} colourMap={view === 'stress' ? 'shell' : 'sequential'}
        title={view === 'stress' ? t.viewerTitle : fill(t.modeTitle, { k: String(modeIndex + 1) })} unit={view === 'stress' ? 'MPa' : ''} showMesh={false} view={viewBox}
        status={view === 'stress'
          ? [{ label: t.statusCrest, value: `${num(1000 * state.ux[state.ux.length - 1], { dp: 0 })} mm` }, { label: t.statusHeel, value: `${mpa(heelLinear.heel)} MPa` }, { label: t.statusShear, value: `${num(baseShear / 1000, { dp: 1 })} MN/m` }]
          : [{ label: t.statusPeriod, value: mode ? `${num(mode.period, { dp: 3 })} s` : '…' }]}
        height="clamp(16rem, 40dvh, 24rem)" ariaLabel={t.alt} oninteract={takeOver} />
      <p class="hint">{view === 'stress' ? fill(t.viewerNote, { scale: String(DEFORM_SCALE) }) : t.modeNote}</p>
      <section>
        <Segmented label={t.viewLabel} options={VIEWS.map((v) => ({ id: v, label: t.views[v] }))} bind:value={viewChoice} onchange={() => chooseView(viewChoice as View)} />
        {#if view !== 'stress'}
          <Segmented label={t.reservoirLabel} options={RESERVOIRS.map((r) => ({ id: r, label: t.reservoirs[r] }))} bind:value={reservoirChoice} onchange={() => { takeOver(); reservoir = reservoirChoice as Reservoir; }} />
        {/if}
        <label class="param"><span>{t.phaseLabel} <strong data-testid="phase">{phaseText}</strong></span>
          <input type="range" min="0" max={FRAMES - 1} step="1" value={Math.min(playback.shown, FRAMES - 1)} aria-label={t.phaseLabel}
            oninput={(e) => { takeOver(); playback.shown = Number(e.currentTarget.value); }} /></label>
        <label class="param"><span>{t.depthLabel} <strong data-testid="depth">{num(params.depth, { dp: 1 })}</strong></span>
          <input type="range" min={RANGES.depthM[0]} max={RANGES.depthM[1]} step="0.5" value={params.depth} aria-label={t.depthLabel}
            oninput={(e) => { takeOver(); settle(); params.depth = Number(e.currentTarget.value); schedule(); }} /></label>
        <label class="param"><span>{t.periodLabel} <strong data-testid="period">{num(params.period, { dp: 2 })}</strong></span>
          <input type="range" min={RANGES.period[0]} max={RANGES.period[1]} step="0.05" value={params.period} aria-label={t.periodLabel}
            oninput={(e) => { takeOver(); settle(); params.period = Number(e.currentTarget.value); schedule(); }} /></label>
        <label class="param"><span>{t.alphaLabel} <strong data-testid="alpha">{num(params.alpha, { dp: 2 })}</strong></span>
          <input type="range" min={RANGES.alpha[0]} max={RANGES.alpha[1]} step="0.01" value={params.alpha} aria-label={t.alphaLabel}
            oninput={(e) => { takeOver(); settle(); params.alpha = Number(e.currentTarget.value); }} /></label>
        <div class="row">
          <button class="primary" onclick={() => { takeOver(); void runLive(); }} disabled={busy || resonant}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => setParams({ preset: 'paper' })} disabled={isDefault && source === 'replay' && !playback.auto}>{t.resetParams}</button>
        </div>
        {#if resonant}<p role="alert" class="alert" data-testid="resonant">{t.resonant}</p>{/if}
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.rC1}</dt><dd>{resonant ? '—' : num(cn(1, params.depth, params.period), { dp: 4 })}</dd>
          <dt>{t.rQuarter}</dt><dd>{num(resonanceDepth(params.period), { dp: 0 })} m</dd>
          <dt>{t.rP0}</dt><dd data-testid="p0">{resonant ? '—' : `${num(params.alpha * shownSeries.p0, { dp: 1 })} kPa`}</dd>
          <dt>{t.rQ0}</dt><dd data-testid="q0">{resonant ? '—' : `${num(params.alpha * shownSeries.q0, { dp: 0 })} kN/m`}</dd>
          <dt>{t.rM0}</dt><dd>{resonant ? '—' : `${num(params.alpha * shownSeries.m0 / 1000, { dp: 0 })} MN·m/m`}</dd>
          <dt>{t.rC}</dt><dd>{num(cParabola, { dp: 3 })} kN/m³</dd>
          <dt>{t.rHydro}</dt><dd>{num(hydroBottom, { dp: 0 })} kPa</dd>
        </dl>
      </section>
      <section>
        <h3>{t.pressureTitle}</h3>
        {#if !resonant}<LineChart series={pressureSeries} dataTable xLabel={t.pressureX} yLabel={t.pressureY} height={260} nearest="xy" />{/if}
        <p class="hint">{fill(t.pressureNote, { alpha: num(params.alpha, { dp: 2 }), hydro: num(hydroBottom, { dp: 0 }) })}</p>
      </section>
      <section>
        <h3>{t.baseTitle}</h3>
        <LineChart series={baseSeries} scatter={dots} dataTable xLabel={t.baseX} yLabel={t.baseY} height={240} nearest="xy" />
        <p class="hint">{t.baseNote}</p>
        <h3>{t.heelTitle}</h3>
        <dl class="readout" data-testid="heel">
          <dt>{t.heelRow}</dt><dd data-testid="heel-value">{mpa(heelLinear.heel)} MPa</dd>
          <dt>{t.toeRow}</dt><dd>{mpa(heelLinear.toe)} MPa</dd>
        </dl>
        <p class="hint" data-testid="heel-zero">{zeroAlpha === null ? t.heelNever : fill(t.heelZero, { a: num(zeroAlpha, { dp: 3 }) })}</p>
      </section>
      <section>
        <h3>{t.modesTableTitle}</h3>
        {#if periods}
          <div class="rs-table-scroll"><table class="modes" data-testid="modes">
            <thead><tr><th>{t.modeCol}</th><th>{t.emptyCol}</th><th>{t.fullCol}</th><th>{t.ratioCol}</th></tr></thead>
            <tbody>{#each Array.from({ length: MODES }, (_, k) => k) as k (k)}<tr class:on={k === modeIndex}><td>{k + 1}</td><td>{num(periods.empty[k], { dp: 3 })} s</td><td>{num(periods.full[k], { dp: 3 })} s</td><td>{num(periods.full[k] / periods.empty[k], { dp: 2 })}</td></tr>{/each}</tbody>
          </table></div>
        {:else}<p class="hint">{t.modesPending}</p>{/if}
        <p class="hint">{fill(t.beamRow, { t: num(beamPeriod(run.depth), { dp: 3 }) })}</p>
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .dam { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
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
  .checks, .modes { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td, .modes th, .modes td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th, .modes th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .modes tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
