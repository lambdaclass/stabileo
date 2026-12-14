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
  import { irvineStrings } from './strings';
  import {
    benchmark, cable, CASE_KEYS, clamp, crossoverScales, DEFAULT, drawing, FRAMES, live, N, PAPER_FRAME, RANGES, replay, replayFrameOf, replayResult,
    sameRun, symmetricRoot, tensionEq, theoryBars, wasm, type CaseKey, type Result, type Run,
  } from './case';
  import validation from '../../../../../research/benchmarks/irvine-1974/VALIDATION.json';
  import published from '../../../../../research/benchmarks/irvine-1974/reference-results/published_comparison.json';
  import reference from '../../../../../research/benchmarks/irvine-1974/reference-results/reference.json';

  const t = $derived(irvineStrings());
  const shared = $derived(rs());
  const MODES = ['s1', 'a1', 's2', 'a2'] as const;
  type ModeKey = (typeof MODES)[number];
  const SLOT: Record<ModeKey, number> = { s1: 0, s2: 1, a1: 2, a2: 3 };

  let params = $state<Run>({ ...DEFAULT });
  let result = $state.raw<Result>(replayResult(PAPER_FRAME));
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let reduced = $state(false);
  let visible = $state(true);
  let mode = $state<ModeKey>('s1');
  let modeChoice = $state<string>('s1');
  let phase = $state(0);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(700, 2000);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shown = $derived<Result>(replaying ? replayResult(Math.min(playback.shown, FRAMES.length - 1)) : result);
  const run = $derived(shown.run);
  const cb = $derived(cable(run));
  const geo = $derived(drawing(run));
  const slot = $derived(SLOT[mode]);
  const lam = $derived(Math.sqrt(shown.lambda2) / Math.PI);
  const theory = $derived(theoryBars(shown.lambda2));

  const amplitude = $derived(0.08 * shown.span);
  const motion = $derived(reduced ? 1 : Math.cos(phase));
  const viewerXY = $derived([...geo.xy, ...geo.xy]);
  const viewerCells = $derived([...geo.cells, ...geo.cells.map((c) => c + N + 1)]);
  const displacement = $derived([...shown.shapes[slot].map((v) => v * amplitude * motion), ...new Array(2 * (N + 1)).fill(0)]);
  const values = $derived([...shown.added[slot].map((v) => v * motion), ...new Array(N).fill(0)]);
  const range = $derived.by(() => {
    const top = Math.max(1e-9, ...shown.added.flat().map(Math.abs));
    return { min: -top, max: top };
  });
  const viewBox = $derived.by((): [number, number, number, number] => {
    const l = shown.span;
    const below = shown.sag + amplitude * 1.15;
    return narrow ? [-0.05 * l, -below - 0.25 * l, 1.05 * l, amplitude * 1.15 + 0.05 * l] : [-0.04 * l, -below - 0.04 * l, 1.12 * l, amplitude * 1.15 + 0.04 * l];
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const row = (id: string) => published.checks.find((c) => c.id === id)!;
  const check = (id: string) => validation.checks.find((c) => c.id === id)!;
  const pct = (v: number, up = false) => {
    const n = num(up ? Math.ceil(1000 * v) / 10 : 100 * v, { dp: 1 });
    return publicI18n.locale === 'tr' ? `%${n}` : ['hu', 'zh', 'ja', 'ko'].some((l) => l === publicI18n.locale) ? `${n}%` : `${n} %`;
  };
  const words = $derived({
    c1: num(replay.crossovers[0].lambda2, { dp: 1 }), c2: num(replay.crossovers[1].lambda2, { dp: 1 }),
    r1: num(replay.crossovers[0].lambda2 / (Math.PI * Math.PI), { dp: 2 }), r2: num(replay.crossovers[1].lambda2 / (Math.PI * Math.PI), { dp: 2 }),
    roofS: num(replay.runs.roof.periods[0], { dp: 2 }), roofA: num(replay.runs.roof.periods[2], { dp: 2 }),
    foxA: num(replay.runs.fox.periods[2], { dp: 2 }), bridgeT: num(replay.runs.bridge.periods[2], { dp: 1 }),
    theory: num(symmetricRoot(60.2, 1) / Math.PI, { dp: 3 }), ours: num(row('fox-root').computed, { dp: 3 }), period: num(row('fox-period').computed, { dp: 2 }),
    sym: pct(check('theory-symmetric').observed, true), ten: pct(check('theory-tension').observed, true), anti: pct(check('theory-antisymmetric').observed, true),
    bridgeS: pct(replay.runs.bridge.bars[0] / reference.runs.bridge.theory.symmetric[0] - 1), bridgeA: pct(replay.runs.bridge.bars[2] / (2 * Math.PI) - 1),
    lon: pct(1 - reference.longitudinal.bridge.antisymmetric[0] / (2 * Math.PI)), solves: String(replay.runs.fox.solves),
  });

  const CURVE_STEP = 0.05;
  const xMax = $derived(Math.max(10, Math.ceil(lam * 1.05)));
  const curve = $derived.by(() => {
    const pts: [number, number, number][] = [];
    for (let x = 0.02; x <= xMax + 1e-9; x += x < 1 ? 0.02 : CURVE_STEP) {
      const l2 = (x * Math.PI) ** 2;
      pts.push([x, symmetricRoot(l2, 1) / Math.PI, symmetricRoot(l2, 2) / Math.PI]);
    }
    return pts;
  });
  const sweepX = replay.frames.map((f) => Math.sqrt(f.lambda2) / Math.PI);
  const freqSeries = $derived<Series[]>([
    { name: t.seriesNow, color: 'var(--fg)', markers: true, points: shown.bars.map((b) => [lam, b / Math.PI] as [number, number]) },
    { name: t.seriesSymmetric, color: 'var(--rs-plot-exact)', points: [...curve.map((p) => [p[0], p[1]] as [number, number]), [NaN, NaN], ...curve.map((p) => [p[0], p[2]] as [number, number])] },
    { name: t.seriesAntisymmetric, color: 'var(--st-green-text)', points: [[0, 2], [xMax, 2], [NaN, NaN], [0, 4], [xMax, 4]] },
    { name: t.seriesEngineS, color: 'var(--rs-plot-ours)', markers: true, points: replay.frames.flatMap((f, k) => [[sweepX[k], f.bars[0] / Math.PI], [sweepX[k], f.bars[1] / Math.PI]] as [number, number][]) },
    { name: t.seriesEngineA, color: 'var(--st-green-text)', markers: true, points: replay.frames.flatMap((f, k) => [[sweepX[k], f.bars[2] / Math.PI], [sweepX[k], f.bars[3] / Math.PI]] as [number, number][]) },
    { name: t.seriesCross, color: 'var(--rs-plot-axis)', dashed: true, points: [[2, 0], [2, 5], [NaN, NaN], [4, 0], [4, 5]] },
  ]);
  const tensionSeries = $derived<Series[]>([
    { name: t.seriesNow, color: 'var(--fg)', markers: true, points: [[lam, shown.hStar]] },
    { name: t.seriesEq132, color: 'var(--rs-plot-exact)', points: curve.map((p) => [p[0], tensionEq((p[0] * Math.PI) ** 2)] as [number, number]) },
    { name: t.seriesEngineT, color: 'var(--rs-plot-ours)', markers: true, points: replay.frames.map((f, k) => [sweepX[k], f.hStar] as [number, number]) },
  ]);

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  async function recompute(force = false) {
    clearTimeout(debounce);
    const id = ++request;
    const target = $state.snapshot(params) as Run;
    const frame = replayFrameOf(target);
    if (!force && frame >= 0) {
      busy = false;
      failed = false;
      result = replayResult(frame);
      source = 'replay';
      return;
    }
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      const warm = result.run.case === target.case ? result : null;
      const next = await live(w, target, warm, () => id !== request);
      if (id !== request || !next) return;
      result = next;
      source = 'live';
    } catch (error) {
      console.error('irvine-1974 live run', error);
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  /** The first touch ends the replay: the visitor takes over the cable the replay was showing. */
  function takeOver() {
    if (playback.auto) {
      const k = Math.min(playback.shown, FRAMES.length - 1);
      playback.interact();
      params = { ...replayResult(k).run };
      result = replayResult(k);
    }
  }

  function changed(delay = 250) {
    takeOver();
    clearTimeout(debounce);
    debounce = setTimeout(() => recompute(), delay);
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    params = { ...DEFAULT };
    result = replayResult(PAPER_FRAME);
    source = 'replay';
    mode = 's1';
    playback.auto = true;
    startReplay();
  }

  /** Under reduced motion the replay holds the report's flying fox (span/sag 50) instead of playing. */
  function startReplay() {
    playback.startAutoplay({ reducedMotion: reduced, narrow: matchMedia('(max-width: 600px)').matches });
    if (reduced) playback.shown = PAPER_FRAME;
  }

  const PRESETS: Record<string, Run> = {
    fox: { ...DEFAULT },
    roof: { case: 'roof', spanOverSag: benchmark.runs.roof.spanOverSag, eaScale: 1 },
    bridge: { case: 'bridge', spanOverSag: benchmark.runs.bridge.spanOverSag, eaScale: 1 },
    crossover1: { case: 'fox', spanOverSag: 50, eaScale: crossoverScales[0] },
    crossover2: { case: 'fox', spanOverSag: 50, eaScale: crossoverScales[1] },
  };

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const preset = typeof q.preset === 'string' && Object.hasOwn(PRESETS, q.preset) ? PRESETS[q.preset] : null;
    const next: Run = { ...(preset ?? DEFAULT) };
    if (typeof q.case === 'string' && CASE_KEYS.some((k) => k === q.case)) next.case = q.case as CaseKey;
    next.spanOverSag = clamp(q.spanOverSag, RANGES.spanOverSag) ?? next.spanOverSag;
    next.eaScale = preset && !('eaScale' in q) ? next.eaScale : clamp(q.eaScale, RANGES.eaScale) ?? next.eaScale;
    if (typeof q.mode === 'string' && MODES.some((m) => m === q.mode)) mode = q.mode as ModeKey;
    params = next;
    recompute();
  }

  const LOG = 1000;
  const toSlider = (v: number, [lo, hi]: [number, number]) => Math.round((LOG * Math.log(v / lo)) / Math.log(hi / lo));
  const fromSlider = (s: number, [lo, hi]: [number, number], digits: number) => Number((lo * (hi / lo) ** (s / LOG)).toPrecision(digits));
  const shownRatio = $derived(replaying ? run.spanOverSag : params.spanOverSag);
  const shownEa = $derived(replaying ? run.eaScale : params.eaScale);

  $effect(() => { modeChoice = mode; });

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
      if (reduced || !visible || now - last < 40) return;
      last = now;
      phase = ((now / 1000) * 2 * Math.PI) / 1.6;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      request++;
      clearTimeout(debounce);
      cancelAnimationFrame(raf);
      observer.disconnect();
      playback.dispose();
      phone.removeEventListener('change', onPhone);
      motionQuery.removeEventListener('change', onMotion);
    };
  });

  const r3 = (v: number) => num(v, { dp: 3 });
  const isDefault = $derived(sameRun(params, DEFAULT));
