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
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { crossStrings } from './strings';
  import {
    benchmark, bounds, buildPilkey, convergedAt, crossEnds, CYCLES, defaults, editorModel, geometry, isPaperFrame, largestDifference, LENGTHS, LOADED, LOADS, MEMBERS, paper,
    replay, replayRun, restraint, run, SCHEMES, stateEnds, STIFFNESSES, tableEntry, toCw, wasm,
    type MemberName, type Params, type Run, type Scheme, type State,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/cross-1932/VALIDATION.json';
  import published from '../../../../../research/benchmarks/cross-1932/reference-results/published_comparison.json';

  const COLOURS: Record<Scheme, string> = { simultaneous: 'var(--rs-plot-axis)', forward: 'var(--rs-plot-ours)', backward: 'var(--rs-plot-variant)', largest: 'var(--rs-plot-exact)' };
  const EXACT = CYCLES + 1;
  const replayed = replayRun();

  const t = $derived(crossStrings());
  const shared = $derived(rs());
  let params = $state<Params>(defaults());
  let result = $state.raw<Run>(replayed);
  let source = $state<'replay' | 'live'>('replay');
  let step = $state(EXACT);
  let stage = $state<'held' | 'corrected'>('held');
  let member = $state<MemberName>('CD');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let narrow = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(700, 2200);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shownStep = $derived(replaying ? playback.shown : step);
  const p = $derived(result.pilkey);
  const isPilkey = $derived(result.params.frame === 'pilkey');
  const pick = (k: number): State => {
    if (p && stage === 'corrected') return k >= EXACT ? p.free : p.corrected[k];
    return k >= EXACT ? result.exact : result.states[k];
  };
  const shown = $derived(pick(shownStep));
  const target = $derived(p && stage === 'corrected' ? p.free : result.exact);
  const difference = $derived(largestDifference(shown, target));
  const unbalance = $derived(shownStep >= EXACT ? 0 : p && stage === 'corrected' ? p.corrections[shownStep].unbalance : result.rows[shownStep].unbalance);
  const converged = $derived(convergedAt(result));
  const extent = $derived.by(() => {
    const [x0, z0, x1, z1] = bounds(result.built);
    return Math.max(x1 - x0, z1 - z0);
  });
  const span = $derived.by(() => {
    const [x0, z0, x1, z1] = bounds(result.built);
    return Math.min(x1 - x0, z1 - z0);
  });
  const peakMoment = $derived(Math.max(1e-9, ...[result.locked, result.exact, ...(p ? [p.free] : [])].flatMap((s) => Object.values(s.moments).flat().map(Math.abs))));
  const peakShift = $derived(Math.max(1e-12, ...[result.exact, ...(p ? [p.free] : [])].flatMap((s) => s.shape.map(Math.abs))) * 1e-6);
  const scale = $derived(isPilkey ? Math.max(1, Math.round((0.04 * extent) / peakShift / 10) * 10) : 0);
  const size = $derived((0.22 * span) / peakMoment);
  const geo = $derived(geometry(result.built, shown, scale, size));
  const view = $derived.by((): [number, number, number, number] => {
    const xy = [result.locked, result.exact, ...(p ? [p.free] : [])].flatMap((s) => geometry(result.built, s, scale, size).xy);
    const xs = xy.filter((_, k) => k % 2 === 0);
    const zs = xy.filter((_, k) => k % 2 === 1);
    const [x0, z0, x1, z1] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const pad = 0.06 * extent;
    return narrow ? [x0 - pad, z0 - 0.5 * (z1 - z0) - pad, x1 + pad, z1 + pad] : [x0 - pad, z0 - pad, x1 + pad + 0.22 * (x1 - x0), z1 + pad];
  });
  const order = $derived((params.scheme === 'backward' ? [...result.built.free].reverse() : result.built.free).join(' → '));

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const kn = (v: number, dp = 2) => num(v, { dp });
  const fem = paper.fig1.fixedEndMoments;
  const AT_C = ['BC', 'CF', 'CD', 'CG'] as const;
  const unbalanceC = Math.abs(fem.CB + fem.CG - (fem.CF + fem.CD));
  const stiffnessC = AT_C.reduce((s, m) => s + paper.fig1.relativeIOverL[m], 0);
  const ref = replayed;
  const refExact = stateEnds(ref.exact, ref.built);
  const pilkeyCheck = (id: string) => published.checks.find((c) => c.id === id)!.computed;
  const pilkeyFrame = buildPilkey(0);
  const pilkeyRestraint = restraint(pilkeyFrame, toCw(replay.pilkey.held as State, pilkeyFrame));
  const words = $derived({
    kAB: num(paper.fig1.relativeIOverL.AB), kBC: num(paper.fig1.relativeIOverL.BC), kCD: num(paper.fig1.relativeIOverL.CD), kDE: num(paper.fig1.relativeIOverL.DE),
    kCF: num(paper.fig1.relativeIOverL.CF), kCG: num(paper.fig1.relativeIOverL.CG),
    femBC: num(fem.BC), femC: num(fem.CD), femD: num(fem.DC), femCF: num(fem.CF), femF: num(fem.F), femG: num(fem.G), femT: num(fem.cantilever),
    u: num(unbalanceC), fC: AT_C.map((m) => num(paper.fig1.relativeIOverL[m])).join(' : '), dC: AT_C.map((m) => num((unbalanceC * paper.fig1.relativeIOverL[m]) / stiffnessC)).join('; '),
    cdExact: kn(refExact.CD[0]), cd6: kn(paper.table1.values[5][4]),
    u0: kn(ref.rows[0].unbalance, 0), u6: kn(ref.rows[6].unbalance), g6: num(ref.convergence.forward[6], { sig: 2 }),
    held: num(pilkeyCheck('pilkey-girder-held'), { dp: 1 }), sway: num(pilkeyCheck('pilkey-girder-sway'), { dp: 1 }), pct: num(pilkeyCheck('pilkey-sway-percent'), { dp: 2 }),
    r2: num(Math.abs(pilkeyRestraint[1]), { dp: 1 }), r1: num(Math.abs(pilkeyRestraint[0]), { dp: 1 }),
    e: num(benchmark.e / 1000), ipk: num(benchmark.iPerK), area: num(benchmark.area), segments: num(benchmark.segments),
  });

  const chart = $derived.by((): Series[] => SCHEMES.map((s) => ({
    name: t.schemes[s], color: COLOURS[s], markers: s === result.params.scheme,
    points: result.convergence[s].map((u, k) => [k, u] as [number, number]).filter(([, u]) => u > 1e-9),
  })));
  const chartPoint = $derived.by((): [number, number] | null => {
    if (shownStep >= EXACT || (p && stage === 'corrected')) return null;
    const u = result.convergence[result.params.scheme][shownStep];
    return u > 1e-9 ? [shownStep, u] : null;
  });

  const tableCycle = $derived(shownStep >= EXACT ? 6 : shownStep);
  const tableRows = $derived.by(() => {
    if (isPilkey || result.params.scheme !== 'simultaneous' || tableCycle < 1) return null;
    const row = result.rows[tableCycle];
    const exact = stateEnds(result.exact, result.built);
    const paperCase = isPaperFrame(result.params.cross);
    return paper.table1.rows.map((key, k) => ({
      key: key.includes(':') ? `${key.split(':')[0]} (${key.split(':')[1]})` : key,
      cross: paperCase && tableCycle <= 6 ? paper.table1.values[tableCycle - 1][k] : null,
      ours: tableEntry(result.built, crossEnds(row.balanced!), key),
      exact: tableEntry(result.built, exact, key),
    }));
  });

  const pilkeyWords = $derived.by(() => {
    if (!p) return null;
    const corrected = stateEnds(p.corrected[Math.min(shownStep, CYCLES)], result.built)['2ab'][0];
    const held = stateEnds(p.held, result.built)['2ab'][0];
    const free = stateEnds(p.free, result.built)['2ab'][0];
    const roof = result.built.joints['2a'];
    return { corrected, held, free, percent: (100 * (Math.abs(held) - Math.abs(free))) / Math.abs(held), restraint: p.restraint.map(Math.abs), roof: p.free.shape[2 * (roof - 1)] / 1000, paperBay: result.params.bay === 0 };
  });

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  async function recompute() {
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const snapshot = $state.snapshot(params) as Params;
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      const next = run(w, snapshot);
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
    step = Math.min(step, EXACT);
    clearTimeout(debounce);
    debounce = setTimeout(recompute, delay);
  }

  let frameChoice = $state<string>('cross');
  let schemeChoice = $state<string>('simultaneous');
  let stageChoice = $state<string>('held');
  let memberChoice = $state<string>('CD');
  let bayChoice = $state<string>('0');
  $effect(() => { frameChoice = replaying ? 'cross' : params.frame; });
  $effect(() => { schemeChoice = replaying ? 'simultaneous' : params.scheme; });
  $effect(() => { stageChoice = stage; });
  $effect(() => { memberChoice = member; });
  $effect(() => { bayChoice = String(params.bay); });

  function goTo(k: number) {
    playback.interact();
    step = Math.max(0, Math.min(EXACT, k));
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    exportFailed = false;
    params = defaults();
    result = replayed;
    source = 'replay';
    stage = 'held';
    member = 'CD';
    step = EXACT;
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const next = $state.snapshot(params) as Params;
    if (q.frame === 'cross' || q.frame === 'pilkey') next.frame = q.frame;
    if (typeof q.scheme === 'string' && SCHEMES.some((s) => s === q.scheme)) next.scheme = q.scheme as Scheme;
    if (typeof q.bay === 'number' && [0, 1, 2].some((b) => b === q.bay)) next.bay = q.bay;
    for (const m of MEMBERS) {
      const k = q[`k${m}`];
      if (typeof k === 'number' && Number.isFinite(k)) {
        next.cross.k[m] = Math.min(STIFFNESSES[1], Math.max(STIFFNESSES[0], k));
        member = m;
      }
    }
    if (q.stage === 'held' || q.stage === 'corrected') stage = q.stage;
    params = next;
    step = EXACT;
    recompute();
  }

  function resetMembers() {
    params.cross = defaults().cross;
    changed();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      await openInEditor(editorModel(result.built, { model: `${shared.notDesign} · ${isPilkey ? t.modelNamePilkey : t.modelName}`, load: t.loadCase, material: t.material, section: t.section }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(EXACT + 1);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    if (host) observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });
</script>

<ExperimentShell paperId="cross-1932" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/cross-1932"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: (k: number) => goTo(k), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.methodTitle}</h2><p>{t.methodText}</p>
    <h2>{t.signsTitle}</h2><p>{t.signsText}</p>
    <h2>{t.figTitle}</h2><p>{fill(t.figText, words)}</p>
    <h2>{t.engineTitle}</h2><p>{fill(t.engineText, words)}</p>
    <h2>{t.iterationTitle}</h2><p>{fill(t.iterationText, words)}</p>
    <p><ExperimentLink params={{ frame: 'cross', scheme: 'largest' }}>{t.tryOrder}</ExperimentLink> · <ExperimentLink params={{ frame: 'cross', kCD: 10 }}>{t.tryStiff}</ExperimentLink></p>
    <h2>{t.swayTitle}</h2><p>{t.swayText}</p>
    <h2>{t.pilkeyTitle}</h2><p>{fill(t.pilkeyText, words)}</p>
    <p><ExperimentLink params={{ frame: 'pilkey', stage: 'corrected', bay: 0 }}>{t.tryPilkey}</ExperimentLink> · <ExperimentLink params={{ frame: 'pilkey', stage: 'corrected', bay: 1 }}>{t.tryMiddle}</ExperimentLink></p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="cross" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.frameLabel} options={['cross', 'pilkey'].map((f) => ({ id: f, label: t.frames[f] }))} bind:value={frameChoice} onchange={() => { params.frame = frameChoice as Params['frame']; stage = 'held'; changed(); }} />
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={2} values={geo.values}
        range={{ min: -peakMoment, max: peakMoment }} colourMap="diverging" title={t.viewerTitle} unit="kN·m" displacement={geo.displacement} deformScale={1} lineWidth={3} {view}
        status={[{ label: t.statusCycle, value: shownStep >= EXACT ? t.exactLabel : num(shownStep) }, { label: t.statusUnbalance, value: qty(unbalance, 'kN·m', { dp: 2 }) }]}
        height="clamp(18rem, 44dvh, 26rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{isPilkey ? fill(t.viewerNoteSway, { scale: num(scale) }) : t.viewerNote}</p>
      <section>
        {#if isPilkey}
          <Segmented label={t.stageLabel} options={['held', 'corrected'].map((s) => ({ id: s, label: t.stages[s] }))} bind:value={stageChoice} onchange={() => { playback.interact(); stage = stageChoice as typeof stage; }} />
        {/if}
        <label class="param"><span>{t.cycleLabel} <strong data-testid="cycle">{shownStep >= EXACT ? t.exactLabel : fill(t.cycleOf, { n: num(shownStep), total: num(CYCLES) })}</strong></span>
          <input type="range" min="0" max={EXACT} step="1" value={shownStep} aria-label={t.cycleLabel} oninput={(e) => goTo(Number(e.currentTarget.value))} /></label>
        <div class="row">
          <button onclick={() => goTo(shownStep - 1)} disabled={shownStep === 0}>{t.prev}</button>
          <button onclick={() => goTo(shownStep + 1)} disabled={shownStep >= EXACT}>{t.next}</button>
          <button onclick={() => goTo(converged)}>{t.converge}</button>
          <button onclick={() => goTo(EXACT)}>{t.exactLabel}</button>
        </div>
        <Segmented label={t.schemeLabel} options={SCHEMES.map((s) => ({ id: s, label: t.schemes[s] }))} bind:value={schemeChoice} onchange={() => { params.scheme = schemeChoice as Scheme; changed(); }} />
        <p class="hint">{fill(t.schemeHint[replaying ? 'simultaneous' : params.scheme], { order })}</p>
        <dl class="readout" data-testid="readout">
          <dt>{t.rUnbalance}</dt><dd data-testid="unbalance">{qty(unbalance, 'kN·m', { dp: 3 })}</dd>
          <dt>{t.rDifference}</dt><dd data-testid="difference">{qty(difference, 'kN·m', { dp: 3 })}</dd>
          <dt>{t.rConverged}</dt><dd data-testid="converged">{fill(t.rCycles, { n: num(converged) })}</dd>
          {#if shownStep > 0 && shownStep < EXACT}<dt>{t.rReleased}</dt><dd>{result.rows[shownStep].released.join(' ')}</dd>{/if}
        </dl>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      {#if pilkeyWords}
        <section>
          <h3>{t.pilkeyTitleApp}</h3>
          <Segmented label={t.bayLabel} options={t.bays.map((b, k) => ({ id: String(k), label: b }))} bind:value={bayChoice} onchange={() => { params.bay = Number(bayChoice); changed(); }} />
          <dl class="readout" data-testid="pilkey">
            <dt>{t.rGirderHeld}</dt><dd data-testid="girder-held">{qty(pilkeyWords.held, 'kN·m', { dp: 1 })}{#if pilkeyWords.paperBay} <span class="muted">({t.rPilkey} {num(paper.pilkey.girderEndMoment.noSway)})</span>{/if}</dd>
            <dt>{t.rGirderSway}</dt><dd data-testid="girder-sway">{qty(pilkeyWords.free, 'kN·m', { dp: 1 })}{#if pilkeyWords.paperBay} <span class="muted">({t.rPilkey} {num(paper.pilkey.girderEndMoment.corrected)})</span>{/if}</dd>
            {#if shownStep < EXACT}<dt>{t.rGirderCorrected}</dt><dd>{qty(pilkeyWords.corrected, 'kN·m', { dp: 1 })}</dd>{/if}
            <dt>{t.rPercent}</dt><dd>{qty(pilkeyWords.percent, '%', { dp: 2 })}{#if pilkeyWords.paperBay} <span class="muted">({t.rPilkey} {num(paper.pilkey.swayError.percent, { dp: 1 })})</span>{/if}</dd>
            <dt>{t.rRestraint}</dt><dd>{pilkeyWords.restraint.slice().reverse().map((v) => num(v, { dp: 1 })).join(', ')}{#if pilkeyWords.paperBay} <span class="muted">({t.rPilkey} {num(paper.pilkey.restrainingForces.roof, { dp: 1 })}, {num(paper.pilkey.restrainingForces.firstFloor, { dp: 1 })})</span>{/if}</dd>
            <dt>{t.rRoofSway}</dt><dd>{qty(pilkeyWords.roof, 'mm', { dp: 3 })}</dd>
          </dl>
        </section>
      {:else}
        <section>
          <h3>{t.tableTitle}</h3>
          {#if tableRows}
            <p class="hint">{fill(isPaperFrame(result.params.cross) ? t.tableNote : t.tableNoteOther, { n: num(tableCycle) })}</p>
            <div class="rs-table-scroll"><table class="checks" data-testid="table1">
              <thead><tr><th>{t.tableJoint}</th><th>{t.tableCross}</th><th>{t.tableOurs}</th><th>{t.tableExact}</th></tr></thead>
              <tbody>{#each tableRows as r (r.key)}<tr><td>{r.key}</td><td>{r.cross === null ? '—' : kn(r.cross)}</td><td>{kn(r.ours)}</td><td>{kn(r.exact)}</td></tr>{/each}</tbody>
            </table></div>
          {:else}
            <p class="hint">{result.params.scheme === 'simultaneous' ? t.tableNoCycle : t.schemeHint.simultaneous}</p>
          {/if}
        </section>
        <section>
          <Segmented label={t.memberLabel} options={MEMBERS.map((m) => ({ id: m, label: m }))} bind:value={memberChoice} onchange={() => { playback.interact(); member = memberChoice as MemberName; }} />
          <label class="param"><span>{t.kLabel} <strong data-testid="k">{num(replaying ? defaults().cross.k[member] : params.cross.k[member], { dp: 2 })}</strong></span>
            <input type="range" min={STIFFNESSES[0]} max={STIFFNESSES[1]} step="0.25" value={replaying ? defaults().cross.k[member] : params.cross.k[member]} oninput={(e) => { params.cross.k[member] = Number(e.currentTarget.value); changed(150); }} /></label>
          <label class="param"><span>{t.lengthLabel} <strong>{qty(replaying ? defaults().cross.length[member] : params.cross.length[member], 'm', { dp: 1 })}</strong></span>
            <input type="range" min={LENGTHS[0]} max={LENGTHS[1]} step="0.5" value={replaying ? defaults().cross.length[member] : params.cross.length[member]} oninput={(e) => { params.cross.length[member] = Number(e.currentTarget.value); changed(150); }} /></label>
          <label class="param"><span>{t.loadLabel} <strong>{num(replaying ? 1 : params.cross.load[member], { dp: 2 })}</strong></span>
            <input type="range" min={LOADS[0]} max={LOADS[1]} step="0.25" value={replaying ? 1 : params.cross.load[member]} disabled={!LOADED.some((m) => m === member)} oninput={(e) => { params.cross.load[member] = Number(e.currentTarget.value); changed(150); }} /></label>
          {#if !LOADED.some((m) => m === member)}<p class="hint">{t.noLoad}</p>{/if}
          <div class="row"><button onclick={resetMembers} disabled={isPaperFrame(params.cross)}>{t.resetParams}</button></div>
        </section>
      {/if}
      <section>
        <h3>{t.chartTitle}</h3>
        <LineChart series={chart} dataTable log xLabel={t.chartX} yLabel={t.chartY} height={230} point={chartPoint} xFrom={0} />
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
  .cross { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .muted { color: var(--fg-2); margin-left: 0.3em; }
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
