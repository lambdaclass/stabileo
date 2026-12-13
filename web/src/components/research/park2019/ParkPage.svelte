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
  import { parkStrings } from './strings';
  import {
    analyse, benchmark, defaults, displacementOf, editorModel, geometry, hiddenCell, KN_PER_MN, loading, memberValues, paper, replayAnalysis, summarise,
    type Analysis, type Load, type Member, type Params, type Show, type Summary,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/park-2019/VALIDATION.json';
  import published from '../../../../../research/case-studies/park-2019/reference-results/published_comparison.json';

  const t = $derived(parkStrings());
  const shared = $derived(rs());
  const STEPS = 46;
  const SCALE = 15;
  const MAX_DEG = 45;
  const VIEW: [number, number, number, number] = [-40, -8, 40, 275];
  const PHONE_VIEW: [number, number, number, number] = [-45, -8, 95, 275];
  let narrow = $state(false);

  let params = $state<Params>(defaults());
  let show = $state<Show>('bracing');
  let result = $state.raw<Analysis>(replayAnalysis());
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(90, 1500);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const frameDeg = $derived(Math.min(MAX_DEG, playback.shown));
  const p = $derived<Params>(replaying ? { load: 'same', deg: frameDeg } : params);
  const shown = $derived(replaying ? replayAnalysis(p) : result);
  const degShown = $derived(replaying ? frameDeg : params.deg);
  const load = $derived(loading(p));
  const run = $derived(shown.shown);
  const values = $derived(memberValues(run, show));
  const disp = $derived(displacementOf(run));
  const now = $derived(summarise(run));
  const baseline = $derived(p.load === 'measured' ? shown.face : shown.sweep[0].summary);
  const range = $derived.by(() => {
    const pick = (s: Summary) => (show === 'bracing' ? s.chevron.force : s.leg.force);
    const m = (p.load === 'same' ? Math.max(...shown.sweep.map((x) => pick(x.summary))) : Math.max(pick(shown.face), pick(shown.corner))) / KN_PER_MN;
    return { min: -m, max: m };
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const mn = (kn: number) => qty(kn / KN_PER_MN, 'MN', { dp: 1 });
  const ratio = (v: number, dp = 2) => num(v, { dp });
  const deg = (d: number, dp = 0) => `${num(d, { dp })}°`;
  const memberLabel = (kind: 'leg' | 'chevron' | 'mast', m: Member) => {
    if (kind === 'leg') return fill(t.legLabel, { face: t.faces[m.label] });
    const stack = m.label[0];
    const face = t.faces[m.label[1]];
    return kind === 'chevron' ? fill(t.chevronLabel, { stack, face, corner: t.corners[m.label.slice(2)] }) : fill(t.mastLabel, { stack, face });
  };
  const directionNote = $derived(degShown === 0 ? t.directionNotes.face : degShown === MAX_DEG ? t.directionNotes.corner : t.directionNotes.between);
  const loadNote = $derived(fill(t.loadNotes[p.load], { m: num(load.moment, { dp: 2 }), angle: num(load.forceDeg, { dp: 1 }) }));
  const rows = $derived((['leg', 'chevron', 'mast'] as const).map((kind) => ({ kind, now: now[kind], face: baseline[kind] })));

  const obs = validation.observations;
  const t1 = paper.table1PeakOverturningGNm;
  const t2 = paper.table2PeakLegAxialMN;
  const t3 = paper.table3DemandToCapacity.rows;
  const legTable = published.checks.find((c) => c.id === 'leg-ratio')!;
  const hand = obs.handStatics.map((h) => h.engineOverHand);
  const pct = (v: number) => new Intl.NumberFormat(publicI18n.locale, { style: 'percent', maximumFractionDigits: 0 }).format(v);
  const words = $derived({
    height: num(paper.building.heightM.value, { dp: 2 }), width: num(paper.building.widthM.value, { dp: 1 }),
    floors: num(paper.building.stacks.value * paper.building.floorsPerStack.value), stacks: num(paper.building.stacks.value), perStack: num(paper.building.floorsPerStack.value),
    legs: num(paper.building.legStories.value), taps: num(500), used: num(400), speed: num(paper.building.roofWindSpeedMs.value, { dp: 1 }),
    damping: num(paper.building.dampingRatio.value * 100, { dp: 1 }),
    f1Along: num(t1.face.along, { dp: 2 }), f1Across: num(t1.face.across, { dp: 2 }), f1Res: num(t1.face.resultant, { dp: 2 }),
    c1Along: num(t1.corner.along, { dp: 2 }), c1Across: num(t1.corner.across, { dp: 2 }), c1Res: num(t1.corner.resultant, { dp: 2 }),
    f2EW: num(t2.face.west), f2NS: num(t2.face.north, { dp: 1 }), c2: num(t2.corner.west, { dp: 1 }),
    fChev: num(t3[6][1] as number, { dp: 3 }), cChev: num(t3[6][2] as number, { dp: 3 }), cc: num(t3[0][1] as number, { dp: 3 }),
    nodes: num(benchmark.nodes.length), members: num(benchmark.elements.length), h: num(benchmark.geometry.storyHeight, { dp: 2 }), levels: num(benchmark.geometry.levels),
    legArea: num(benchmark.sections.leg.a, { dp: 2 }), mastBottom: num(benchmark.sections.mast1.a, { dp: 2 }), mastTop: num(benchmark.sections.mast6.a, { dp: 2 }),
    chevBottom: num(benchmark.sections.chevron1.a, { dp: 3 }), chevTop: num(benchmark.sections.chevron6.a, { dp: 3 }),
    legRatio: num(obs.sameMoment.legCornerOverFace, { dp: 2 }), chevRatio: num(obs.sameMoment.chevronCornerOverFace, { dp: 2 }),
    fAngle: num(benchmark.wind.measured.face.forceDeg - benchmark.wind.measured.face.windDeg, { dp: 0 }), cRes: num(benchmark.wind.measured.corner.momentGNm, { dp: 2 }),
    cOff: num(90 - benchmark.wind.measured.corner.forceDeg, { dp: 1 }),
    legPeak: num(legTable.computed, { dp: 3 }), paperLeg: num(legTable.reference, { dp: 3 }), chevPeak: num(obs.measuredPeaks.chevronCornerOverFace, { dp: 2 }),
    handLo: pct(Math.min(...hand)), handHi: pct(Math.max(...hand)),
  });

  const series = $derived.by((): Series[] => {
    const sweep = shown.sweep;
    const legs0 = sweep[0].summary.leg.force;
    const chev0 = sweep[0].summary.chevron.force;
    return [
      { name: t.seriesLegs, color: 'var(--rs-plot-ours)', points: sweep.map((s) => [s.deg, s.summary.leg.force / legs0] as [number, number]) },
      { name: t.seriesChevrons, color: 'var(--rs-plot-ref)', points: sweep.map((s) => [s.deg, s.summary.chevron.force / chev0] as [number, number]) },
      { name: t.seriesLegsPeak, color: 'var(--rs-plot-ours)', points: [[MAX_DEG, shown.corner.leg.force / shown.face.leg.force]], markers: true },
      { name: t.seriesChevronsPeak, color: 'var(--rs-plot-ref)', points: [[MAX_DEG, shown.corner.chevron.force / shown.face.chevron.force]], markers: true },
      { name: t.seriesPaper, color: 'var(--rs-plot-axis)', points: [[MAX_DEG, legTable.reference]], markers: true },
    ];
  });
  const chartPoint = $derived<[number, number] | null>(p.load === 'same' ? [degShown, now.chevron.force / shown.sweep[0].summary.chevron.force] : null);

  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? `${shared.replaySource} · ${t.replayNote}` : shared.liveSource);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;
  const comparisonNames = $derived(t.comparisonNames);

  const plan = $derived.by(() => {
    const arrow = (angleDeg: number, from: number, to: number) => {
      const a = (angleDeg * Math.PI) / 180;
      const [dx, dy] = [Math.sin(a), -Math.cos(a)];
      const [x0, y0, x1, y1] = [50 - dx * from, 50 - dy * from, 50 - dx * to, 50 - dy * to];
      const head = (s: number) => `${x1 - dx * 9 + s * dy * 5.5},${y1 - dy * 9 - s * dx * 5.5}`;
      return { x0, y0, x1, y1, head: `${x1},${y1} ${head(1)} ${head(-1)}` };
    };
    return { wind: arrow(degShown, 49, 33), force: p.load === 'measured' ? arrow(load.forceDeg, -10, -30) : null };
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
      if (id !== request) return;
      result = next;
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

  function slide(e: Event & { currentTarget: HTMLInputElement }) {
    const v = Number(e.currentTarget.value);
    params.deg = params.load === 'measured' ? (v >= MAX_DEG / 2 ? MAX_DEG : 0) : v;
    changed(120);
  }

  function pickLoad() {
    if (params.load === 'measured') params.deg = params.deg >= MAX_DEG / 2 ? MAX_DEG : 0;
    changed();
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    exportFailed = false;
    params = defaults();
    show = 'bracing';
    result = replayAnalysis();
    source = 'replay';
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    if (q.show === 'bracing' || q.show === 'columns') show = q.show;
    if (q.load === 'same' || q.load === 'measured') params.load = q.load;
    if (typeof q.deg === 'number' && Number.isFinite(q.deg)) params.deg = Math.min(MAX_DEG, Math.max(0, Math.round(q.deg)));
    if (params.load === 'measured') params.deg = params.deg >= MAX_DEG / 2 ? MAX_DEG : 0;
    if ('load' in q || 'deg' in q) recompute();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel($state.snapshot(p), { model: `${shared.notDesign} · ${t.modelName}`, load: t.loadCase, material: t.material, sections: t.sectionNames }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(STEPS);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });
</script>

<ExperimentShell paperId="park-2019" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/park-2019"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} {comparisonNames}
  actions={{ goToStep: () => playback.interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.buildingTitle}</h2><p>{fill(t.buildingText, words)}</p>
    <h2>{t.questionTitle}</h2><p>{t.questionText}</p>
    <h2>{t.paperTitle}</h2><p>{fill(t.paperText, words)}</p>
    <h2>{t.findingsTitle}</h2><p>{fill(t.findingsText, words)}</p><p>{t.connectionsText}</p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p>
    <h2>{t.sameTitle}</h2><p>{fill(t.sameText, words)}</p>
    <p><ExperimentLink params={{ load: 'same', deg: 0 }}>{t.tryFace}</ExperimentLink> · <ExperimentLink params={{ load: 'same', deg: 45 }}>{t.tryCorner}</ExperimentLink></p>
    <h2>{t.measuredTitle}</h2><p>{fill(t.measuredText, words)}</p>
    <p><ExperimentLink params={{ load: 'measured', deg: 0 }}>{t.tryMeasuredFace}</ExperimentLink> · <ExperimentLink params={{ load: 'measured', deg: 45 }}>{t.tryMeasuredCorner}</ExperimentLink></p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <p><ExperimentLink params={{ load: 'same', deg: 45 }}>{t.tryCorner}</ExperimentLink> · <ExperimentLink params={{ load: 'measured', deg: 45 }}>{t.tryMeasuredCorner}</ExperimentLink> · <ExperimentLink params={{ show: 'columns' }}>{t.tryColumns}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{fill(t.limitsText, words)}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="park" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.show} options={(['bracing', 'columns'] as Show[]).map((s) => ({ id: s, label: t.shows[s] }))} bind:value={show} onchange={() => playback.interact()} />
      <StabileoViewer plane="elevation" editorButton={false} xy={geometry.xy} depth={geometry.depth} cells={geometry.cells} cellSize={2} {values} perCell
        {range} colourMap="diverging" title={t.viewerTitle} unit="MN" displacement={disp.inPlane} depthDisplacement={disp.depth} deformScale={SCALE} lineWidth={2} view={narrow ? PHONE_VIEW : VIEW} hideCell={hiddenCell}
        status={[{ label: t.statusWind, value: deg(degShown) }, { label: t.statusChevron, value: mn(now.chevron.force) }]}
        height="clamp(18rem, 48dvh, 28rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{fill(t.viewerNote, { scale: num(SCALE) })}</p>
      <section>
        <Segmented label={t.load} options={(['same', 'measured'] as Load[]).map((l) => ({ id: l, label: t.loads[l] }))} bind:value={params.load} onchange={pickLoad} />
        <div class="direction">
          <label class="param"><span>{t.direction} <strong data-testid="deg">{deg(degShown)}</strong> <span class="tag">{directionNote}</span></span>
            <input type="range" min="0" max={MAX_DEG} step={params.load === 'measured' ? MAX_DEG : 1} value={degShown} oninput={slide} /></label>
          <svg class="plan" viewBox="0 0 100 100" role="img" aria-label={t.planTitle}>
            <rect x="28" y="28" width="44" height="44" class="outline" />
            {#each [[50, 28], [72, 50], [50, 72], [28, 50]] as [x, y]}<rect x={x - 3.5} y={y - 3.5} width="7" height="7" class="leg" />{/each}
            <circle cx="50" cy="50" r="3" class="leg" />
            <line x1={plan.wind.x0} y1={plan.wind.y0} x2={plan.wind.x1} y2={plan.wind.y1} class="wind" /><polygon points={plan.wind.head} class="wind-head" />
            {#if plan.force}<line x1={plan.force.x0} y1={plan.force.y0} x2={plan.force.x1} y2={plan.force.y1} class="force" /><polygon points={plan.force.head} class="force-head" />{/if}
            <text x="50" y="13" class="compass">N</text>
          </svg>
        </div>
        <p class="hint">{loadNote}</p>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="results" data-testid="forces">
          <thead><tr><th>{t.colMember}</th><th>{t.colNow}</th><th>{t.colFace}</th><th>{t.colRatio}</th></tr></thead>
          <tbody>{#each rows as r (r.kind)}<tr data-member={r.kind}>
            <td>{t[r.kind === 'leg' ? 'rowLeg' : r.kind === 'chevron' ? 'rowChevron' : 'rowMast']}<br /><span class="tag">{memberLabel(r.kind, r.now)}</span></td>
            <td>{mn(r.now.force)}</td>
            <td>{mn(r.face.force)}</td>
            <td><strong data-testid={`ratio-${r.kind}`}>{ratio(r.now.force / r.face.force)}</strong></td>
          </tr>{/each}</tbody>
        </table></div>
        <p class="hint">{p.load === 'same' ? t.faceNoteSame : t.faceNoteMeasured}</p>
        <LineChart {series} dataTable xLabel={t.chartX} yLabel={t.chartY} height={240} point={chartPoint}>
          {#snippet scatter(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
            {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r={s.name === t.seriesPaper ? 8 : 4.5} style:fill={s.name === t.seriesPaper ? 'none' : s.color} style:stroke={s.color} stroke-width="2" />{/each}
          {/snippet}
        </LineChart>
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
  .park { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .direction { display: grid; grid-template-columns: minmax(0, 1fr) 6rem; gap: 0.75rem; align-items: center; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .plan { width: 6rem; height: 6rem; }
  .plan .outline { fill: none; stroke: var(--fg-2); stroke-width: 1.5; }
  .plan .leg { fill: var(--fg); }
  .plan .wind { stroke: var(--rs-plot-axis); stroke-width: 2.5; }
  .plan .wind-head { fill: var(--rs-plot-axis); }
  .plan .force { stroke: var(--rs-plot-ref); stroke-width: 2.5; }
  .plan .force-head { fill: var(--rs-plot-ref); }
  .plan .compass { font-size: 14px; fill: var(--fg-2); text-anchor: middle; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button { min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .results, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .results th, .results td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .results th, .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .results th:first-child, .results td:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .tag { color: var(--fg-2); font-size: 0.75rem; font-weight: 400; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
