<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Sci from '../shell/Sci.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num } from '../shell/format';
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { bazantZhouStrings } from './strings';
  import {
    clamp, DEFAULT, DEFORM_SCALE, EI, FRAMES, G, HEIGHTS, IMPACT_DT, IMPACT_NODE, IMPACT_STEPS, IMPULSE, NODE_COUNT, overload, pivotForce, plasticShear,
    PRINTED, RANGES, release, replayDrop, replayImpact, runDrop, runImpact, TOTAL_MASS, wasm, type Drop, type Impact, type Settings,
  } from './case';
  import validation from '../../../../../research/case-studies/bazant-zhou-2002/VALIDATION.json';
  import published from '../../../../../research/case-studies/bazant-zhou-2002/reference-results/published_comparison.json';

  const t = $derived(bazantZhouStrings());
  const shared = $derived(rs());

  let params = $state<Settings>({ ...DEFAULT });
  let impact = $state.raw<Impact>(replayImpact());
  let fall = $state.raw<Drop>(replayDrop());
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let reduced = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const playback = new Playback(90, 2000);

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const pct = (v: number) => {
    const n = num(100 * v, { dp: 1 });
    return publicI18n.locale === 'tr' ? `%${n}` : ['hu', 'zh', 'ja', 'ko'].some((l) => l === publicI18n.locale) ? `${n}%` : `${n} %`;
  };
  const H = HEIGHTS[NODE_COUNT - 1];
  const xy = HEIGHTS.flatMap((y) => [0, y]);
  const cells = Array.from({ length: NODE_COUNT - 1 }, (_, i) => [i, i + 1]).flat();

  const frame = $derived(Math.min(playback.shown, FRAMES));
  const shownUx = $derived(impact.frames[frame]);
  const peakAll = $derived(Math.max(1e-9, ...impact.frames.flat().map(Math.abs)));
  const values = $derived(shownUx.map((v) => Math.abs(v) / peakAll));
  const displacement = $derived(shownUx.flatMap((v) => [v, 0]));
  const frameTime = $derived((frame * IMPACT_STEPS * IMPACT_DT) / FRAMES);

  const meq = $derived(impact.meqFraction * TOTAL_MASS);
  const v0 = $derived((IMPULSE * 1000) / meq);
  const w0 = $derived((v0 * impact.period) / (2 * Math.PI));
  const topPeak = $derived(Math.max(...impact.topUx.map(Math.abs)));

  const swaySeries = $derived.by<Series[]>(() => {
    const n = impact.nodeUx.length;
    const dt = (IMPACT_STEPS * IMPACT_DT) / (n - 1);
    const pts = (h: number[]) => h.map((v, i) => [i * dt, v] as [number, number]);
    const one = Array.from({ length: 161 }, (_, k) => { const s = (k * IMPACT_STEPS * IMPACT_DT) / 160; return [s, w0 * Math.sin((2 * Math.PI * s) / impact.period)] as [number, number]; });
    return [
      { name: t.sStruck, color: 'var(--rs-plot-ours)', points: pts(impact.nodeUx) },
      { name: t.sTop, color: 'var(--rs-plot-exact)', points: pts(impact.topUx) },
      { name: t.sOneMode, color: 'var(--rs-plot-axis)', dashed: true, points: one },
    ];
  });

  const meqSeries = $derived.by<Series[]>(() => {
    const omega = (2 * Math.PI) / impact.period;
    const curve = HEIGHTS.filter((z) => z >= 0.5 * H).map((z) => [z, (3 * EI * 1000) / z ** 3 / omega ** 2 / TOTAL_MASS] as [number, number]);
    return [
      { name: t.sMeq, color: 'var(--rs-plot-ours)', points: curve },
      { name: t.sPaper44, color: 'var(--rs-plot-axis)', dashed: true, points: [[curve[0][0], PRINTED.aircraft.meqFraction], [H, PRINTED.aircraft.meqFraction]] },
    ];
  });

  const massKg = $derived(params.massT * 1000);
  const stiffness = $derived(params.stiffnessGNm * 1e9);
  const eq1 = $derived(overload(massKg, params.fallM, stiffness));
  const fallSeries = $derived.by<Series[]>(() => {
    const k = stiffness / 1000;
    const w = (massKg / 1000) * G;
    const all = fall.uz.map((u, i) => [i * fall.dt, (-u * k) / w] as [number, number]);
    const top = all.reduce((b, q, i) => (q[1] > all[b][1] ? i : b), 0);
    const end0 = all.findIndex((q, i) => i > top && q[1] <= 0);
    const pts = end0 > 0 ? all.slice(0, end0) : all;
    if (end0 > 0) {
      const [[ta, pa], [tb, pb]] = [all[end0 - 1], all[end0]];
      pts.push([ta + ((tb - ta) * pa) / (pa - pb), 0]);
    }
    const end = pts[pts.length - 1]?.[0] ?? 1;
    return [
      { name: t.sEngineFall, color: 'var(--rs-plot-ours)', points: pts },
      { name: t.sEq1, color: 'var(--rs-plot-axis)', dashed: true, points: [[0, eq1], [end, eq1]] },
    ];
  });
  const energy = $derived(release(massKg, params.fallM));

  const pv = PRINTED.pivot;
  const fpCold = plasticShear(pv.columns, pv.mpMNm, pv.h1M);
  const thetaZero = 0.5 * (Math.asin(fpCold / pivotForce(pv.massKg, 45)) * 180) / Math.PI;

  const row = (id: string) => published.checks.find((c) => c.id === id)!;
  const words = $derived({
    overloadPaper: num(row('overload').reference, {}), overloadEngine: num(replayDrop().overload, { dp: 2 }),
    perFloor: num(row('per-floor').computed, { dp: 1 }), release: num(row('release').computed, { dp: 1 }), energyRatio: num(row('energy-ratio').computed, { dp: 1 }),
    freeFall: num(row('free-fall').computed, { dp: 2 }), v0: num(row('v0-ms').computed, { dp: 2 }), v0kmh: num(row('v0-kmh').computed, { dp: 1 }), w0: num(row('w0').computed, { dp: 2 }),
    zImpact: num(HEIGHTS[IMPACT_NODE - 1], { dp: 0 }), swing: num(row('w0-engine').computed, { dp: 3 }),
    fmax: num(row('fmax').computed, { dp: 0 }), fp: num(row('fp').computed, { dp: 1 }), pivotRatio: num(row('pivot-ratio').computed, { dp: 1 }), theta: num(row('theta').computed, { dp: 1 }),
    storeyFall: num(row('storey-fall').computed, { dp: 2 }),
  });

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;

  async function runLive(which: 'both' | 'fall' | 'impact' = 'both') {
    const id = ++request;
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      if (id !== request) return;
      const nextFall = which === 'impact' ? fall : runDrop(w, massKg, params.fallM, stiffness);
      const nextImpact = which === 'fall' ? impact : runImpact(w, params.node);
      if (id !== request) return;
      fall = nextFall;
      impact = nextImpact;
      source = 'live';
    } catch (error) {
      console.error('bazant-zhou-2002 live run', error);
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  function schedule(which: 'fall' | 'impact') {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void runLive(which); }, 120);
  }

  function takeOver() {
    if (playback.auto) playback.interact();
  }

  function restart() {
    request++;
    if (timer) clearTimeout(timer);
    busy = false;
    failed = false;
    params = { ...DEFAULT };
    impact = replayImpact();
    fall = replayDrop();
    source = 'replay';
    playback.auto = true;
    playback.setCount(FRAMES + 1);
    startReplay();
  }

  function startReplay() {
    playback.startAutoplay({ reducedMotion: reduced, narrow: matchMedia('(max-width: 600px)').matches });
  }

  const PRESETS: Record<string, Partial<Settings>> = {
    paper: { ...DEFAULT }, soft: { stiffnessGNm: 20 }, paperFall: { massT: DEFAULT.massT, fallM: DEFAULT.fallM, stiffnessGNm: DEFAULT.stiffnessGNm }, high: { node: NODE_COUNT }, paperImpact: { node: IMPACT_NODE },
  };

  function setParams(q: Record<string, number | string | boolean>) {
    takeOver();
    const preset = typeof q.preset === 'string' && Object.hasOwn(PRESETS, q.preset) ? PRESETS[q.preset] : null;
    const next: Settings = { ...params, ...(preset ?? {}) };
    next.massT = clamp(q.massT, RANGES.massT) ?? next.massT;
    next.fallM = clamp(q.fallM, RANGES.fallM) ?? next.fallM;
    next.stiffnessGNm = clamp(q.stiffnessGNm, RANGES.stiffnessGNm) ?? next.stiffnessGNm;
    const node = clamp(q.node, [2, NODE_COUNT]);
    if (node !== null) next.node = Math.round(node);
    const fallMoved = next.massT !== params.massT || next.fallM !== params.fallM || next.stiffnessGNm !== params.stiffnessGNm;
    const nodeMoved = next.node !== params.node;
    params = next;
    if (q.preset === 'paper') { impact = replayImpact(); fall = replayDrop(); source = 'replay'; void runLive('both'); }
    else if (fallMoved || nodeMoved) void runLive(fallMoved && nodeMoved ? 'both' : fallMoved ? 'fall' : 'impact');
  }

  $effect(() => { playback.setCount(FRAMES + 1); });

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    narrow = phone.matches;
    reduced = motionQuery.matches;
    const onPhone = () => { narrow = phone.matches; };
    const onMotion = () => { reduced = motionQuery.matches; };
    phone.addEventListener('change', onPhone);
    motionQuery.addEventListener('change', onMotion);
    playback.setCount(FRAMES + 1);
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

  const reaction: [number, number][] = Array.from({ length: 91 }, (_, k) => [k / 2, pivotForce(pv.massKg, k / 2)]);
  const pivotChart: Series[] = [
    { name: '', color: 'var(--rs-plot-ours)', points: reaction },
    { name: '', color: 'var(--rs-plot-axis)', dashed: true, points: [[0, fpCold], [45, fpCold]] },
  ];
  const pivotNamed = $derived<Series[]>([{ ...pivotChart[0], name: t.sReaction }, { ...pivotChart[1], name: t.sShear }]);

  const viewBox = $derived<[number, number, number, number]>(narrow ? [-0.55 * H, -0.04 * H, 0.55 * H, 1.06 * H] : [-0.45 * H, -0.04 * H, 0.45 * H, 1.06 * H]);
  const isDefault = $derived(params.massT === DEFAULT.massT && params.fallM === DEFAULT.fallM && params.stiffnessGNm === DEFAULT.stiffnessGNm && params.node === DEFAULT.node);
