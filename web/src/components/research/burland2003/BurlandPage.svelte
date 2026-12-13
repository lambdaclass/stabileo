<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num, qty } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { burlandStrings } from './strings';
  import {
    analyse, benchmark, CG_RANGE, closedForm, defaults, editorModel, equilibrium, FOUNDATIONS, geometry, KA_RANGE, layout, LEAN_RANGE, paper, presetOf, replay, replayAnalysis,
    WEIGHT_RANGE, type Analysis, type Foundation, type Params,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/burland-2003/VALIDATION.json';
  import published from '../../../../../research/case-studies/burland-2003/reference-results/published_comparison.json';

  const t = $derived(burlandStrings());
  const shared = $derived(rs());
  const LARGE = 10;
  const STEPS = replay.steps.length;

  let params = $state<Params>(defaults());
  let result = $state.raw<Analysis>(replayAnalysis());
  let baseline = $state.raw<number | null>(null);
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(140, 1800);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shown = $derived(replaying ? replayAnalysis(playback.shown % STEPS) : result);
  const p = $derived(shown.params);
  const state = $derived(shown.state);
  const geo = $derived(geometry(p, state));
  const top = $derived(Math.max(1, ...(replaying ? replay.steps[STEPS - 1].moment : result.state?.moment ?? [0]).map((m) => m / 1000)));
  const preset = $derived(presetOf(params.ka));
  let foundation = $state<string>(benchmark.defaults.stiffness);
  $effect(() => {
    foundation = preset ?? 'custom';
  });
  const weightShown = $derived(replaying ? p.weight : params.weight);
  const wh = $derived(p.weight * p.cg);
  const closed = $derived(closedForm(p));
  const moment = $derived(state ? state.moment[layout(p.cg, p.leanDeg).foundationElements] : null);
  const deg = (d: number, dp = 2) => `${num(d, { dp })}°`;
  const tiltText = (d: number) => (d > LARGE ? `> ${deg(LARGE, 0)}` : d < -LARGE ? `< ${deg(-LARGE, 0)}` : deg(d));
  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const mn = (kn: number, dp = 1) => num(kn / 1000, { dp });

  const sliderOf = (ka: number) => Math.log10(ka);
  let kaSlider = $state(sliderOf(params.ka));
  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? `${shared.replaySource} · ${fill(t.replayNote, { w: mn(benchmark.tower.weight) })}` : shared.liveSource);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;
  const comparisonNames = $derived(t.comparisonNames);
  const history = paper.history.points;
  const lin = paper.linearModels;
  const cw = paper.counterweight;
  const ux = paper.underexcavation;
  const words = $derived({
    height: num(paper.tower.heightM.value), weight: num(paper.tower.weightMN.value, { dp: 1 }), diameter: num(paper.tower.foundationDiameterM.value, { dp: 1 }),
    settlement: num(paper.tower.settlementM.value), tilt1990: num(history[4].tiltDeg, { dp: 1 }), rate: num(paper.history.rate1990ArcsecPerYear.value),
    w1: num(paper.construction.stages[0].weightMN), w2: num(paper.construction.stages[1].weightMN), w3: num(paper.construction.stages[2].weightMN),
    t1272: num(-history[0].tiltDeg, { dp: 1 }), t1278: num(history[1].tiltDeg, { dp: 1 }), t1360: num(history[2].tiltDeg, { dp: 1 }), t1817: num(history[3].tiltDeg, { dp: 1 }),
    catino: num(paper.history.catinoIncreaseDeg.value, { dp: 1 }), cg: num(paper.tower.centreOfGravityM.value, { dp: 1 }),
    critical: new Intl.NumberFormat(publicI18n.locale, { maximumFractionDigits: 0 }).format(paper.tower.weightMN.value * paper.tower.centreOfGravityM.value),
    k: num(lin.winklerModulusMNm3, { dp: 3 }), e: num(lin.halfSpaceModulusMNm2, { dp: 2 }), fsWinkler: num(lin.fsWinkler, { dp: 2 }), fsHalfSpace: num(lin.fsHalfSpace, { dp: 2 }),
    fe: num(paper.finiteElement.finalTiltDeg.value, { dp: 2 }), cwForce: num(cw.forceMN, { dp: 2 }), cwArm: num(cw.leverArmM, { dp: 1 }), cwRotation: num(cw.rotationArcsec),
    cwStiffness: new Intl.NumberFormat(publicI18n.locale).format(cw.rotationalStiffnessMNm), fsCounterweight: num(cw.fs),
    preVolume: num(ux.preliminary.volumeM3), preHoles: num(ux.preliminary.holes), preRotation: num(ux.preliminary.rotationArcsec.march2000),
    fullVolume: num(ux.final.volumeM3), fullHoles: num(ux.final.holes), penetration: num(ux.final.maxPenetrationM),
    strip: num(benchmark.foundation.diameter / benchmark.foundation.strips.length, { dp: 2 }),
    m1990: num(paper.tower.situation1990.momentMNm), e1990: num(paper.tower.situation1990.eccentricityM, { dp: 1 }),
  });
  const LEAN_TODAY = 0.57;
  const LOWER_MM = 48;

  const series = $derived.by((): Series[] => {
    const yTop = 8;
    const yBottom = -0.5;
    const critical = (shown.factor * p.weight) / 1000;
    const out: Series[] = [
      { name: t.seriesOurs, color: 'var(--rs-plot-ours)', points: shown.curve },
      { name: t.seriesHistory, color: 'var(--rs-plot-ref)', points: history.map((h) => [h.weightMN, h.tiltDeg] as [number, number]), markers: true },
      { name: t.seriesWeight, color: 'var(--rs-plot-axis)', points: [[paper.tower.weightMN.value, yBottom], [paper.tower.weightMN.value, yTop]], dashed: true },
    ];
    if (critical <= WEIGHT_RANGE[1] / 1000) out.push({ name: t.seriesCritical, color: 'var(--st-danger, #c53030)', points: [[critical, yBottom], [critical, yTop]], dashed: true });
    return out;
  });

  async function recompute() {
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const snapshot = $state.snapshot(params);
    busy = true;
    failed = false;
    try {
      const next = await analyse(snapshot);
      const before = snapshot.lowering > 0 && next.state ? (await equilibrium({ ...snapshot, lowering: 0 }))?.tiltDeg ?? null : null;
      if (id !== request) return;
      result = next;
      baseline = before;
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

  function pickFoundation() {
    if (foundation === 'custom') return;
    params.ka = benchmark.stiffness[foundation as Foundation];
    kaSlider = sliderOf(params.ka);
    changed();
  }

  function slideStiffness() {
    params.ka = Number((10 ** kaSlider).toPrecision(3));
    changed(150);
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    params = defaults();
    kaSlider = sliderOf(params.ka);
    result = replayAnalysis();
    baseline = null;
    source = 'replay';
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const next = defaults();
    if (typeof q.foundation === 'string' && FOUNDATIONS.some((f) => f === q.foundation)) next.ka = benchmark.stiffness[q.foundation as Foundation];
    if (typeof q.weight === 'number') next.weight = q.weight;
    if (typeof q.leanDeg === 'number') next.leanDeg = q.leanDeg;
    if (typeof q.lowering === 'number') next.lowering = q.lowering;
    params = next;
    kaSlider = sliderOf(params.ka);
    recompute();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel($state.snapshot(params), { model: `${shared.notDesign} · ${t.modelName}`, load: t.loadCase, material: t.material, section: t.section }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    playback.setCount(STEPS);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); };
  });
