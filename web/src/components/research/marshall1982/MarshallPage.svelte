<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { num, qty } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { marshallStrings } from './strings';
  import {
    analyse, benchmark, capacity, codeUltimate, DETAILS, editorModel, geometry, governing, KIP, largestFourth, MAX_PEOPLE,
    peopleAtCapacity, replayAnalysis, type Analysis, type Detail, type Options, type Scenario,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/marshall-1982/VALIDATION.json';
  import published from '../../../../../research/case-studies/marshall-1982/reference-results/published_comparison.json';

  const t = $derived(marshallStrings());
  const shared = $derived(rs());
  const STEPS = 21;
  const SCALE = 25;
  const initial: Options = { joints: 'pinned', scenario: 'night', people: benchmark.report.people };
  const code = benchmark.report.codeKip;

  let options = $state<Options>({ ...initial });
  let detail = $state<Detail>('asBuilt');
  let result = $state.raw<Analysis>(replayAnalysis());
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(70, 1600);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shownDetail = $derived<Detail>(replaying ? (playback.shown < STEPS ? 'original' : 'asBuilt') : detail);
  const shown = $derived(replaying ? replayAnalysis((playback.shown % STEPS) / (STEPS - 1)) : result);
  const run = $derived(shown[shownDetail].shown);
  const geo = $derived(geometry(shownDetail));
  const values = $derived(run.forces.map(Math.abs));
  const top = $derived(Math.max(...DETAILS.map((d) => Math.max(...result[d].shown.forces.map(Math.abs)))));
  const displacement = $derived(run.ux.flatMap((ux, i) => [ux, run.uz[i]]));
  const rows = $derived(DETAILS.map((d) => {
    const r = shown[d];
    return { d, largest: largestFourth(r.shown.connections), worst: governing(d, r.shown.connections), code: codeUltimate(r.design), at: peopleAtCapacity(d, r.dead, r.crowd) };
  }));
  $effect(() => {
    if (replaying) detail = shownDetail;
  });
  const ratio = $derived(rows[0].largest.force / rows[1].largest.force);
  const kn = (v: number, dp = 1) => qty(v, 'kN', { dp });
  const kipKn = (kip: number) => `${qty(kip * KIP, 'kN', { dp: 0 })} (${qty(kip, 'kips', { dp: Number.isInteger(kip) ? 0 : 1 })})`;
  const pct = (v: number) => new Intl.NumberFormat(publicI18n.locale, { style: 'percent', maximumFractionDigits: 0 }).format(v);
  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const peopleText = (n: number) => fill(t.peopleN, { n: num(Math.round(n), { dp: 0 }) });
  const COLOURS: Record<Detail, string> = { asBuilt: 'var(--rs-plot-ref)', original: 'var(--rs-plot-ours)' };
  const governingCurve = $derived(DETAILS.map((d) => {
    const r = result[d];
    const at = peopleAtCapacity(d, r.dead, r.crowd);
    const i = benchmark.connections.findIndex((c) => c.id === at.id);
    return { d, capacity: capacity(d, at.id), points: [0, MAX_PEOPLE].map((n) => [n, r.dead[i] + (n / 100) * r.crowd[i]]) as [number, number][] };
  }));
  const series = $derived([
    ...governingCurve.map((g) => ({ name: t.series[g.d], color: COLOURS[g.d], points: g.points })),
    ...governingCurve.map((g) => ({ name: fill(t.ruleCapacity, { detail: t.series[g.d] }), color: 'var(--rs-plot-axis)', points: [[0, g.capacity], [MAX_PEOPLE, g.capacity]] as [number, number][] })),
  ]);
  const capacityLabels = $derived(governingCurve.map((g, k) => {
    const above = g.capacity >= governingCurve[1 - k].capacity;
    const right = g.d === 'asBuilt';
    return { x: right ? MAX_PEOPLE : 0, y: g.capacity, text: fill(t.ruleCapacity, { detail: t.series[g.d] }), anchor: right ? 'end' as const : 'start' as const, dy: above ? -6 : 14 };
  }));
  const rules = $derived(DETAILS.map((d) => ({ y: codeUltimate(result[d].design), text: fill(t.ruleCode, { detail: t.series[d] }) })));
  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? `${shared.replaySource} · ${t.replayNote}` : shared.liveSource);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;
  const comparisonNames = $derived(t.comparisonNames);
  const findings = $derived(fill(t.findingsText, {
    capacity: kipKn(benchmark.report.capacityKip.meanOfSix), design: kipKn(code.designFourthAsBuilt), ultimate: kipKn(code.ultimateAsBuilt),
    night: kipKn(code.nightMaxFourth), nightShare: pct(code.nightShareOfUltimate), originalShare: pct(code.originalShareOfUltimate),
  }));

  async function recompute() {
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const snapshot = $state.snapshot(options);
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

  function pickDetail() {
    playback.interact();
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    exportFailed = false;
    options = { ...initial };
    detail = 'asBuilt';
    result = replayAnalysis();
    source = 'replay';
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(p: Record<string, number | string | boolean>) {
    playback.interact();
    if (p.detail === 'asBuilt' || p.detail === 'original') detail = p.detail;
    if (p.joints === 'pinned' || p.joints === 'continuous') options.joints = p.joints;
    if (p.scenario === 'night' || p.scenario === 'crowd' || p.scenario === 'design') options.scenario = p.scenario;
    if (typeof p.people === 'number' && Number.isFinite(p.people)) options.people = Math.min(MAX_PEOPLE, Math.max(0, Math.round(p.people)));
    if ('joints' in p || 'scenario' in p || 'people' in p) recompute();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel(shownDetail, $state.snapshot(options), { model: `${shared.notDesign} · ${t.modelName} · ${t.details[shownDetail]}`, dead: t.deadCase, live: t.liveCase, sections: t.sectionNames }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    playback.setCount(2 * STEPS);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); };
  });
