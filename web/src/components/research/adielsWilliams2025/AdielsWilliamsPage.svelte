<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import { num } from '../shell/format';
  import { rs } from '../i18n';
  import { aw } from './i18n';
  import Controls from './Controls.svelte';
  import ResidualPlot from './ResidualPlot.svelte';
  import { Formation, frameAt, shapeAt, type Frame, type Track } from './formation.svelte';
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
  const replayTrack: Track = {
    topology: { kind: 'principal', nodes: replay.frames[0].positions.length / 3, springs: replay.springs, cables: replay.cables, cells: [], gridLine: replay.gridLine, fixed: [], supports: [], inverted: false, cableTension: 2500 },
    frames: replay.frames.map((f) => ({ iteration: f.iteration, residual: f.residual ?? Number.NaN, positions: Float32Array.from(f.positions) })),
    origin: 'replay',
  };
  const replayHistory = replay.history.flat();
  const formation = new Formation(14);

  let params = $state<Params>({ ...defaults.principal });
  let field = $state<FieldId>('net');
  let view = $state<ViewId>('oblique');
  let azimuth = $state(-28);
  let tilt = $state(24);
  let busy = $state(false);
  let fields = $state.raw<Fields | null>(null);
  let history = $state.raw<number[]>([]);
  let converged = $state(false);
  let stoppedAt = $state<number | null>(null);
  let failure = $state<'diverged' | 'stalled' | 'failed' | null>(null);
  let fit = $state<[number, number, number, number] | null>(null);
  let exportFailed = $state(false);
  let elapsed = $state(0);
  let touch = $state(false);
  let host: HTMLDivElement;
  let worker: Worker | null = null;
  let runId = 0;
  let pending: { run: number; topology: Topology | null; paced: boolean } | null = null;
  let liveKey = '';
  let liveTopology: Topology | null = null;
  let lastConverged: { key: string; shape: Float32Array } | null = null;
  let reduced = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;

  const track = $derived(formation.track ?? replayTrack);
  const source = $derived(track.origin === 'replay' ? 'replay' : busy ? 'live' : 'cached');
  const atFinal = $derived(formation.complete && formation.position >= formation.count - 1);
  const shownPositions = $derived(shapeAt(track, formation.position));
  const shownFrame = $derived(frameAt(track, formation.position));
  const shownTopology = $derived(track.topology);
  const liveFields = $derived(track.origin === 'live' && atFinal ? fields : null);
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
  const shownField = $derived<FieldId>(field === 'net' || field === 'tension' || liveFields ? field : 'net');
  const vf = $derived(viewerField(shownField, shownTopology, shownPositions, liveFields));
  const members = $derived((track.topology.springs.length + track.topology.cables.length) / 2);
  const canExport = $derived(track.origin === 'live' && converged && !busy);
  const fieldOptions = $derived((['net', 'tension', 'emg', 'fr', 'h', 'twist', 'residual', ...(params.kind === 'hanging-shell' ? ['stress'] : [])] as FieldId[]).map((id) => ({ id, label: t.fields[id], disabled: id !== 'tension' && id !== 'net' && !liveFields })));
  const plotHistory = $derived(track.origin === 'replay' ? replayHistory : history.length ? history : (void formation.count, track.frames.flatMap((f) => [f.iteration, f.residual])));
  const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const sci = (v: number) => {
    if (!Number.isFinite(v)) return t.noValue;
    if (v === 0) return '0';
    const [m, e] = v.toExponential(2).split('e');
    return `${num(Number(m), { dp: 2 })} × 10${e.replace('+', '').split('').map((c) => SUP[c] ?? c).join('')}`;
  };
  const fmt = (v: number) => (Math.abs(v) < 1e-3 && v !== 0 ? sci(v) : num(v, { sig: 3 }));

  function finalShape(tr: Track) {
    return tr.frames[tr.frames.length - 1].positions;
  }

  function refit() {
    fit = bounds(project(finalShape(track), view, azimuth, tilt));
  }

  $effect(() => {
    void view;
    void shownTopology;
    untrack(refit);
  });

  let drag: { x: number; y: number; id: number } | null = null;
  function rotateStart(e: PointerEvent) {
    if (view !== 'oblique' || e.button !== 0 || e.shiftKey || (e.target as HTMLElement).closest('button, input, .shell-legend')) return;
    e.stopPropagation();
    e.preventDefault();
    formation.interact();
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
    refit();
  }

  function finite(p: ArrayLike<number>) {
    const limit = 50 * Math.max(params.a, params.b, Math.abs(params.mastHeight), 1);
    for (let i = 0; i < p.length; i++) if (!(Math.abs(p[i]) < limit)) return false;
    return true;
  }

  function frameOf(data: { iteration: number; residual: number; positions: Float32Array }): Frame | null {
    return finite(data.positions) ? { iteration: data.iteration, residual: data.residual, positions: data.positions } : null;
  }

  function onFrame(data: { run: number; iteration: number; residual: number; positions: Float32Array }) {
    const frame = frameOf(data);
    if (!frame) return;
    if (pending?.run === data.run && pending.topology) {
      const topology = pending.topology;
      formation.start({ topology, frames: [frame], origin: 'live' }, { paced: pending.paced, complete: false });
      pending = null;
      if (formation.track) fit = bounds(project(frame.positions, view, azimuth, tilt));
      return;
    }
    if (formation.track?.origin === 'live') formation.push(frame);
  }

  function onDone(data: { run: number; iteration: number; residual: number; positions: Float32Array; converged: boolean; stalled: boolean; seconds: number; history: Float64Array; fields: Fields | null }) {
    if (pending?.run === data.run) onFrame(data);
    const frame = frameOf(data);
    const ok = data.converged && !!frame;
    formation.finish(frame && data.iteration !== formation.track?.frames.at(-1)?.iteration ? frame : null);
    busy = false;
    converged = ok;
    history = Array.from(data.history);
    elapsed = data.seconds;
    if (!ok) {
      failure = data.stalled || params.kind !== 'hanging-shell' ? 'stalled' : 'diverged';
      fields = null;
      return;
    }
    fields = data.fields;
    if (frame) lastConverged = { key: liveKey, shape: frame.positions };
    refit();
  }

  function ensureWorker() {
    if (worker) return worker;
    const w = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.run !== undefined && data.run !== runId) return;
      if (data.type === 'topology') {
        const key = topologyKey(params);
        const topology = key === liveKey && liveTopology && liveTopology.nodes === data.topology.nodes ? liveTopology : data.topology;
        liveKey = key;
        liveTopology = topology;
        if (pending && pending.run === data.run) pending.topology = topology;
      } else if (data.type === 'frame') onFrame(data);
      else if (data.type === 'done') onDone(data);
      else if (data.type === 'export') deliver(data.what, data.text);
      else if (data.type === 'error') { busy = false; failure = 'failed'; pending = null; }
    };
    w.onerror = () => { busy = false; failure = 'failed'; pending = null; };
    worker = w;
    return w;
  }

  function run(warm: boolean) {
    formation.interact();
    clearTimeout(debounce);
    failure = null;
    exportFailed = false;
    stoppedAt = null;
    const key = topologyKey(params);
    const start = warm && lastConverged?.key === key ? Float64Array.from(lastConverged.shape) : null;
    runId += 1;
    pending = { run: runId, topology: null, paced: !start && !reduced };
    busy = true;
    converged = false;
    fields = null;
    history = [];
    ensureWorker().postMessage({ type: 'run', run: runId, base: new URL(`${import.meta.env.BASE_URL}research-wasm/adiels-williams-2025/`, location.origin).href, params: $state.snapshot(params), warm: start });
  }

  function stop() {
    clearTimeout(debounce);
    worker?.postMessage({ type: 'stop' });
    pending = null;
    if (busy) {
      busy = false;
      runId += 1;
      formation.finish(null);
      stoppedAt = formation.track?.frames.at(-1)?.iteration ?? null;
      formation.jumpToEnd();
      refit();
      return;
    }
    formation.pause();
  }

  function restart() {
    stop();
    stoppedAt = null;
    params = { ...defaults.principal };
    field = 'net';
    view = 'oblique';
    failure = null;
    converged = false;
    fields = null;
    formation.start(replayTrack, { paced: true, complete: true });
  }

  function changed(fresh = false) {
    formation.interact();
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
    editorHash(text, `${common.notDesign} · ${t.cases[params.kind]}`, t.loadCase)
      .then((hash) => {
        const url = `${import.meta.env.BASE_URL}app/basic${location.search.includes('e2e=1') ? '?e2e=1' : ''}${hash}`;
        if (popup) popup.location.href = url; else location.href = url;
      })
      .catch(() => { popup?.close(); exportFailed = true; });
  }

  function request(what: 'dxf' | 'engine') {
    formation.interact();
    worker?.postMessage({ type: 'export', what, span: 30 });
  }

  function togglePlay() {
    if (formation.playing) formation.pause();
    else formation.play();
  }

  onMount(() => {
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    touch = matchMedia('(pointer: coarse)').matches;
    formation.start(replayTrack, { paced: !reduced, complete: true, autoLoop: innerWidth >= 600 });
    const observer = new IntersectionObserver(([entry]) => formation.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { observer.disconnect(); formation.dispose(); worker?.terminate(); clearTimeout(debounce); };
  });

  const status = $derived([
    { label: t.iteration, value: String(shownFrame.iteration) },
    { label: t.residual, value: sci(shownFrame.residual) },
  ]);
  const sourceText = $derived.by(() => {
    if (source === 'replay') return t.replay;
    if (source === 'live') return t.live;
    if (stoppedAt !== null) return t.stopped.replace('{n}', String(stoppedAt));
    if (converged) return `${t.cached} · ${t.convergedIn.replace('{n}', String(track.frames.at(-1)?.iteration ?? 0)).replace('{s}', num(elapsed, { dp: 1 }))}`;
    return t.cached;
  });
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
  actions={{ goToStep: (i) => formation.seek(i), setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <h2>{t.sketchTitle}</h2><p>{t.sketchText} <ExperimentLink params={{ kind: 'principal' }}>{t.cases.principal}</ExperimentLink> · <ExperimentLink params={{ kind: 'asymptotic' }}>{t.cases.asymptotic}</ExperimentLink></p>
    <h2>{t.reproTitle}</h2><p>{t.reproText}</p>
    <h2 id="aw-original">{t.comparisonTitle}</h2><p>{t.comparisonText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each reproRows as id (id)}{@const c = checksById[id]}<tr><td>{t.checkNames[id] ?? c.metric}</td><td>{sci(c.observed)}</td><td>{sci(c.tolerance)}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.propertiesTitle}</h2><p>{t.propertiesText} <ExperimentLink params={{ field: 'emg' }}>{t.fields.emg}</ExperimentLink> · <ExperimentLink params={{ field: 'h' }}>{t.fields.h}</ExperimentLink> · <ExperimentLink params={{ field: 'twist' }}>{t.fields.twist}</ExperimentLink></p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each propertyRows as id (id)}{@const c = checksById[id]}<tr><td>{t.checkNames[id] ?? c.metric}</td><td>{fmt(c.observed)}</td><td>{fmt(c.tolerance)}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.refineTitle}</h2><p>{t.refineText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.gridN}</th><th>{t.nodes}</th><th>{t.emg}</th><th>{t.fr}</th><th>{t.hIndex}</th><th>{t.twist}</th></tr></thead>
      <tbody>{#each obs.refinement as r (r.n)}<tr><td>{r.n}</td><td>{r.nodes}</td><td>{fmt(r.eMinusGRms)}</td><td>{fmt(r.fRms)}</td><td>{fmt(r.meanCurvatureRms)}</td><td>{fmt(r.twistRms)}</td></tr>{/each}</tbody>
    </table></div>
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
      <div class="stage">
        <div class="status">
          <p class="notice">{common.notDesign}.</p>
          <p aria-live="polite" data-testid="source" class:working={busy}>{sourceText}</p>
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
            height="var(--aw-viewer-h)" editorButton={false} oninteract={() => formation.interact()} ariaLabel={t.alt} />
          {#if view === 'oblique'}<p class="gesture">{touch ? t.gestureTouch : t.gesture}</p>{/if}
        </div>
        <div class="player" role="group" aria-label={t.formation}>
          <button class="icon" onclick={togglePlay} aria-label={formation.playing ? t.pause : t.play} title={formation.playing ? t.pause : t.play}>
            {#if formation.playing}<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10" rx="0.5" /><rect x="9.5" y="3" width="3" height="10" rx="0.5" /></svg>
            {:else}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" /></svg>{/if}
          </button>
          <input type="range" min="0" max={Math.max(0, formation.count - 1)} step="any" value={formation.position} aria-label={t.formation}
            aria-valuetext={t.frame.replace('{n}', String(shownFrame.iteration))}
            oninput={(e) => formation.seek(Number((e.currentTarget as HTMLInputElement).value))} />
          <button class="icon" onclick={() => formation.jumpToEnd()} aria-label={t.toEnd} title={t.toEnd} disabled={atFinal && !formation.playing}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.8v10.4L10.5 8z" /><rect x="11" y="3" width="2.2" height="10" rx="0.5" /></svg>
          </button>
          <span class="frame">{t.frame.replace('{n}', String(shownFrame.iteration))}</span>
        </div>
      </div>
      <div class="panel">
        <div class="actions">
          <button class="primary" onclick={() => run(false)} disabled={busy}>{t.run}</button>
          <button onclick={stop} disabled={!busy}>{t.stop}</button>
          <button onclick={restart}>{t.restart}</button>
        </div>
        {#if failure}<p role="alert" class="alert">{t[failure]}</p>{/if}
        <Controls bind:params onchange={changed} {t} />
        <section>
          <h3>{t.showTitle}</h3>
          <Segmented label={t.fieldLabel} options={fieldOptions} bind:value={field} />
          <p class="hint" data-testid="field-hint">{!liveFields && field !== 'net' && field !== 'tension' ? t.fieldsAfterRun : t.fieldHint[shownField]}</p>
          <div class="row">
            <Segmented label={t.viewLabel} options={(['oblique', 'plan', 'side'] as ViewId[]).map((id) => ({ id, label: t.views[id] }))} bind:value={view} />
            {#if view === 'oblique'}
              <label class="slider">{t.azimuth} <input type="range" min="-180" max="180" step="2" bind:value={azimuth} onchange={refit} /></label>
              <label class="slider">{t.tilt} <input type="range" min="0" max="90" step="2" bind:value={tilt} onchange={refit} /></label>
            {/if}
          </div>
        </section>
        <section>
          <h3>{t.resultsTitle}</h3>
          {#if liveFields}
            <dl class="summary">
              <dt>{t.emg} · {t.interior}</dt><dd>{t.rms} {fmt(liveFields.summary.e_minus_g.rms)}</dd>
              <dt>{t.fr} · {t.interior}</dt><dd>{t.rms} {fmt(liveFields.summary.f_ratio.rms)}</dd>
              <dt>{t.hIndex}</dt><dd>{t.rms} {fmt(liveFields.summary.mean_curvature.rms)}</dd>
              <dt>{t.twist}</dt><dd>{fmt(liveFields.summary.twist.mean)}</dd>
              {#if params.kind === 'hanging-shell'}<dt>{t.fields.stress}</dt><dd>{t.minimum} {fmt(liveFields.summary.min_stress.min)}</dd>{/if}
            </dl>
          {:else}<p class="hint">{t.resultsPending}</p>{/if}
          <ResidualPlot history={plotHistory} marker={shownFrame.iteration} label={t.history} />
        </section>
        <section>
          <h3>{t.exportTitle}</h3>
          <p class="hint">{t.exportNote}</p>
          <div class="row">
            <button class="primary" onclick={() => request('engine')} disabled={!canExport}>{t.open}</button>
            <button onclick={() => request('dxf')} disabled={!canExport}>{t.dxf}</button>
          </div>
          {#if canExport}<p class="hint">{t.members.replace('{n}', num(members, { dp: 0 }))}{members > 6000 ? ` · ${t.largeExport}` : ''}</p>
          {:else}<p class="hint">{t.exportPending}</p>{/if}
          {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
        </section>
      </div>
    </div>
  {/snippet}
</ExperimentShell>
</div>

<style>
  .experiment { --aw-viewer-h: clamp(18rem, 52dvh, 32rem); min-width: 0; font-size: 0.9rem; display: flex; flex-direction: column; }
  .status { display: flex; flex-wrap: wrap; gap: 0 0.75rem; align-items: baseline; }
  .status p { margin: 0.15rem 0; }
  .notice { font-weight: 700; }
  .working { color: var(--fg-2); }
  .cases, .actions, .row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; align-items: center; }
  button:not(.icon) { min-height: 44px; padding: 0.5rem 0.8rem; font-size: 0.875rem; color: var(--fg); background: var(--bg-2); border: 1px solid var(--hair); border-radius: 0.4rem; cursor: pointer; }
  .cases button[aria-pressed='true'] { border-color: var(--fg); font-weight: 600; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  button:disabled { opacity: 0.5; cursor: default; }
  .slider { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
  .slider input { min-height: 44px; width: 7rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .viewer { position: relative; }
  .viewer.rotating :global(canvas) { cursor: grab; }
  .viewer.rotating :global(canvas:active) { cursor: grabbing; }
  .gesture { position: absolute; left: 12px; top: 18px; margin: 0; font-size: 12px; color: var(--fg-2); pointer-events: none; }
  .player { display: flex; align-items: center; gap: 0.4rem; margin: 0.35rem 0 0.25rem; }
  .player input { flex: 1; min-width: 6rem; min-height: 44px; margin: 0; accent-color: var(--st-accent, currentColor); }
  .icon { width: 44px; height: 44px; flex: none; display: grid; place-items: center; padding: 0; color: var(--fg); background: var(--bg-2); border: 1px solid var(--hair); border-radius: 0.4rem; cursor: pointer; }
  .icon svg { width: 16px; height: 16px; fill: currentColor; }
  .frame { flex: none; min-width: 7.5rem; font-size: 0.8rem; color: var(--fg-2); font-variant-numeric: tabular-nums; text-align: right; }
  .panel section { border-top: 1px solid var(--hair); padding-top: 0.5rem; margin-top: 0.75rem; }
  .panel h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; margin: 0.25rem 0 0.5rem; }
  .summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.25rem 1rem; font-size: 0.85rem; margin: 0.5rem 0; }
  .summary dd { margin: 0; font-variant-numeric: tabular-nums; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.5rem 0 1rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: left; vertical-align: top; }
  .checks td:not(:first-child), .checks th:not(:first-child) { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .experiment :global(.sfv-mark), .experiment :global(.shell-legend), .experiment :global(.status-value) { font-size: 12px; }
  .aw :global(.rs-shell-grid) { min-width: 0; }
  @media (min-width: 70rem) {
    .aw :global(.rs-shell-app) { top: 0.75rem; }
    .experiment { --aw-viewer-h: clamp(12rem, calc(100dvh - 40rem), 30rem); height: 100%; }
    .stage { flex: none; }
    .panel {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      scrollbar-gutter: stable;
      padding-right: 0.25rem;
      border-top: 1px solid var(--hair);
      background:
        linear-gradient(var(--bg), transparent) top / 100% 1.25rem no-repeat local,
        linear-gradient(transparent, var(--bg)) bottom / 100% 1.25rem no-repeat local,
        linear-gradient(rgba(0, 0, 0, 0.18), transparent) top / 100% 0.5rem no-repeat scroll,
        linear-gradient(transparent, rgba(0, 0, 0, 0.18)) bottom / 100% 0.5rem no-repeat scroll;
    }
    .actions { position: sticky; top: 0; z-index: 1; margin: 0; padding: 0.5rem 0; background: var(--bg); }
  }
  @media (max-width: 69.99rem) {
    .aw :global(.rs-shell-grid) { display: grid; grid-template-columns: minmax(0, 1fr); }
  }
</style>