</script>

<ExperimentShell paperId="burland-2003" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/burland-2003"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} {comparisonNames}
  actions={{ goToStep: () => playback.interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.towerTitle}</h2><p>{fill(t.towerText, words)}</p>
    <h2>{t.historyTitle}</h2><p>{fill(t.historyText, words)}</p>
    <h2>{t.instabilityTitle}</h2><p>{fill(t.instabilityText, words)}</p><p>{fill(t.estimatesText, words)}</p>
    <p><ExperimentLink params={{ foundation: 'halfSpace' }}>{t.tryHalfSpace}</ExperimentLink> · <ExperimentLink params={{ foundation: 'winkler' }}>{t.tryWinkler}</ExperimentLink></p>
    <h2>{t.stabilisationTitle}</h2><p>{fill(t.stabilisationText, words)}</p><p>{fill(t.underexcavationText, words)}</p>
    <p><ExperimentLink params={{ foundation: 'counterweight' }}>{t.tryCounterweight}</ExperimentLink> · <ExperimentLink params={{ lowering: LOWER_MM / 1000 }}>{fill(t.tryLowering, { mm: num(LOWER_MM) })}</ExperimentLink></p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p><p>{fill(t.extractionText, words)}</p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <p><ExperimentLink params={{ leanDeg: LEAN_TODAY }}>{fill(t.tryLean, { lean: num(LEAN_TODAY, { dp: 2 }), tilt: num(history[4].tiltDeg, { dp: 1 }) })}</ExperimentLink> · <ExperimentLink params={{ weight: paper.construction.stages[1].weightMN * 1000 }}>{fill(t.tryStage, { w: num(paper.construction.stages[1].weightMN) })}</ExperimentLink> · <ExperimentLink params={{ lowering: LOWER_MM / 1000 }}>{fill(t.tryLowering, { mm: num(LOWER_MM) })}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{fill(t.limitsText, words)}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="burland" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.foundation} options={FOUNDATIONS.map((f) => ({ id: f, label: t.foundations[f] }))} bind:value={foundation} onchange={pickFoundation} />
      <p class="hint">{t.foundationNotes[foundation] ?? t.foundationNotes.custom}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={2} values={geo.values} perCell
        range={{ min: 0, max: top }} colourMap="sequential" title={t.viewerTitle} unit="MN·m" displacement={geo.displacement} deformScale={1} lineWidth={4} view={[-16, -5, 34, 62]}
        status={[{ label: t.statusTilt, value: state ? tiltText(state.tiltDeg) : t.unstable }, { label: t.statusFactor, value: num(shown.factor, { dp: 3 }) }]}
        height="clamp(17.5rem, 42dvh, 26rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{t.viewerNote}</p>
      <section>
        <label class="param"><span>{t.stiffness} <strong>{qty(params.ka / 1000, 'MN·m/rad', { dp: 0 })}</strong></span>
          <input type="range" min={Math.log10(KA_RANGE[0])} max={Math.log10(KA_RANGE[1])} step="0.01" bind:value={kaSlider} oninput={slideStiffness} /></label>
        <label class="param"><span>{t.weight} <strong>{qty(weightShown / 1000, 'MN', { dp: 1 })}</strong></span>
          <input type="range" min={WEIGHT_RANGE[0]} max={WEIGHT_RANGE[1]} step="100" value={weightShown} oninput={(e) => { params.weight = Number(e.currentTarget.value); changed(150); }} /></label>
        <label class="param"><span>{t.cg} <strong>{qty(params.cg, 'm', { dp: 1 })}</strong></span>
          <input type="range" min={CG_RANGE[0]} max={CG_RANGE[1]} step="0.1" bind:value={params.cg} oninput={() => changed(150)} /></label>
        <label class="param"><span>{t.lean} <strong>{deg(params.leanDeg)}</strong></span>
          <input type="range" min={LEAN_RANGE[0]} max={LEAN_RANGE[1]} step="0.01" bind:value={params.leanDeg} oninput={() => changed(150)} /></label>
        <label class="param"><span>{t.lowering} <strong>{qty(params.lowering * 1000, 'mm', { dp: 0 })}</strong></span>
          <input type="range" min="0" max={benchmark.extraction.maxLowering} step="0.001" bind:value={params.lowering} oninput={() => changed(150)} /></label>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        {#if !state}<p class="alert" data-testid="unstable">{t.unstableText}</p>{/if}
        <dl class="results" data-testid="results">
          <dt>{t.rTilt}</dt><dd data-testid="tilt">{state ? tiltText(state.tiltDeg) : t.unstable}</dd>
          <dt>{t.rClosed}</dt><dd>{closed === null ? t.unstable : tiltText(closed)}</dd>
          {#if state && p.leanDeg > 0 && p.lowering === 0}<dt>{t.rAmplification}</dt><dd>{fill(t.timesN, { n: num(state.tiltDeg / p.leanDeg, { dp: 2 }) })}</dd>{/if}
          <dt>{t.rFactor}</dt><dd data-testid="factor"><strong class:over={shown.factor <= 1}>{num(shown.factor, { dp: 3 })}</strong></dd>
          <dt>{t.rStiffness}</dt><dd>{qty(p.ka / 1000, 'MN·m/rad', { dp: 0 })}</dd>
          <dt>{t.rCritical}</dt><dd>{qty(wh / 1000, 'MN·m/rad', { dp: 0 })}</dd>
          <dt>{t.rCriticalWeight}</dt><dd>{qty((shown.factor * p.weight) / 1000, 'MN', { dp: 1 })}</dd>
          <dt>{t.rCriticalHeight}</dt><dd>{qty(shown.factor * p.cg, 'm', { dp: 1 })}</dd>
          {#if state && moment !== null}<dt>{t.rMoment}</dt><dd>{qty(moment / 1000, 'MN·m', { dp: 0 })}</dd>{/if}
          {#if state && p.lowering > 0 && baseline !== null && !replaying}<dt>{t.rExtraction}</dt><dd data-testid="extraction">{deg(state.tiltDeg - baseline)}</dd>
            <dt>{t.rMeasured}</dt><dd>{fill(t.measuredValue, { d: num(ux.final.reductionDeg, { dp: 1 }) })}</dd>{/if}
        </dl>
        {#if state && Math.abs(state.tiltDeg) > LARGE}<p class="hint">{fill(t.largeText, { limit: num(LARGE) })}</p>{/if}
        {#snippet scatter(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
          {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="4" style:fill={s.color} fill-opacity="0.9" />{/each}
        {/snippet}
        <LineChart {series} {scatter} dataTable xLabel={t.chartX} yLabel={t.chartY} height={260} point={state && Math.abs(state.tiltDeg) <= 8 ? [p.weight / 1000, state.tiltDeg] : null} />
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
  .burland { min-width: 0; font-size: 0.9rem; }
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
  .results { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.25rem 0.75rem; margin: 0; font-size: 0.85rem; }
  .results dt { color: var(--fg-2); }
  .results dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .over { color: var(--st-danger, #c53030); }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
