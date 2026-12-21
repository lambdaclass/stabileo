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
  import { fajfarStrings } from './strings';
  import {
    capacity, clamp, DEFAULT, DEFORM_SCALE, demand, demandCurve, drawing, drawn, DUCTILITIES, elementPlace, eventState, floors, G, HEIGHTS, LEVELS,
    live, PATTERNS, RANGES, replay, replayPeriod, replayPush, ROOF, stateAt, wasm, type PatternKey, type Push, type Settings,
  } from './case';
  import validation from '../../../../../research/benchmarks/fajfar-2000/VALIDATION.json';
  import published from '../../../../../research/benchmarks/fajfar-2000/reference-results/published_comparison.json';
  import paperData from '../../../../../research/benchmarks/fajfar-2000/reference-results/paper-data.json';

  const t = $derived(fajfarStrings());
  const shared = $derived(rs());

  let params = $state<Settings>({ ...DEFAULT });
  let push = $state.raw<Push>(replayPush(DEFAULT.pattern));
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let reduced = $state(false);
  let patternChoice = $state<string>(DEFAULT.pattern);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(650, 2200);

  const cap = $derived(capacity(push));
  const dem = $derived(demand(cap, params.ag, params.tc));
  const target = $derived(stateAt(push, dem.dt));
  const frames = $derived(push.events.length + 1);
  const shownIndex = $derived(Math.min(playback.shown, frames - 1));
  const atTarget = $derived(shownIndex >= push.events.length);
  const state = $derived(atTarget ? target : eventState(push, shownIndex));
  const geo = drawing();
  const pic = $derived(drawn(state));
  const roofShown = $derived(state.ux[ROOF - 1]);
  const shearShown = $derived(atTarget ? shearAt(dem.dt) : push.events[shownIndex].shear);
  const fl = $derived(floors(target.ux));

  function shearAt(dt: number): number {
    let prev = { d: 0, v: 0 };
    for (const e of push.events) {
      const d = e.ux[ROOF - 1];
      if (dt <= d) return prev.v + ((dt - prev.d) / (d - prev.d)) * (e.shear - prev.v);
      prev = { d, v: e.shear };
    }
    return prev.v;
  }

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const cm = (v: number, dp = 1) => num(100 * v, { dp });
  const pct = (v: number) => {
    const n = num(100 * v, { dp: 2 });
    return publicI18n.locale === 'tr' ? `%${n}` : ['hu', 'zh', 'ja', 'ko'].some((l) => l === publicI18n.locale) ? `${n}%` : `${n} %`;
  };
  const row = (id: string) => published.checks.find((c) => c.id === id)!;
  const printed = paperData.example.printed;
  const paperCap = capacity(replayPush('paper'));
  const paperAt = (ag: number) => demand(paperCap, ag, DEFAULT.tc);
  const paperDrifts = floors(stateAt(replayPush('paper'), paperAt(0.6).dt).ux).drifts;
  const dtOf = (key: PatternKey) => cm(demand(capacity(replayPush(key)), 0.6, DEFAULT.tc).dt);
  const lastPaper = replay.patterns.paper.events[replay.patterns.paper.events.length - 1];
  const words = $derived({
    mStar: num(row('m-star').reference, {}), gamma: num(row('gamma').reference, { dp: 2 }), fy: num(printed.FyStar, {}), dy: num(printed.DyStarCm, { dp: 1 }),
    tStar: num(row('t-star').reference, { dp: 2 }), dt60: num(row('dt-060').reference, { dp: 1 }), dt30: num(row('dt-030').reference, { dp: 1 }), dt15: num(row('dt-015').reference, { dp: 1 }),
    rows: String(published.checks.length),
    events: String(replay.patterns.paper.events.length), roofMech: cm(lastPaper.ux[ROOF - 1]),
    period: num(replayPeriod, { dp: 2 }),
    dtUniform: dtOf('uniform'), dtPaper: dtOf('paper'), dtMode: dtOf('mode'),
    d1: cm(paperDrifts[0]), d4: cm(paperDrifts[3]),
    pdt60: num(row('dt-060').reference, { dp: 1 }), pdt30: num(row('dt-030').reference, { dp: 1 }), pdt15: num(row('dt-015').reference, { dp: 1 }),
  });
  const ourWords = $derived({
    ...words, tStar: num(paperCap.tStar, { dp: 2 }), fy: num(paperCap.fy, { dp: 0 }), dy: cm(paperCap.dy, 2), say: num(paperCap.say / G, { dp: 3 }),
    dt60: cm(paperAt(0.6).dt), dt30: cm(paperAt(0.3).dt), dt15: cm(paperAt(0.15).dt),
  });

  const xMax = $derived(Math.max(10, 100 * 1.2 * Math.max(dem.sd, dem.sde, cap.dm)));
  const adSeries = $derived.by<Series[]>(() => {
    const family: [number, number][] = [];
    for (const mu of DUCTILITIES) family.push(...demandCurve(params.ag, params.tc, mu, xMax), [NaN, NaN]);
    const out: Series[] = [
      { name: t.sCapacity, color: 'var(--rs-plot-ours)', points: cap.points.map(([d, f]) => [100 * d, f / cap.mStar / G] as [number, number]) },
      { name: t.sElastic, color: 'var(--rs-plot-exact)', points: demandCurve(params.ag, params.tc, 1, xMax) },
      { name: t.sFamily, color: 'var(--rs-plot-axis)', points: family },
      { name: t.sBilinear, color: 'var(--fg)', points: [[0, 0], [100 * cap.dy, cap.say / G], [xMax, cap.say / G]] },
      { name: t.sPeriod, color: 'var(--rs-plot-axis)', dashed: true, points: [[0, 0], [100 * dem.sde, dem.sae / G]] },
    ];
    if (dem.mu > 1) out.splice(2, 0, { name: fill(t.sDemand, { mu: num(dem.mu, { dp: 2 }) }), color: 'var(--st-green-text)', points: demandCurve(params.ag, params.tc, dem.mu, xMax) });
    return out;
  });
  const adPoint = $derived<[number, number]>([100 * dem.sd, Math.min(dem.sae, cap.say) / G]);

  const pushSeries = $derived<Series[]>([
    { name: t.sPush, color: 'var(--rs-plot-ours)', points: [[0, 0], ...push.events.map((e) => [100 * e.ux[ROOF - 1], e.shear] as [number, number]), ...(dem.dt > lastRoof(push) ? [[100 * dem.dt * 1.1, push.events[push.events.length - 1].shear] as [number, number]] : [])] },
    { name: t.sEvents, color: 'var(--rs-plot-ours)', markers: true, points: push.events.map((e) => [100 * e.ux[ROOF - 1], e.shear] as [number, number]) },
    { name: t.sBilinear, color: 'var(--fg)', points: [[0, 0], [100 * cap.gamma * cap.dy, cap.gamma * cap.fy], [100 * Math.max(cap.gamma * cap.dm, dem.dt * 1.1), cap.gamma * cap.fy]] },
  ]);
  function lastRoof(p: Push) { return p.events[p.events.length - 1].ux[ROOF - 1]; }

  const levelDrifts = $derived(LEVELS.map((ag) => floors(stateAt(push, demand(cap, ag, DEFAULT.tc).dt).ux).drifts));
  const steps = (d: number[]): [number, number][] => d.flatMap((v, s) => [[100 * v, HEIGHTS[s]], [100 * v, HEIGHTS[s + 1]]] as [number, number][]);
  const driftSeries = $derived<Series[]>([
    { name: t.sDisplacement, color: 'var(--rs-plot-ours)', points: fl.floors.map((v, f) => [100 * v, HEIGHTS[f]] as [number, number]) },
    { name: t.sDrift, color: 'var(--st-green-text)', points: steps(fl.drifts) },
    ...LEVELS.map((ag, k): Series => ({ name: fill(t.sLevels, { ag: num(ag, { dp: 2 }) }), color: 'var(--rs-plot-axis)', points: steps(levelDrifts[k]) })),
  ]);

  const ratio = (r: number, tt: number) => (tt < params.tc ? (1 + ((r - 1) * params.tc) / tt) / r : 1);
  const ratioSeries = $derived.by<Series[]>(() => {
    const ts: number[] = [];
    for (let k = 15; k <= 200; k++) ts.push(k / 100);
    const r = Math.max(1, dem.r);
    const curve = (rr: number) => ts.map((x) => [x, ratio(rr, x)] as [number, number]);
    return [
      { name: fill(t.sRatio, { r: num(r, { dp: 2 }) }), color: 'var(--rs-plot-ours)', points: curve(r) },
      { name: t.sRatio2, color: 'var(--rs-plot-axis)', points: curve(2) },
      { name: t.sRatio4, color: 'var(--rs-plot-exact)', points: curve(4) },
    ];
  });
  const ratioY = $derived(dem.r > 1 ? ratio(dem.r, cap.tStar) : 1);

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;

  function hingeText(element: number, end: string): string {
    const p = elementPlace(element);
    const key = p.kind === 'beam' ? (end === 'start' ? 'beamStart' : 'beamEnd') : end === 'start' ? 'columnStart' : 'columnEnd';
    return p.kind === 'beam'
      ? fill(t.beam, { level: String(p.level), bay: t.bays[p.line], end: t.ends[key] })
      : fill(t.column, { level: String(p.level), line: t.lines[p.line], end: t.ends[key] });
  }

  async function runLive(pattern: PatternKey) {
    const id = ++request;
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      if (id !== request) return;
      const next = live(w, pattern);
      if (id !== request) return;
      push = next;
      source = 'live';
    } catch (error) {
      console.error('fajfar-2000 live run', error);
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  function takeOver() {
    if (playback.auto) playback.interact();
  }

  function choosePattern(pattern: PatternKey) {
    takeOver();
    if (pattern !== params.pattern) {
      params.pattern = pattern;
      push = replayPush(pattern);
      source = 'replay';
    }
    playback.shown = push.events.length;
    void runLive(pattern);
  }

  function restart() {
    request++;
    busy = false;
    failed = false;
    params = { ...DEFAULT };
    push = replayPush(DEFAULT.pattern);
    source = 'replay';
    playback.auto = true;
    playback.setCount(push.events.length + 1);
    startReplay();
  }

  function startReplay() {
    playback.startAutoplay({ reducedMotion: reduced, narrow: matchMedia('(max-width: 600px)').matches });
  }

  const PRESETS: Record<string, Partial<Settings>> = {
    paper: { ...DEFAULT }, short: { tc: 1.0 }, equal: { tc: 0.6 }, g60: { ag: 0.6 }, g30: { ag: 0.3 }, g15: { ag: 0.15 },
  };

  function setParams(q: Record<string, number | string | boolean>) {
    takeOver();
    const preset = typeof q.preset === 'string' && Object.hasOwn(PRESETS, q.preset) ? PRESETS[q.preset] : null;
    const next: Settings = { ...params, ...(preset ?? {}) };
    next.ag = clamp(q.ag, RANGES.ag) ?? next.ag;
    next.tc = clamp(q.tc, RANGES.tc) ?? next.tc;
    params = { ...params, ag: next.ag, tc: next.tc };
    playback.shown = push.events.length;
    const pattern = typeof q.pattern === 'string' && PATTERNS.some((p) => p === q.pattern) ? (q.pattern as PatternKey) : next.pattern;
    if (pattern !== params.pattern || q.preset === 'paper') choosePattern(pattern);
  }

  $effect(() => { patternChoice = params.pattern; });
  $effect(() => { playback.setCount(frames); });

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    narrow = phone.matches;
    reduced = motionQuery.matches;
    const onPhone = () => { narrow = phone.matches; };
    const onMotion = () => { reduced = motionQuery.matches; };
    phone.addEventListener('change', onPhone);
    motionQuery.addEventListener('change', onMotion);
    playback.setCount(frames);
    startReplay();
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    if (host) observer.observe(host);
    return () => {
      request++;
      observer.disconnect();
      playback.dispose();
      phone.removeEventListener('change', onPhone);
      motionQuery.removeEventListener('change', onMotion);
    };
  });

  const viewBox = $derived<[number, number, number, number]>(narrow ? [-7.2, -6, 17.2, 14.2] : [-1.5, -1, 16.5, 14]);
  const isDefault = $derived(params.pattern === DEFAULT.pattern && params.ag === DEFAULT.ag && params.tc === DEFAULT.tc);
  const mus = DUCTILITIES.map((m) => num(m, {})).join(', ');