</script>

<ExperimentShell paperId="bazant-zhou-2002" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/case-studies/bazant-zhou-2002"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  comparison={published.checks} comparisonNames={t.rowNames}
  actions={{ goToStep: () => {}, setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.fallTitle}</h2><p>{fill(t.fallText, words)}</p>
    <p><ExperimentLink params={{ preset: 'soft' }}>{t.tryFall}</ExperimentLink> · <ExperimentLink params={{ preset: 'paperFall' }}>{t.tryFallPaper}</ExperimentLink></p>
    <h2>{t.energyTitle}</h2><p>{fill(t.energyText, words)}</p>
    <h2>{t.freeTitle}</h2><p>{fill(t.freeText, words)}</p>
    <h2>{t.aircraftTitle}</h2><p>{fill(t.aircraftText, words)}</p>
    <p><ExperimentLink params={{ preset: 'high' }}>{t.tryHigh}</ExperimentLink> · <ExperimentLink params={{ preset: 'paperImpact' }}>{t.tryPaperImpact}</ExperimentLink></p>
    <h2>{t.pivotTitle}</h2><p>{fill(t.pivotText, words)}</p>
    <h2>{t.columnTitle}</h2><p>{fill(t.columnText, words)}</p>
    <h2>{t.lessonsTitle}</h2><p>{t.lessonsText}</p>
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
    <div bind:this={host} class="wtc" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} {xy} {cells} cellSize={2} {values} lineWidth={6}
        {displacement} deformScale={DEFORM_SCALE} range={{ min: 0, max: 1 }} colourMap="sequential" title={t.viewerTitle} unit="" showMesh={false} view={viewBox}
        status={[{ label: t.statusTime, value: `${num(frameTime, { dp: 1 })} s` }, { label: t.statusStruck, value: `${num(HEIGHTS[impact.node - 1], { dp: 0 })} m` }, { label: t.statusTop, value: `${num(shownUx[NODE_COUNT - 1], { dp: 3 })} m` }]}
        height="clamp(16rem, 42dvh, 26rem)" ariaLabel={t.alt} oninteract={takeOver} />
      <p class="hint">{fill(t.viewerNote, { scale: String(DEFORM_SCALE) })}</p>
      <section>
        <label class="param"><span>{t.timeLabel} <strong data-testid="time">{num(frameTime, { dp: 1 })}</strong></span>
          <input type="range" min="0" max={FRAMES} step="1" value={frame} aria-label={t.timeLabel}
            oninput={(e) => { takeOver(); playback.shown = Number(e.currentTarget.value); }} /></label>
        <label class="param"><span>{t.nodeLabel} <strong data-testid="height">{num(HEIGHTS[params.node - 1], { dp: 0 })}</strong></span>
          <input type="range" min="17" max={NODE_COUNT} step="1" value={params.node} aria-label={t.nodeLabel}
            oninput={(e) => { takeOver(); params.node = Number(e.currentTarget.value); schedule('impact'); }} /></label>
        <label class="param"><span>{t.massLabel} <strong data-testid="mass">{num(params.massT, { dp: 0 })}</strong></span>
          <input type="range" min={RANGES.massT[0]} max={RANGES.massT[1]} step="1000" value={params.massT} aria-label={t.massLabel}
            oninput={(e) => { takeOver(); params.massT = Number(e.currentTarget.value); schedule('fall'); }} /></label>
        <label class="param"><span>{t.fallLabel} <strong data-testid="fall">{num(params.fallM, { dp: 1 })}</strong></span>
          <input type="range" min={RANGES.fallM[0]} max={RANGES.fallM[1]} step="0.1" value={params.fallM} aria-label={t.fallLabel}
            oninput={(e) => { takeOver(); params.fallM = Number(e.currentTarget.value); schedule('fall'); }} /></label>
        <label class="param"><span>{t.stiffLabel} <strong data-testid="stiffness">{num(params.stiffnessGNm, { dp: 0 })}</strong></span>
          <input type="range" min={RANGES.stiffnessGNm[0]} max={RANGES.stiffnessGNm[1]} step="1" value={params.stiffnessGNm} aria-label={t.stiffLabel}
            oninput={(e) => { takeOver(); params.stiffnessGNm = Number(e.currentTarget.value); schedule('fall'); }} /></label>
        <div class="row">
          <button class="primary" onclick={() => { takeOver(); void runLive('both'); }} disabled={busy}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => setParams({ preset: 'paper' })} disabled={isDefault && source === 'replay' && !playback.auto}>{t.resetParams}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.rPeriod}</dt><dd data-testid="period">{num(impact.period, { dp: 3 })} s</dd>
          <dt>{t.rMeq}</dt><dd data-testid="meq">{pct(impact.meqFraction)}</dd>
          <dt>{t.rV0}</dt><dd>{num(v0, { dp: 3 })} m/s</dd>
          <dt>{t.rW0}</dt><dd>{num(w0, { dp: 3 })} m</dd>
          <dt>{t.rSwing}</dt><dd data-testid="swing">{num(impact.firstSwing, { dp: 3 })} m</dd>
          <dt>{t.rTop}</dt><dd>{num(topPeak, { dp: 3 })} m</dd>
        </dl>
      </section>
      <section>
        <h3>{t.swayTitle}</h3>
        <LineChart series={swaySeries} dataTable xLabel={t.swayX} yLabel={t.swayY} height={240} marker={frameTime} nearest="xy" />
      </section>
      <section>
        <h3>{t.meqTitle}</h3>
        <LineChart series={meqSeries} dataTable xLabel={t.meqX} yLabel={t.meqY} height={220} point={[HEIGHTS[impact.node - 1], impact.meqFraction]} nearest="xy" />
      </section>
      <section>
        <h3>{t.fallChartTitle}</h3>
        <LineChart series={fallSeries} dataTable xLabel={t.fallX} yLabel={t.fallY} height={220} nearest="xy" />
        <h3>{t.fallReadTitle}</h3>
        <dl class="readout" data-testid="fall-readout">
          <dt>{t.rOverloadEngine}</dt><dd data-testid="overload">{num(fall.overload, { dp: 2 })}</dd>
          <dt>{t.rOverloadEq1}</dt><dd data-testid="eq1">{num(eq1, { dp: 2 })}</dd>
          <dt>{t.rRelease}</dt><dd>{num(energy, { dp: 2 })} GN·m</dd>
          <dt>{t.rRatio}</dt><dd data-testid="ratio">{num(energy / PRINTED.energy.plasticGNm, { dp: 1 })}</dd>
        </dl>
      </section>
      <section>
        <h3>{t.pivotChartTitle}</h3>
        <LineChart series={pivotNamed} dataTable xLabel={t.pivotX} yLabel={t.pivotY} height={220} marker={thetaZero} point={[thetaZero, fpCold]} nearest="xy" />
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .wtc { min-width: 0; font-size: 0.9rem; }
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
