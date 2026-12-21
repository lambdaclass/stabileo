<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import ResearchLink from '../ResearchLink.svelte';
  import Sci from '../shell/Sci.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num } from '../shell/format';
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { ormondroydStrings } from './strings';
  import {
    benchmark, brockZeta, defaults, displaced, drawing, fixedHeight, fixedPoints, forced, FRAMES, FRF, FRF_MID, GAMMAS, isDefaultSystem, live, optimumTuning,
    paperC, presets, RANGES, replay, replayForced, replayRun, wasm, type Forced, type Location, type Params, type Preset, type Run,
  } from './case';
  import validation from '../../../../../research/benchmarks/ormondroyd-1928/VALIDATION.json';
  import published from '../../../../../research/benchmarks/ormondroyd-1928/reference-results/published_comparison.json';

  const t = $derived(ormondroydStrings());
  const shared = $derived(rs());
  const PRESETS = presets();
  const LEVELS = benchmark.levels;
  const PER_CYCLE = benchmark.page.history.stepsPerCycle;

  let params = $state<Params>(defaults());
  let run = $state.raw<Run>(replayRun());
  let liveForced = $state.raw<Forced | null>(null);
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let reduced = $state(false);
  let visible = $state(true);
  let view = $state<'forced' | 'mode1' | 'mode2'>('forced');
  let phase = $state(0);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let forceDebounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  let forceRequest = 0;
  const playback = new Playback(140, 2000);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const frame = $derived(playback.shown);
  const shown = $derived<Forced>(replaying || !liveForced ? replayForced(Math.min(frame, FRAMES.length - 1)) : liveForced);
  const forcing = $derived(replaying || !liveForced ? shown.ratio : params.forcing);
  const p = $derived(run.params);
  const geo = $derived(drawing(p));

  const motion = $derived.by((): [number, number] => {
    if (view !== 'forced') {
      const m = run.modes[view === 'mode1' ? 0 : 1];
      return [1, m[1]];
    }
    return [Math.hypot(...shown.x1), Math.hypot(...shown.x2)];
  });
  const amp = $derived(Math.max(1e-9, Math.abs(motion[0]), Math.abs(motion[1])));
  const offset = $derived(view === 'forced' ? -Math.atan2(...(Math.hypot(...shown.x2) > Math.hypot(...shown.x1) ? [shown.x2[1], shown.x2[0]] : [shown.x1[1], shown.x1[0]]) as [number, number]) : 0);
  const instant = $derived.by((): [number, number] => {
    const th = reduced ? offset : phase;
    if (view !== 'forced') return [Math.cos(th), motion[1] * Math.cos(th)];
    const at = ([a, b]: [number, number]) => a * Math.cos(th) - b * Math.sin(th);
    return [at(shown.x1), at(shown.x2)];
  });
  const scale = $derived(0.25 / amp);
  const disp = $derived(displaced(geo, instant[0] * scale, instant[1] * scale));
  const values = $derived(displaced(geo, instant[0], instant[1]).filter((_, k) => k % 2 === 1));
  const viewBox = $derived.by((): [number, number, number, number] => {
    const bottom = p.location === 'absolute' && p.zeta > 0 ? LEVELS.floor - 0.1 : LEVELS.absorber - 0.6;
    return narrow ? [-1.3, bottom - 1.1, 1.3, LEVELS.ceiling + 0.55] : [-1.0, bottom, 1.0, LEVELS.ceiling + 0.15];
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const row = (id: string) => published.checks.find((c) => c.id === id)!;
  const later05 = replay.later.find((r) => r[0] === 0.05)!;
  const words = $derived({
    cRun: num(row('example').computed, { dp: 4 }), cScaled: num(30 * row('example').computed, { dp: 2 }), aOpt: num(replay.optimum[1], { dp: 3 }),
    m750u: num(row('model-750-upper').computed, { dp: 0 }), m750l: num(row('model-750-lower').computed, { dp: 0 }),
    m2800u: num(row('model-2800-upper').computed, { dp: 0 }), m2800l: num(row('model-2800-lower').computed, { dp: 0 }),
    pHeight: num(replay.fixedPoints[0][1], { dp: 3 }), laterPeak: num(later05[1], { dp: 3 }), laterHeight: num(fixedHeight(0.05), { dp: 3 }),
    read: num(row('fig16-with').reference, { dp: 2 }), ours: num(row('fig16-with').computed, { dp: 2 }),
    gap: num((100 * (row('fig16-with').computed - row('fig16-with').reference)) / row('fig16-with').computed, { dp: 0 }),
  });

  const fixed = $derived(p.mainZeta === 0 && p.location === 'relative' && p.zeta >= 0 ? fixedPoints(p.mu, p.tuning) : null);
  const topPeak = $derived(Math.max(...run.peaks.map((q) => q[1]), 1));
  const cap = $derived(1.3 * Math.max(topPeak, ...(fixed ?? []).map((q) => q[1])));
  function clip(xs: number[], ys: number[], top: number): [number, number][] {
    const out: [number, number][] = [];
    for (let k = 0; k < xs.length; k++) {
      const [x, y] = [xs[k], ys[k]];
      if (k > 0) {
        const [x0, y0] = [xs[k - 1], ys[k - 1]];
        if ((y0 <= top) !== (y <= top)) out.push([x0 + ((top - y0) * (x - x0)) / (y - y0), top]);
        if (y0 > top && y > top) continue;
      }
      out.push(y <= top ? [x, y] : [NaN, NaN]);
    }
    return out;
  }
  const frfSeries = $derived<Series[]>([
    { name: t.seriesNow, color: 'var(--rs-plot-ours)', points: clip(FRF, run.curves.damped, cap) },
    { name: t.seriesUndamped, color: 'var(--rs-plot-exact)', points: clip(FRF, run.curves.undamped, cap) },
    { name: t.seriesLocked, color: 'var(--rs-plot-axis)', points: clip(FRF, run.curves.locked, cap) },
    { name: t.seriesNone, color: 'var(--st-green-text)', points: clip(FRF_MID, run.curves.none, cap) },
    ...(fixed ? [{ name: t.seriesFixed, color: 'var(--fg)', markers: true, points: fixed.filter((q) => q[0] >= FRF[0] && q[0] <= FRF[FRF.length - 1]) }] : []),
  ]);
  const frfLabels = $derived(fixed ? fixed.filter((q) => q[0] >= FRF[0] && q[0] <= FRF[FRF.length - 1]).map((q, k) => ({ x: q[0], y: q[1], text: k === 0 ? 'P' : 'Q', anchor: 'middle' as const, dy: -10 })) : []);
  const mainAt = $derived(Math.hypot(...shown.x1));

  const zetaOf = (g: number) => g / (2 * p.tuning);
  const sweepSeries = $derived<Series[]>(run.sweep ? [
    { name: t.seriesSweep, color: 'var(--rs-plot-ours)', points: GAMMAS.map((g, k) => [zetaOf(g), run.sweep![k]] as [number, number]) },
    ...(run.optimum ? [{ name: t.seriesOptimum, color: 'var(--rs-plot-ref)', markers: true, points: [[zetaOf(run.optimum[0]), run.optimum[1]] as [number, number]] }] : []),
  ] : []);
  const ratioSeries = $derived<Series[]>([
    { name: t.seriesPaper, color: 'var(--rs-plot-ours)', points: replay.massRatios.map((r) => [r[0], r[2]] as [number, number]) },
    { name: t.seriesLater, color: 'var(--rs-plot-ref)', points: replay.massRatios.map((r) => [r[0], r[3]] as [number, number]) },
    { name: t.seriesHeight, color: 'var(--rs-plot-axis)', points: replay.massRatios.map((r) => [r[0], fixedHeight(r[0])] as [number, number]) },
  ]);
  const freqSeries = $derived<Series[]>([
    { name: t.seriesLow, color: 'var(--rs-plot-ours)', points: replay.massRatios.map((r) => [r[0], r[4]] as [number, number]) },
    { name: t.seriesHigh, color: 'var(--rs-plot-ref)', points: replay.massRatios.map((r) => [r[0], r[5]] as [number, number]) },
  ]);
  const historyRatio = $derived(replaying || !liveForced ? benchmark.page.forcing : liveForced.ratio);
  const historySeries = $derived<Series[]>([
    { name: t.seriesWithout, color: 'var(--rs-plot-ref)', points: shown.without.map((v, k) => [k / PER_CYCLE, v] as [number, number]) },
    { name: t.seriesWith, color: 'var(--rs-plot-ours)', points: shown.withAbsorber.map((v, k) => [k / PER_CYCLE, v] as [number, number]) },
  ]);

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  async function recomputeSystem(force = false) {
    clearTimeout(debounce);
    const id = ++request;
    const snapshot = $state.snapshot(params) as Params;
    if (!force && isDefaultSystem(snapshot)) {
      busy = false;
      run = replayRun();
      await recomputeForcing();
      return;
    }
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      const next = await live(w, snapshot, () => id !== request);
      if (id !== request || !next) return;
      run = next;
      source = 'live';
      await recomputeForcing();
    } catch {
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  async function recomputeForcing() {
    clearTimeout(forceDebounce);
    const id = ++forceRequest;
    try {
      const w = await wasm();
      const out = forced(w, $state.snapshot(params) as Params);
      if (id !== forceRequest) return;
      liveForced = out;
      source = 'live';
    } catch {
      if (id === forceRequest) failed = true;
    }
  }

  /** The first touch ends the replay: the visitor takes over at the frequency it was showing. */
  function takeOver() {
    if (playback.auto) {
      params.forcing = FRAMES[Math.min(frame, FRAMES.length - 1)];
      playback.interact();
      recomputeForcing();
    }
  }

  function systemChanged(delay = 200) {
    takeOver();
    clearTimeout(debounce);
    debounce = setTimeout(() => recomputeSystem(), delay);
  }

  function forcingChanged() {
    playback.interact();
    clearTimeout(forceDebounce);
    forceDebounce = setTimeout(() => recomputeForcing(), 80);
  }

  function restart() {
    request++;
    forceRequest++;
    clearTimeout(debounce);
    clearTimeout(forceDebounce);
    busy = false;
    failed = false;
    params = defaults();
    run = replayRun();
    liveForced = null;
    source = 'replay';
    view = 'forced';
    playback.auto = true;
    startReplay();
  }

  /** Under reduced motion the replay holds the paper's forcing frequency, ω = ω1, instead of playing. */
  function startReplay() {
    playback.startAutoplay({ reducedMotion: reduced, narrow: matchMedia('(max-width: 600px)').matches });
    if (reduced) playback.shown = FRAMES.findIndex((r) => Math.abs(r - benchmark.page.forcing) < 1e-9);
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const preset = typeof q.preset === 'string' && Object.hasOwn(PRESETS, q.preset) ? PRESETS[q.preset as Preset] : null;
    const next: Params = { ...(preset ?? defaults()) };
    const clamp = (v: unknown, [lo, hi]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
    for (const key of ['mu', 'tuning', 'zeta', 'mainZeta', 'forcing'] as const) next[key] = clamp(q[key], RANGES[key]) ?? next[key];
    if (q.location === 'relative' || q.location === 'absolute') next.location = q.location;
    params = next;
    view = 'forced';
    recomputeSystem();
  }

  let locationChoice = $state<string>('relative');
  let viewChoice = $state<string>('forced');
  $effect(() => { locationChoice = p.location; });
  $effect(() => { viewChoice = view; });

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    narrow = phone.matches;
    reduced = motionQuery.matches;
    const onPhone = () => { narrow = phone.matches; };
    const onMotion = () => { reduced = motionQuery.matches; };
    phone.addEventListener('change', onPhone);
    motionQuery.addEventListener('change', onMotion);
    playback.setCount(FRAMES.length);
    startReplay();
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; playback.setVisible(entry.isIntersecting); });
    if (host) observer.observe(host);
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (reduced || !visible || now - last < 50) return;
      last = now;
      phase = ((now / 1000) * 2 * Math.PI) / 1.4;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      request++;
      forceRequest++;
      clearTimeout(debounce);
      clearTimeout(forceDebounce);
      cancelAnimationFrame(raf);
      observer.disconnect();
      playback.dispose();
      phone.removeEventListener('change', onPhone);
      motionQuery.removeEventListener('change', onMotion);
    };
  });

  const r3 = (v: number) => num(v, { dp: 3 });