</script>

<ExperimentShell paperId="fajfar-2000" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/fajfar-2000"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  comparison={published.checks} comparisonNames={t.comparisonNames}
  actions={{ goToStep: () => {}, setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.spectraTitle}</h2><p>{t.spectraText}</p>
    <h2>{t.transformTitle}</h2><p>{t.transformText}</p>
    <h2>{t.idealTitle}</h2><p>{t.idealText}</p>
    <h2>{t.demandTitle}</h2><p>{t.demandText}</p>
    <h2>{t.regimeTitle}</h2><p>{t.regimeText}</p>
    <p><ExperimentLink params={{ preset: 'short' }}>{t.tryShort}</ExperimentLink> · <ExperimentLink params={{ preset: 'equal' }}>{t.tryEqual}</ExperimentLink></p>
    <h2>{t.exampleTitle}</h2><p>{fill(t.exampleText, words)}</p>
    <p><ExperimentLink params={{ preset: 'g60' }}>{t.tryLevel60}</ExperimentLink> · <ExperimentLink params={{ preset: 'g30' }}>{t.tryLevel30}</ExperimentLink> · <ExperimentLink params={{ preset: 'g15' }}>{t.tryLevel15}</ExperimentLink></p>
    <h2>{t.frameTitle}</h2><p>{fill(t.frameText, words)}</p>
    <h2>{t.resultTitle}</h2><p>{fill(t.resultText, ourWords)}</p>
    <h2>{t.patternsTitle}</h2><p>{fill(t.patternsText, words)}</p>
    <p>{#each PATTERNS as p, i (p)}{#if i > 0} · {/if}<ExperimentLink params={{ pattern: p }}>{t.patterns[p]}</ExperimentLink>{/each}</p>
    <h2>{t.claimTitle}</h2><p>{t.claimText}</p>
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
    <div bind:this={host} class="n2" role="group" aria-label={t.title}>
      {#snippet dots(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
        {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="3" style:fill={s.color} style:stroke={s.color} />{/each}
      {/snippet}
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={2} values={pic.values} perCell lineWidth={5}
        displacement={pic.displacement} deformScale={DEFORM_SCALE} range={{ min: 0, max: 1 }} colourMap="sequential" title={t.viewerTitle} unit="" showMesh={false} view={viewBox}
        status={[{ label: t.statusRoof, value: `${cm(roofShown)} cm` }, { label: t.statusShear, value: `${num(shearShown, { dp: 0 })} kN` }, { label: t.statusHinges, value: String(state.hinges) }]}
        height="clamp(16rem, 40dvh, 24rem)" ariaLabel={t.alt} oninteract={takeOver} />
      <p class="hint">{fill(t.viewerNote, { scale: String(DEFORM_SCALE) })}</p>
      <section>
        <label class="param"><span>{t.stepLabel} <strong data-testid="step">{atTarget ? t.stepTarget : fill(t.stepEvent, { k: String(shownIndex + 1), n: String(push.events.length) })}</strong></span>
          <input type="range" min="0" max={frames - 1} step="1" value={shownIndex} aria-label={t.stepLabel}
            oninput={(e) => { takeOver(); playback.shown = Number(e.currentTarget.value); }} /></label>
        <Segmented label={t.patternLabel} options={PATTERNS.map((p) => ({ id: p, label: t.patterns[p] }))} bind:value={patternChoice} onchange={() => choosePattern(patternChoice as PatternKey)} />
        <label class="param"><span>{t.agLabel} <strong data-testid="ag">{num(params.ag, { dp: 2 })}</strong></span>
          <input type="range" min={RANGES.ag[0]} max={RANGES.ag[1]} step="0.05" value={params.ag} aria-label={t.agLabel}
            oninput={(e) => { takeOver(); params.ag = Number(e.currentTarget.value); playback.shown = push.events.length; }} /></label>
        <label class="param"><span>{t.tcLabel} <strong data-testid="tc">{num(params.tc, { dp: 2 })}</strong></span>
          <input type="range" min={RANGES.tc[0]} max={RANGES.tc[1]} step="0.05" value={params.tc} aria-label={t.tcLabel}
            oninput={(e) => { takeOver(); params.tc = Number(e.currentTarget.value); playback.shown = push.events.length; }} /></label>
        <div class="row">
          <button class="primary" onclick={() => { takeOver(); void runLive(params.pattern); }} disabled={busy}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => setParams({ preset: 'paper' })} disabled={isDefault && source === 'replay' && !playback.auto}>{t.resetParams}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.rGamma}</dt><dd>{num(cap.gamma, { dp: 3 })}</dd>
          <dt>{t.rMStar}</dt><dd>{num(cap.mStar, { dp: 1 })} t</dd>
          <dt>{t.rFy}</dt><dd>{num(cap.fy, { dp: 0 })} kN</dd>
          <dt>{t.rDy}</dt><dd>{cm(cap.dy, 2)} cm</dd>
          <dt>{t.rT}</dt><dd data-testid="tstar">{num(cap.tStar, { dp: 3 })} s</dd>
          <dt>{t.rSay}</dt><dd>{num(cap.say / G, { dp: 3 })} g</dd>
          <dt>{t.rSae}</dt><dd>{num(dem.sae / G, { dp: 3 })} g</dd>
          <dt>{t.rR}</dt><dd>{num(dem.r, { dp: 2 })}</dd>
          <dt>{t.rMu}</dt><dd data-testid="mu">{num(dem.mu, { dp: 2 })}</dd>
          <dt>{t.rSd}</dt><dd>{cm(dem.sd, 2)} cm</dd>
          <dt>{t.rDt}</dt><dd data-testid="dt">{cm(dem.dt, 2)} cm</dd>
        </dl>
        <p class="regime" data-testid="regime">{t.regime[dem.regime]}</p>
      </section>
      <section>
        <h3>{t.adTitle}</h3>
        <LineChart series={adSeries} dataTable xLabel={t.adX} yLabel={t.adY} height={300} point={adPoint} nearest="xy" />
        <p class="hint">{fill(t.adNote, { mus })}</p>
      </section>
      <section>
        <h3>{t.driftTitle}</h3>
        <LineChart series={driftSeries} dataTable xLabel={t.driftX} yLabel={t.driftY} height={260} nearest="xy" />
        <div class="rs-table-scroll"><table class="drifts" data-testid="drifts">
          <thead><tr><th>{t.driftTable.storey}</th><th>{t.driftTable.drift}</th><th>{t.driftTable.ratio}</th></tr></thead>
          <tbody>{#each [3, 2, 1, 0] as s (s)}<tr><td>{s + 1}</td><td data-testid={`drift-${s + 1}`}>{cm(fl.drifts[s], 2)}</td><td>{pct(fl.drifts[s] / (HEIGHTS[s + 1] - HEIGHTS[s]))}</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.driftNote}</p>
      </section>
      <section>
        <h3>{t.pushTitle}</h3>
        <LineChart series={pushSeries} scatter={dots} dataTable xLabel={t.pushX} yLabel={t.pushY} height={240} marker={100 * dem.dt} markerLabel={t.sTarget} nearest="xy" />
        <p class="hint">{fill(t.pushNote, { gamma: num(cap.gamma, { dp: 3 }) })}</p>
      </section>
      <section>
        <h3>{t.ratioTitle}</h3>
        <LineChart series={ratioSeries} dataTable xLabel={t.ratioX} yLabel={t.ratioY} height={220} point={[cap.tStar, ratioY]} marker={params.tc} markerLabel="TC" nearest="xy" />
        <p class="hint">{fill(t.ratioNote, { r: num(Math.max(1, dem.r), { dp: 2 }) })}</p>
      </section>
      <section>
        <h3>{t.hingeTitle}</h3>
        <div class="rs-table-scroll"><table class="hinges" data-testid="hinges">
          <thead><tr><th>{t.hingeEvent}</th><th>{t.hingeShear}</th><th>{t.hingeRoof}</th><th>{t.hingeWhere}</th></tr></thead>
          <tbody>{#each push.events as e, k (k)}<tr class:on={!atTarget && k === shownIndex}><td>{k + 1}</td><td>{num(e.shear, { dp: 0 })}</td><td>{cm(e.ux[ROOF - 1], 2)}</td><td>{e.formed.map(([id, end]) => hingeText(id, end)).join('; ')}</td></tr>{/each}</tbody>
        </table></div>
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .n2 { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .regime { font-size: 0.85rem; margin: 0.2rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .readout { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 0.75rem; margin: 0; font-size: 0.85rem; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  button { min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .checks, .drifts, .hinges { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td, .drifts th, .drifts td, .hinges th, .hinges td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th, .drifts th, .hinges th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child, .hinges td:last-child, .hinges th:last-child { text-align: left; }
  .hinges tr.on td { font-weight: 700; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