</script>

<ExperimentShell paperId="marshall-1982" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/marshall-1982"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} {comparisonNames}
  actions={{ goToStep: () => playback.interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.eventTitle}</h2><p>{t.eventText}</p>
    <h2>{t.structureTitle}</h2><p>{t.structureText}</p>
    <h2>{t.changeTitle}</h2><p>{t.changeText}</p>
    <p><ExperimentLink params={{ detail: 'original' }}>{t.tryOriginal}</ExperimentLink> · <ExperimentLink params={{ detail: 'asBuilt' }}>{t.tryAsBuilt}</ExperimentLink></p>
    <h2>{t.findingsTitle}</h2><p>{findings}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p><p>{t.capacityText}</p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <p><ExperimentLink params={{ scenario: 'crowd', people: 0 }}>{t.tryEmpty}</ExperimentLink> · <ExperimentLink params={{ scenario: 'crowd', people: 400 }}>{t.tryCrowd}</ExperimentLink> · <ExperimentLink params={{ scenario: 'design' }}>{t.tryDesign}</ExperimentLink> · <ExperimentLink params={{ joints: 'continuous' }}>{t.tryContinuous}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="marshall" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.detail} options={DETAILS.map((d) => ({ id: d, label: t.details[d] }))} bind:value={detail} onchange={pickDetail} />
      <p class="hint">{t.detailNotes[shownDetail]}</p>
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} depth={geo.depth} cells={geo.cells} cellSize={2} {values} perCell
        range={{ min: 0, max: top }} colourMap="sequential" title={t.viewerTitle} unit="kN" {displacement} deformScale={SCALE} lineWidth={3}
        status={[{ label: t.governing, value: `${rows[DETAILS.indexOf(shownDetail)].worst.id} · ${kn(rows[DETAILS.indexOf(shownDetail)].worst.force)} / ${kn(rows[DETAILS.indexOf(shownDetail)].worst.capacity)}` }]}
        height="clamp(17.5rem, 38dvh, 24rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{fill(t.viewerNote, { scale: num(SCALE, { dp: 0 }) })}</p>
      <section>
        <Segmented label={t.load} options={(['night', 'crowd', 'design'] as Scenario[]).map((s) => ({ id: s, label: t.scenarios[s] }))} bind:value={options.scenario} onchange={() => changed()} />
        <label class="param"><span>{t.people} <strong>{num(options.people, { dp: 0 })}</strong></span>
          <input type="range" min="0" max={MAX_PEOPLE} step="10" bind:value={options.people} oninput={() => { options.scenario = 'crowd'; changed(120); }} /></label>
        <p class="hint">{fill(t.scenarioNotes[options.scenario], { n: num(options.scenario === 'night' ? benchmark.report.people : options.people, { dp: 0 }) })}</p>
        <Segmented label={t.joints} options={(['pinned', 'continuous'] as const).map((j) => ({ id: j, label: t.jointOptions[j] }))} bind:value={options.joints} onchange={() => changed()} />
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="results" data-testid="connections">
          <thead><tr><th>{t.colDetail}</th><th>{t.colLargest}</th><th>{t.colGoverning}</th><th>{t.colCode}</th><th>{t.colCapacityAt}</th></tr></thead>
          <tbody>{#each rows as r (r.d)}<tr class:current={r.d === shownDetail} data-detail={r.d}>
            <td>{t.details[r.d]}</td>
            <td>{kn(r.largest.force)} <span class="tag">{r.largest.id}</span></td>
            <td>{kn(r.worst.force)} / {kn(r.worst.capacity)} <span class="tag">{r.worst.id}</span> <strong class:over={r.worst.ratio >= 1}>{pct(r.worst.ratio)}</strong></td>
            <td>{kn(r.code, 0)}</td>
            <td>{r.at.people <= 0 ? t.deadAlone : Number.isFinite(r.at.people) ? peopleText(r.at.people) : '—'} <span class="tag">{r.at.id}</span></td>
          </tr>{/each}</tbody>
        </table></div>
        <p class="hint" data-testid="ratio">{fill(t.ratioLine, { ratio: num(ratio, { dp: 2 }) })}</p>
        <p class="hint">{fill(t.nightLine, { n: num(benchmark.report.people, { dp: 0 }) })}</p>
        <LineChart {series} {rules} labels={capacityLabels} dataTable xLabel={t.chartX} yLabel={t.chartY} height={260} marker={options.scenario === 'crowd' ? options.people : null} />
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
  .marshall { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.25rem; }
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
  .results tr.current td { font-weight: 600; }
  .tag { color: var(--fg-2); font-size: 0.75rem; }
  .over { color: var(--st-danger, #c53030); }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