</script>

<ExperimentShell paperId="ormondroyd-1928" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/ormondroyd-1928"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: () => {}, setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.speedsTitle}</h2><p>{t.speedsText}</p>
    <p><ExperimentLink params={{ preset: 'undamped' }}>{t.tryUndamped}</ExperimentLink></p>
    <h2>{t.pedestalTitle}</h2><p>{t.pedestalText}</p>
    <h2>{t.dampedTitle}</h2><p>{t.dampedText}</p>
    <h2>{t.optimumTitle}</h2><p>{fill(t.optimumText, words)}</p>
    <p><ExperimentLink params={{ preset: 'fig12' }}>{t.tryFig12}</ExperimentLink> · <ExperimentLink params={{ preset: 'fig12b' }}>{t.tryFig12b}</ExperimentLink></p>
    <h2>{t.casesTitle}</h2><p>{t.casesText}</p>
    <p><ExperimentLink params={{ preset: 'fig15' }}>{t.tryFig15}</ExperimentLink> · <ExperimentLink params={{ preset: 'fig16' }}>{t.tryFig16}</ExperimentLink></p>
    <h2>{t.modelTestTitle}</h2><p>{fill(t.modelTestText, words)}</p>
    <h2>{t.engineTitle}</h2><p>{t.engineText}</p>
    <h2>{t.readingTitle}</h2><p>{t.readingText}</p>
    <h2>{t.laterTitle}</h2><p>{fill(t.laterText, words)} <ResearchLink to="/research/case-studies/park-2019">{t.citicorpLink}</ResearchLink> {t.citicorpTail}</p>
    <p><ExperimentLink params={{ preset: 'later' }}>{t.tryLater}</ExperimentLink></p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{#if x.observed === 0}0{:else}<Sci value={x.observed} />{/if}</td><td><Sci value={x.tolerance} sig={1} /></td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.failedRowTitle}</h2><p>{fill(t.failedRowText, words)}</p>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="absorber" role="group" aria-label={t.title}>
      {#snippet dots(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
        {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="4" style:fill={s.color} fill-opacity="0.9" />{/each}
      {/snippet}
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={2} {values} lineWidth={3}
        displacement={disp} deformScale={1} range={{ min: -amp, max: amp }} colourMap="diverging" title={t.viewerTitle} unit="" showMesh={false} view={viewBox}
        status={view === 'forced'
          ? [{ label: t.statusForcing, value: r3(forcing) }, { label: t.statusMain, value: num(Math.hypot(...shown.x1), { dp: 2 }) }, { label: t.statusAbsorber, value: num(Math.hypot(...shown.x2), { dp: 2 }) }]
          : [{ label: t.statusMode, value: `${r3(run.modes[view === 'mode1' ? 0 : 1][0])}, ${num(run.modes[view === 'mode1' ? 0 : 1][1], { dp: 2 })}` }]}
        height="clamp(18rem, 44dvh, 26rem)" ariaLabel={t.alt} oninteract={takeOver} />
      <p class="hint">{t.viewerNote}</p>
      <section>
        <Segmented label={t.viewLabel} options={(['forced', 'mode1', 'mode2'] as const).map((v) => ({ id: v, label: t.views[v] }))} bind:value={viewChoice} onchange={() => { takeOver(); view = viewChoice as typeof view; }} />
        <label class="param"><span>{t.forcingLabel} <strong data-testid="forcing">{r3(forcing)}</strong></span>
          <input type="range" min={RANGES.forcing[0]} max={RANGES.forcing[1]} step="0.005" value={forcing} aria-label={t.forcingLabel}
            oninput={(e) => { playback.interact(); params.forcing = Number(e.currentTarget.value); view = 'forced'; forcingChanged(); }} /></label>
        <dl class="readout" data-testid="forced">
          <dt>{t.statusMain}</dt><dd data-testid="main">{num(mainAt, { dp: 3 })}</dd>
          <dt>{t.statusAbsorber}</dt><dd>{num(Math.hypot(...shown.x2), { dp: 3 })}</dd>
        </dl>
      </section>
      <section>
        <label class="param"><span>{t.muLabel} <strong data-testid="mu">{r3(params.mu)}</strong></span>
          <input type="range" min={RANGES.mu[0]} max={RANGES.mu[1]} step="0.005" value={params.mu} aria-label={t.muLabel} oninput={(e) => { params.mu = Number(e.currentTarget.value); systemChanged(); }} /></label>
        <label class="param"><span>{t.tuningLabel} <strong>{r3(params.tuning)}</strong></span>
          <input type="range" min={RANGES.tuning[0]} max={RANGES.tuning[1]} step="0.005" value={params.tuning} aria-label={t.tuningLabel} oninput={(e) => { params.tuning = Number(e.currentTarget.value); systemChanged(); }} /></label>
        <label class="param"><span>{t.zetaLabel} <strong data-testid="zeta">{r3(params.zeta)}</strong></span>
          <input type="range" min={RANGES.zeta[0]} max={RANGES.zeta[1]} step="0.005" value={params.zeta} aria-label={t.zetaLabel} oninput={(e) => { params.zeta = Number(e.currentTarget.value); systemChanged(); }} /></label>
        <label class="param"><span>{t.mainZetaLabel} <strong>{r3(params.mainZeta)}</strong></span>
          <input type="range" min={RANGES.mainZeta[0]} max={RANGES.mainZeta[1]} step="0.005" value={params.mainZeta} aria-label={t.mainZetaLabel} oninput={(e) => { params.mainZeta = Number(e.currentTarget.value); systemChanged(); }} /></label>
        <Segmented label={t.locationLabel} options={(['relative', 'absolute'] as Location[]).map((l) => ({ id: l, label: t.locations[l] }))} bind:value={locationChoice} onchange={() => { params.location = locationChoice as Location; systemChanged(0); }} />
        <div class="row">
          <button class="primary" onclick={() => { takeOver(); recomputeSystem(true); }} disabled={busy}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => setParams({ preset: 'fig12' })} disabled={isDefaultSystem(params)}>{t.resetParams}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.rP}</dt><dd>{num(1 / p.mu, { dp: 2 })}</dd>
          <dt>{t.rC}</dt><dd>{num(paperC(p), { dp: 4 })} lb·s/in</dd>
          <dt>{t.rModes}</dt><dd data-testid="modes">{r3(run.modes[0][0])}; {r3(run.modes[1][0])}</dd>
          <dt>{t.rPeaks}</dt><dd data-testid="peaks">{run.peaks.map((q) => `${num(q[1], { dp: 2 })} (${r3(q[0])})`).join('; ')}</dd>
          <dt>{t.rOptimum}</dt><dd data-testid="optimum">{run.optimum ? r3(zetaOf(run.optimum[0])) : '…'}</dd>
          <dt>{t.rOptimumAmp}</dt><dd>{run.optimum ? num(run.optimum[1], { dp: 3 }) : '…'}</dd>
          {#if fixed}<dt>{t.rFixed}</dt><dd>{fixed.map((q) => `${num(q[1], { dp: 3 })} (${r3(q[0])})`).join('; ')}</dd>{/if}
          <dt>{t.rLater}</dt><dd>{r3(optimumTuning(p.mu))}, {r3(brockZeta(p.mu))}</dd>
        </dl>
      </section>
      <section>
        <h3>{t.frfTitle}</h3>
        <LineChart series={frfSeries} scatter={dots} labels={frfLabels} dataTable xLabel={t.frfX} yLabel={t.frfY} height={260} point={view === 'forced' ? [forcing, mainAt] : null} nearest="xy" xFrom={FRF[0]} />
        <p class="hint">{t.frfNote}</p>
      </section>
      <section>
        <h3>{t.sweepTitle}</h3>
        {#if run.sweep}
          <LineChart series={sweepSeries} scatter={dots} dataTable xLabel={t.sweepX} yLabel={t.sweepY} height={220} point={[p.zeta, topPeak]} nearest="xy" />
        {:else}<p class="hint">{t.computing}</p>{/if}
        <p class="hint">{t.sweepNote}</p>
      </section>
      <section>
        <h3>{t.ratioTitle}</h3>
        <LineChart series={ratioSeries} dataTable xLabel={t.ratioX} yLabel={t.ratioY} height={220} point={[p.mu, topPeak]} nearest="xy" />
        <p class="hint">{t.ratioNote}</p>
      </section>
      <section>
        <h3>{t.freqTitle}</h3>
        <LineChart series={freqSeries} dataTable xLabel={t.freqX} yLabel={t.freqY} height={200} point={[p.mu, run.modes[0][0]]} nearest="xy" />
        <p class="hint">{t.freqNote}</p>
      </section>
      <section>
        <h3>{t.historyTitle}</h3>
        <LineChart series={historySeries} dataTable xLabel={t.historyX} yLabel={t.historyY} height={220} />
        <p class="hint">{fill(t.historyNote, { r: r3(historyRatio) })}</p>
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .absorber { min-width: 0; font-size: 0.9rem; }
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
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