</script>

<ExperimentShell paperId="irvine-1974" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/irvine-1974"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: () => {}, setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.lambdaTitle}</h2><p>{t.lambdaText}</p>
    <h2>{t.modesTitle}</h2><p>{t.modesText}</p>
    <h2>{t.crossoverTitle}</h2><p>{fill(t.crossoverText, words)}</p>
    <p><ExperimentLink params={{ preset: 'crossover1', mode: 's1' }}>{t.tryCrossover1}</ExperimentLink> · <ExperimentLink params={{ preset: 'crossover2', mode: 's2' }}>{t.tryCrossover2}</ExperimentLink></p>
    <h2>{t.engineTitle}</h2><p>{fill(t.engineText, words)}</p>
    <h2>{t.tensionTitle}</h2><p>{t.tensionText}</p>
    <h2>{t.casesTitle}</h2><p>{fill(t.casesText, words)}</p>
    <p><ExperimentLink params={{ preset: 'roof' }}>{t.tryRoof}</ExperimentLink> · <ExperimentLink params={{ preset: 'fox' }}>{t.tryFox}</ExperimentLink> · <ExperimentLink params={{ preset: 'bridge', mode: 'a1' }}>{t.tryBridge}</ExperimentLink></p>
    <h2>{t.failedTitle}</h2><p>{fill(t.failedText, words)}</p>
    <h2>{t.deepTitle}</h2><p>{fill(t.deepText, words)}</p>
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
    <div bind:this={host} class="cable" role="group" aria-label={t.title}>
      {#snippet dots(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
        {#each s.points as q}{#if Number.isFinite(q[1])}<circle cx={sx(q[0])} cy={sy(q[1])} r={s.color === 'var(--fg)' ? 5 : 3} style:fill={s.color === 'var(--fg)' ? 'none' : s.color} style:stroke={s.color} stroke-width="1.5" fill-opacity="0.9" />{/if}{/each}
      {/snippet}
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={viewerXY} cells={viewerCells} cellSize={2} {values} perCell lineWidth={3}
        {displacement} deformScale={1} {range} colourMap="diverging" title={t.viewerTitle} unit="%" showMesh={false} view={viewBox}
        status={[{ label: t.statusMode, value: r3(shown.bars[slot] / Math.PI) }, { label: t.statusPeriod, value: `${num((2 * Math.PI) / shown.omegas[slot], { sig: 3 })} s` }, { label: t.statusLambda, value: num(shown.lambda2, { sig: 4 }) }]}
        height="clamp(16rem, 40dvh, 24rem)" ariaLabel={t.alt} oninteract={takeOver} />
      <p class="hint">{t.viewerNote}</p>
      <section>
        <Segmented label={t.modeLabel} options={MODES.map((m) => ({ id: m, label: t.modes[m] }))} bind:value={modeChoice} onchange={() => { takeOver(); mode = modeChoice as ModeKey; }} />
        <label class="param"><span>{t.sagLabel} <strong data-testid="sag">{num(shownRatio, { sig: 3 })}</strong></span>
          <input type="range" min="0" max={LOG} step="1" value={toSlider(shownRatio, RANGES.spanOverSag)} aria-label={t.sagLabel}
            oninput={(e) => { takeOver(); params.spanOverSag = fromSlider(Number(e.currentTarget.value), RANGES.spanOverSag, 3); changed(); }} /></label>
        <label class="param"><span>{t.eaLabel} <strong data-testid="ea">{num(shownEa, { sig: 2 })}</strong></span>
          <input type="range" min="0" max={LOG} step="1" value={toSlider(shownEa, RANGES.eaScale)} aria-label={t.eaLabel}
            oninput={(e) => { takeOver(); params.eaScale = fromSlider(Number(e.currentTarget.value), RANGES.eaScale, 2); changed(); }} /></label>
        <div class="row">
          <button class="primary" onclick={() => { takeOver(); recompute(true); }} disabled={busy}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => setParams({ preset: 'fox' })} disabled={isDefault && !replaying && source === 'replay'}>{t.resetParams}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <div class="rs-table-scroll"><table class="modes" data-testid="modes">
          <thead><tr><th>{t.tableMode}</th><th>{t.tableEngine}</th><th>{t.tableTheory}</th><th>{t.tablePeriod}</th></tr></thead>
          <tbody>{#each MODES as m (m)}<tr class:on={m === mode}><td>{t.modes[m]}</td><td data-testid={`bar-${m}`}>{r3(shown.bars[SLOT[m]] / Math.PI)}</td><td>{r3(theory[SLOT[m]] / Math.PI)}</td><td>{num((2 * Math.PI) / shown.omegas[SLOT[m]], { sig: 3 })}</td></tr>{/each}</tbody>
        </table></div>
        <dl class="readout" data-testid="readout">
          <dt>{t.rCase}</dt><dd>{t.cases[run.case]}</dd>
          <dt>{t.rSpan}</dt><dd>{num(shown.span, { dp: 1 })} m</dd>
          <dt>{t.rSag}</dt><dd>{num(shown.sag, { sig: 3 })} m</dd>
          <dt>{t.rH}</dt><dd>{num(cb.h, { sig: 4 })} kN</dd>
          <dt>{t.rEA}</dt><dd>{num(cb.ea, { sig: 4 })} kN</dd>
          <dt>{t.rLambda}</dt><dd data-testid="lambda">{num(shown.lambda2, { sig: 4 })} ({num(lam, { dp: 3 })})</dd>
          <dt>{t.rTension}</dt><dd data-testid="tension">{r3(shown.hStar)}; {r3(tensionEq(shown.lambda2))}</dd>
        </dl>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <LineChart series={freqSeries} scatter={dots} dataTable xLabel={t.chartX} yLabel={t.chartY} height={280} point={[lam, shown.bars[slot] / Math.PI]} nearest="xy" />
        <p class="hint">{t.chartNote}</p>
      </section>
      <section>
        <h3>{t.tensionChartTitle}</h3>
        <LineChart series={tensionSeries} scatter={dots} dataTable xLabel={t.tensionChartX} yLabel={t.tensionChartY} height={220} point={[lam, shown.hStar]} nearest="xy" />
        <p class="hint">{t.tensionChartNote}</p>
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .cable { min-width: 0; font-size: 0.9rem; }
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
  .checks td:first-child, .checks th:first-child, .modes td:first-child, .modes th:first-child { text-align: left; }
  .modes tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
