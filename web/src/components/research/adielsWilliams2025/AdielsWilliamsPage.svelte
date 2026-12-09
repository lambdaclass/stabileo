<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import { Playback, type Source } from '../shell/playback.svelte';
  import { num } from '../shell/format';
  import { rs } from '../i18n';
  import { aw } from './i18n';
  import Controls from './Controls.svelte';
  import ResidualPlot from './ResidualPlot.svelte';
  import { bounds, editorHash, project, topologyKey, viewerField, KINDS, type FieldId, type Fields, type Kind, type Params, type Topology, type ViewId } from './model';
  import results from '../../../../../research/form-finding/adiels-williams-2025/results/stabileo_results.json';
  import validation from '../../../../../research/form-finding/adiels-williams-2025/VALIDATION.json';

  const t = $derived(aw());
  const common = $derived(rs());
  const replay = results.replay;
  const defaults = results.defaults as unknown as Record<Kind, Params>;
  const obs = validation.observations;
  const checksById = Object.fromEntries(validation.checks.map((c) => [c.id, c]));
  const reproRows = ['processing-seed1-max', 'processing-seed1-rms', 'processing-seed1-residual', 'processing-seed2-max', 'processing-seed2-residual', 'newton-agreement', 'start-paraboloid', 'start-seed', 'relaxation-residual'];
  const propertyRows = ['fig15-principal', 'fig13-asymptotic', 'fig13-right-angle', 'fig13-cable-asymptotic', 'refine-e-minus-g', 'refine-f', 'refine-mean-curvature', 'shell-tension', 'engine-balance'];
  const playback = new Playback(150);
  const replayTopology: Topology = { kind: 'principal', nodes: replay.frames[0].positions.length / 3, springs: replay.springs, cables: replay.cables, cells: [], gridLine: replay.gridLine, fixed: [], supports: [], inverted: false, cableTension: 2500 };

  let params = $state<Params>({ ...defaults.principal });
  let field = $state<FieldId>('net');
  let view = $state<ViewId>('oblique');
  let azimuth = $state(-28);
  let tilt = $state(24);
  let source = $state<Source>('replay');
  let busy = $state(false);
  let topology = $state.raw<Topology | null>(null);
  let positions = $state.raw<Float64Array | null>(null);
  let fields = $state.raw<Fields | null>(null);
  let iteration = $state(0);
  let residual = $state(Number.NaN);
  let converged = $state(false);
  let history = $state.raw<number[]>([]);
  let failure = $state<'diverged' | 'stalled' | 'failed' | null>(null);
  let fit = $state<[number, number, number, number] | null>(null);
  let exportFailed = $state(false);
  let host: HTMLDivElement;
  let worker: Worker | null = null;
  let runId = 0;
  let liveKey = '';
  let pendingFit = true;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let started = 0;
  let elapsed = $state(0);

  const liveReady = $derived(source !== 'replay' && !!positions && !!topology && positions.length === 3 * topology.nodes);
  const shownPositions = $derived(liveReady ? positions! : replay.frames[playback.shown].positions);
  const shownTopology = $derived(liveReady ? topology! : replayTopology);
  const xy = $derived(project(shownPositions, view, azimuth, tilt));
  let base = $state.raw<{ topology: Topology; xy: Float64Array } | null>(null);
  $effect(() => {
    const topology = shownTopology;
    base = { topology, xy: untrack(() => xy) };
  });
  const baseXY = $derived(base && base.topology === shownTopology && base.xy.length === xy.length ? base.xy : xy);
  const displacement = $derived.by(() => {
    if (baseXY === xy) return null;
    const d = new Float64Array(xy.length);
    for (let i = 0; i < xy.length; i++) d[i] = xy[i] - baseXY[i];
    return d;
  });
  const shownField = $derived<FieldId>(!liveReady ? (field === 'net' ? 'net' : 'tension') : field === 'net' || fields ? field : 'tension');
  const vf = $derived(viewerField(shownField, shownTopology, shownPositions, liveReady ? fields : null));
  const frame = $derived(replay.frames[playback.shown]);
  const shownIteration = $derived(source === 'replay' ? frame.iteration : iteration);
  const shownResidual = $derived(source === 'replay' ? (frame.residual ?? Number.NaN) : residual);
  const members = $derived(topology ? (topology.springs.length + topology.cables.length) / 2 : 0);
  const fieldOptions = $derived((['net', 'tension', 'emg', 'fr', 'h', 'twist', 'residual', ...(params.kind === 'hanging-shell' ? ['stress'] : [])] as FieldId[]).map((id) => ({ id, label: t.fields[id], disabled: id !== 'tension' && id !== 'net' && !fields })));
  const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const sci = (v: number) => {
    if (!Number.isFinite(v)) return t.noValue;
    if (v === 0) return '0';
    const [m, e] = v.toExponential(2).split('e');
    return `${num(Number(m), { dp: 2 })} × 10${e.replace('+', '').split('').map((c) => SUP[c] ?? c).join('')}`;
  };
  const fmt = (v: number) => (Math.abs(v) < 1e-3 && v !== 0 ? sci(v) : num(v, { sig: 3 }));

  function refit() {
    if (source === 'replay') fit = bounds(project(replay.frames[replay.frames.length - 1].positions, view, azimuth, tilt));
    else if (positions) fit = bounds(project(positions, view, azimuth, tilt));
  }

  $effect(() => {
    void view;
    void (source === 'replay');
    untrack(refit);
  });

  let drag: { x: number; y: number; id: number } | null = null;
  function rotateStart(e: PointerEvent) {
    if (view !== 'oblique' || e.button !== 0 || e.shiftKey || (e.target as HTMLElement).closest('button, input, .shell-legend')) return;
    e.stopPropagation();
    e.preventDefault();
    playback.interact();
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function rotateMove(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    azimuth = ((azimuth - 0.4 * (e.clientX - drag.x) + 540) % 360) - 180;
    tilt = Math.max(0, Math.min(90, tilt + 0.3 * (e.clientY - drag.y)));
    drag = { ...drag, x: e.clientX, y: e.clientY };
  }
  function rotateEnd(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    drag = null;
  }

  function finite(p: Float64Array) {
    const limit = 50 * Math.max(params.a, params.b, Math.abs(params.mastHeight), 1);
    for (let i = 0; i < p.length; i++) if (!(Math.abs(p[i]) < limit)) return false;
    return true;
  }

  function ensureWorker() {
    if (worker) return worker;
    const w = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.run !== undefined && data.run !== runId) return;
      if (data.type === 'topology') topology = data.topology;
      else if (data.type === 'frame') {
        if (!finite(data.positions)) return;
        positions = data.positions;
        iteration = data.iteration;
        residual = data.residual;
        history = [...history, data.iteration, data.residual];
        if (pendingFit) { fit = bounds(project(data.positions, view, azimuth, tilt)); pendingFit = false; }
      } else if (data.type === 'done') {
        if (!data.converged || !finite(data.positions)) {
          busy = false; source = 'cached'; converged = false;
          failure = data.stalled || params.kind !== 'hanging-shell' ? 'stalled' : 'diverged';
          if (finite(data.positions)) positions = data.positions;
          return;
        }
        positions = data.positions;
        iteration = data.iteration;
        residual = data.residual;
        converged = data.converged;
        history = Array.from(data.history as Float64Array);
        fields = data.fields;
        busy = false;
        source = 'cached';
        elapsed = (performance.now() - started) / 1000;
        fit = bounds(project(data.positions, view, azimuth, tilt));
      } else if (data.type === 'export') deliver(data.what, data.text);
      else if (data.type === 'error') { busy = false; failure = 'failed'; source = positions ? 'cached' : 'replay'; }
    };
    w.onerror = () => { busy = false; failure = 'failed'; };
    worker = w;
    return w;
  }

  function run(warm: boolean) {
    playback.interact();
    clearTimeout(debounce);
    failure = null;
    exportFailed = false;
    const key = topologyKey(params);
    const start = warm && positions && liveKey === key && source !== 'replay' && converged ? positions : null;
    liveKey = key;
    pendingFit = !start;
    runId += 1;
    busy = true;
    converged = false;
    fields = null;
    history = [];
    source = 'live';
    started = performance.now();
    ensureWorker().postMessage({ type: 'run', run: runId, base: new URL(`${import.meta.env.BASE_URL}research-wasm/adiels-williams-2025/`, location.origin).href, params: $state.snapshot(params), warm: start });
  }

  function stop() {
    playback.interact();
    clearTimeout(debounce);
    worker?.postMessage({ type: 'stop' });
    if (busy) { busy = false; source = positions ? 'cached' : 'replay'; }
  }

  function restart() {
    stop();
    params = { ...defaults.principal };
    field = 'net';
    source = 'replay';
    failure = null;
    playback.seek(0);
    playback.play();
  }

  function changed(fresh = false) {
    playback.interact();
    clearTimeout(debounce);
    debounce = setTimeout(() => run(!fresh), 160);
  }

  function selectCase(kind: Kind) {
    params = { ...defaults[kind] };
    field = 'net';
    view = 'oblique';
    run(false);
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.kind === 'string' && (KINDS as string[]).includes(p.kind)) selectCase(p.kind as Kind);
    if (typeof p.field === 'string') field = p.field as FieldId;
  }

  function deliver(what: string, text: string) {
    if (what === 'dxf') {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/dxf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `adiels-williams-2025-${params.kind}.dxf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    editorHash(text, `${common.notDesign} · ${t.cases[params.kind]}`)
      .then((hash) => {
        const url = `${import.meta.env.BASE_URL}app/basic${location.search.includes('e2e=1') ? '?e2e=1' : ''}${hash}`;
        if (popup) popup.location.href = url; else location.href = url;
      })
      .catch(() => { popup?.close(); exportFailed = true; });
  }

  function request(what: 'dxf' | 'engine') {
    playback.interact();
    worker?.postMessage({ type: 'export', what, span: 30 });
  }

  onMount(() => {
    playback.setCount(replay.frames.length);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: innerWidth < 600 });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { observer.disconnect(); playback.dispose(); worker?.terminate(); clearTimeout(debounce); };
  });

  const status = $derived([
    { label: t.iteration, value: String(shownIteration) },
    { label: t.residual, value: sci(shownResidual) },
  ]);
  const verification = $derived({
    reference: { kind: 'checks' as const, passed: reproRows.filter((id) => checksById[id]?.passed).length, total: reproRows.length, href: '#aw-original' },
    published: { kind: 'none' as const, why: t.noPublished },
  });
  const bridge = $derived(t.bridgeText.replace('{ff}', num(obs.gridshell.bending_ratio_formfound, { sig: 2 })).replace('{ref}', num(obs.gridshell.bending_ratio_same_rise_surface, { sig: 2 })));
</script>

<div class="aw">
<ExperimentShell paperId="adiels-williams-2025" name={t.title} lead={t.lead} introInArticle compactHeader
  sourcePath="research/form-finding/adiels-williams-2025"
  checks={{ passed: validation.checks.filter((c) => c.passed).length, total: validation.checks.length }}
  {verification} referenceLabel={t.comparisonTitle}
  actions={{ goToStep: (i) => { stop(); source = 'replay'; playback.seek(i); }, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <h2>{t.sketchTitle}</h2><p>{t.sketchText} <ExperimentLink params={{ kind: 'principal' }}>{t.cases.principal}</ExperimentLink> · <ExperimentLink params={{ kind: 'asymptotic' }}>{t.cases.asymptotic}</ExperimentLink></p>
    <h2>{t.reproTitle}</h2><p>{t.reproText}</p>
    <h2 id="aw-original">{t.comparisonTitle}</h2><p>{t.comparisonText}</p>
    <table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each reproRows as id (id)}{@const c = checksById[id]}<tr><td>{t.checkNames[id] ?? c.metric}</td><td>{sci(c.observed)}</td><td>{sci(c.tolerance)}</td></tr>{/each}</tbody>
    </table>
    <h2>{t.propertiesTitle}</h2><p>{t.propertiesText} <ExperimentLink params={{ field: 'emg' }}>{t.fields.emg}</ExperimentLink> · <ExperimentLink params={{ field: 'h' }}>{t.fields.h}</ExperimentLink> · <ExperimentLink params={{ field: 'twist' }}>{t.fields.twist}</ExperimentLink></p>
    <table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each propertyRows as id (id)}{@const c = checksById[id]}<tr><td>{t.checkNames[id] ?? c.metric}</td><td>{fmt(c.observed)}</td><td>{fmt(c.tolerance)}</td></tr>{/each}</tbody>
    </table>
    <h2>{t.refineTitle}</h2><p>{t.refineText}</p>
    <table class="checks">
      <thead><tr><th>{t.gridN}</th><th>{t.nodes}</th><th>{t.emg}</th><th>{t.fr}</th><th>{t.hIndex}</th><th>{t.twist}</th></tr></thead>
      <tbody>{#each obs.refinement as r (r.n)}<tr><td>{r.n}</td><td>{r.nodes}</td><td>{fmt(r.eMinusGRms)}</td><td>{fmt(r.fRms)}</td><td>{fmt(r.meanCurvatureRms)}</td><td>{fmt(r.twistRms)}</td></tr>{/each}</tbody>
    </table>
    <h2>{t.variantsTitle}</h2>
    <p>{t.fig13Text} <ExperimentLink params={{ kind: 'asymptotic' }}>{t.cases.asymptotic}</ExperimentLink></p>
    <p>{t.fig14Text} <ExperimentLink params={{ kind: 'rhombi' }}>{t.cases.rhombi}</ExperimentLink></p>
    <p>{t.cableNetText} <ExperimentLink params={{ kind: 'cable-net' }}>{t.cases['cable-net']}</ExperimentLink></p>
    <p>{t.shellText} <ExperimentLink params={{ kind: 'hanging-shell' }}>{t.cases['hanging-shell']}</ExperimentLink></p>
    <h2>{t.bridgeTitle}</h2><p>{bridge}</p>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.creditsTitle}</h2><p>{t.creditsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="experiment">
      <div class="status">
        <p class="notice">{common.notDesign}.</p>
        <p aria-live="polite" data-testid="source">{busy ? t.live : source === 'replay' ? t.replay : source === 'live' ? t.live : t.cached}{converged && source !== 'replay' ? ` · ${t.convergedIn.replace('{n}', String(iteration)).replace('{s}', num(elapsed, { dp: 1 }))}` : ''}</p>
      </div>
      <div class="cases" role="group" aria-label={t.caseLabel}>
        {#each KINDS as k (k)}<button aria-pressed={source !== 'replay' && params.kind === k} onclick={() => selectCase(k)} title={t.caseHint[k]}>{t.cases[k]}</button>{/each}
      </div>
      <p class="hint">{source === 'replay' ? t.startHint : t.caseHint[params.kind]}</p>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="viewer" class:rotating={view === 'oblique'} onpointerdowncapture={rotateStart} onpointermovecapture={rotateMove} onpointerupcapture={rotateEnd} onpointercancelcapture={rotateEnd}>
      <StabileoViewer plane="plan" xy={baseXY} {displacement} deformScale={1} cells={vf.cells} cellSize={vf.cellSize} values={vf.values} perCell={vf.perCell} range={vf.range}
        colourMap={vf.colourMap} hideCell={vf.hideCell} geometryOnly={vf.geometryOnly ?? false} lineWidth={1.2} showMesh={false} view={fit} {status}
        title={t.fields[shownField]} unit={shownField === 'tension' ? t.unitForce : ''} legendFooter={shownField === 'tension' ? t.legendNote : ''}
        height="clamp(18rem, 52dvh, 32rem)" editorButton={false} oninteract={() => playback.interact()} ariaLabel={t.alt} />
        {#if view === 'oblique'}<p class="gesture">{t.gesture}</p>{/if}
      </div>
      <div class="row">
        <Segmented label={t.fieldLabel} options={fieldOptions} bind:value={field} />
      </div>
      <p class="hint" data-testid="field-hint">{!fields && field !== 'net' && field !== 'tension' ? t.fieldsAfterRun : t.fieldHint[shownField]}</p>
      <div class="row">
        <Segmented label={t.viewLabel} options={(['oblique', 'plan', 'side'] as ViewId[]).map((id) => ({ id, label: t.views[id] }))} bind:value={view} />
        {#if view === 'oblique'}
          <label class="slider">{t.azimuth} <input type="range" min="-180" max="180" step="2" bind:value={azimuth} onchange={refit} /></label>
          <label class="slider">{t.tilt} <input type="range" min="0" max="90" step="2" bind:value={tilt} onchange={refit} /></label>
        {/if}
      </div>
      {#if failure}<p role="alert" class="alert">{t[failure]}</p>{/if}
      <div class="controls">
        <button onclick={() => run(false)} disabled={busy}>{t.run}</button>
        <button onclick={stop}>{t.stop}</button>
        <button onclick={restart}>{t.restart}</button>
        <button onclick={() => request('dxf')} disabled={!converged || busy}>{t.dxf}</button>
        <button onclick={() => request('engine')} disabled={!converged || busy}>{t.open}</button>
        {#if converged}<span class="hint">{t.members.replace('{n}', String(members))}{members > 6000 ? ` · ${t.largeExport}` : ''}</span>{/if}
      </div>
      {#if exportFailed}<p role="alert">{t.failed}</p>{/if}
      <ResidualPlot {history} label={t.history} replay={source === 'replay' ? replay.history.flat() : null} />
      {#if fields && source !== 'replay'}
        <dl class="summary">
          <dt>{t.emg} · {t.interior}</dt><dd>RMS {fmt(fields.summary.e_minus_g.rms)}</dd>
          <dt>{t.fr} · {t.interior}</dt><dd>RMS {fmt(fields.summary.f_ratio.rms)}</dd>
          <dt>{t.hIndex}</dt><dd>RMS {fmt(fields.summary.mean_curvature.rms)}</dd>
          <dt>{t.twist}</dt><dd>{fmt(fields.summary.twist.mean)}</dd>
          {#if params.kind === 'hanging-shell'}<dt>{t.fields.stress}</dt><dd>min {fmt(fields.summary.min_stress.min)}</dd>{/if}
        </dl>
      {/if}
      <Controls bind:params onchange={changed} {t} />
    </div>
  {/snippet}
</ExperimentShell>
</div>

<style>
  .experiment { min-width: 0; font-size: 0.9rem; }
  .status p { margin: 0.25rem 0; }
  .notice { font-weight: 700; }
  .cases, .controls, .row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.6rem 0; align-items: center; }
  .cases button, .controls button { min-height: 44px; padding: 0.55rem 0.8rem; font-size: 0.875rem; color: var(--fg); background: var(--bg-2); border: 1px solid var(--hair); border-radius: 0.4rem; }
  .cases button[aria-pressed='true'] { border-color: var(--fg); font-weight: 600; }
  button:disabled { opacity: 0.55; cursor: default; }
  .slider { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
  .slider input { min-height: 44px; width: 8rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .viewer { position: relative; }
  .viewer.rotating :global(canvas) { cursor: grab; }
  .viewer.rotating :global(canvas:active) { cursor: grabbing; }
  .gesture { position: absolute; left: 12px; top: 18px; margin: 0; font-size: 12px; color: var(--fg-2); pointer-events: none; }
  .aw :global(.camera-controls .cam-menu-wrap), .aw :global(.camera-controls > .sfv-mode:first-of-type) { display: none; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.25rem 1rem; font-size: 0.85rem; margin: 0.5rem 0; }
  .summary dd { margin: 0; font-variant-numeric: tabular-nums; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.5rem 0 1rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: left; vertical-align: top; }
  .checks td:not(:first-child), .checks th:not(:first-child) { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .experiment :global(.sfv-mark), .experiment :global(.shell-legend), .experiment :global(.status-value) { font-size: 12px; }
  .aw :global(.rs-shell-app) { height: auto; overflow: visible; }
  .aw :global(.rs-shell-grid) { min-width: 0; }
  @media (max-width: 900px) {
    .aw :global(.rs-shell-app) { grid-row: 1; position: static; }
    .aw :global(.rs-shell-grid) { display: grid; grid-template-columns: minmax(0, 1fr); }
  }
</style>
