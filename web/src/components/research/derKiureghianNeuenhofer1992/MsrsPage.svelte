<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { analyse, BEAMS, CASES, input, paperTables, projection, recompute, type BeamName, type CaseId, type Structure } from './benchmark';
  import replay from '../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/VALIDATION.json';
  import published from '../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/reference-results/published_comparison.json';
  import { msrsLocale, msrsStrings } from './strings';

  const s = $derived(msrsStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const comparison = published.checks;
  const comparisonNames = $derived(Object.fromEntries(comparison.map(r => {
    const n = s.rowNames;
    const part = r.id.split('-');
    const beamName = (b: string) => n[b as BeamName] ?? b;
    switch (part[0]) {
      case 'II': return [r.id, fill(n.II, { beam: beamName(part[1]), i: part[2] })];
      case 'III': return [r.id, fill(n.III, { k: part[1], q: part[2].slice(1) })];
      case 'IV': return [r.id, fill(n.IV, { q: part[1].slice(1), k: part[2], i: part[3] })];
      case 'V': return [r.id, fill(n.V, { c: part[1], pair: part[2].split('').join(', ') })];
      case 'VI': return [r.id, fill(n.VI, { c: part[1], pair: part[2], beam: beamName(part[3]), i: part[4] })];
      case 'VII': return [r.id, fill(n.VII, { c: part[1], pair: part[2], beam: beamName(part[3]), ij: part[4].split('').join(', ') })];
      case 'peak': return [r.id, fill(n.peak, { table: part[1] === 'flexible' ? 'VIII' : 'IX', q: part[2].slice(1), c: part[3], what: n.what[part[4] as keyof typeof n.what] })];
      default: return [r.id, fill(n.omegaF, { p: part[1] })];
    }
  })));
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayStructures = Object.fromEntries(BEAMS.map(b => [b, replay[b] as Structure])) as Record<BeamName, Structure>;
  type Modal = { modes: { displacements: { nodeId: number; uz: number }[] }[] };
  type Source = 'replay' | 'live';
  const replayModals = Object.fromEntries(BEAMS.map(b => [b, replay[b].modal as Modal])) as Record<BeamName, Modal>;
  const replaySources = Object.fromEntries(BEAMS.map(b => [b, 'replay'])) as Record<BeamName, Source>;
  let structures = $state<Record<BeamName, Structure>>({ ...replayStructures });
  let modals = $state<Record<BeamName, Modal>>({ ...replayModals });
  let sources = $state<Record<BeamName, Source>>({ ...replaySources });
  let beam = $state<BeamName>('flexible');
  let caseId = $state<CaseId>('2');
  let vApp = $state(400);
  let sign = $state<-1 | 1>(-1);
  let mode = $state(0);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const V_APP = [200, 400, 800, 1600];
  const modal = $derived(modals[beam]);
  const source = $derived(sources[beam]);
  const current = $derived(analyse(structures[beam], caseId, vApp, sign));
  const reference = $derived(analyse(structures[beam], '1', vApp, sign));
  const view = $derived(projection(modal, mode, playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [0, 8], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches);
  const flexible1 = analyse(replayStructures.flexible, '1');
  const flexible2 = analyse(replayStructures.flexible, '2');
  const paperRow = (q: number) => (beam === 'flexible' ? paperTables.tableVIII : paperTables.tableIX)[`z${q + 1}` as 'z1'][Number(caseId) - 1];
  const atPaper = $derived(vApp === 400);
  const wavePassage = $derived(Boolean((input.cases as Record<CaseId, { vApp?: number | null }>)[caseId].vApp));

  async function run() {
    const id = ++request;
    const which = beam;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(which);
      if (id !== request) return;
      const engine = await import('../../../lib/engine/wasm-solver');
      const { model } = await import('./benchmark');
      const shapes = engine.solveModal(model(which), new Map([[1, 0]]), 4) as unknown as Modal;
      if (id !== request) return;
      structures = { ...structures, [which]: result };
      modals = { ...modals, [which]: shapes };
      sources = { ...sources, [which]: 'live' };
      playback.seek(30);
    } catch {
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }
  function stop() { request += 1; busy = false; playback.pause(); }
  function restart() {
    stop();
    structures = { ...replayStructures };
    modals = { ...replayModals };
    sources = { ...replaySources };
    beam = 'flexible'; caseId = '2'; vApp = 400; sign = -1; mode = 0;
    failed = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setBeam(next: BeamName) {
    beam = next;
    playback.interact();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (p.beam === 'flexible' || p.beam === 'stiff') setBeam(p.beam);
    if (typeof p.case === 'string' && (CASES as string[]).includes(p.case)) caseId = p.case as CaseId;
    if (p.sign === 1 || p.sign === -1) sign = p.sign;
    if (typeof p.vApp === 'number' && V_APP.includes(p.vApp)) vApp = p.vApp;
  }
  const actions = { goToStep: (step: number) => playback.seek(step), setParams, showTab: () => host.scrollIntoView({ behavior: 'smooth' }) };
  onMount(() => {
    playback.setCount(31);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request += 1; observer.disconnect(); playback.dispose(); };
  });
  const speed = (v: number) => `${num(v, { dp: 0 })} m/s`;
</script>

<ExperimentShell paperId="der-kiureghian-neuenhofer-1992" name={s.title} lead={s.lead} {actions} locale={msrsLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel} publishedLabel={s.publishedLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'checks', passed: comparison.filter(c => c.passed).length, total: comparison.length, href: '#comparison' } }}
  {comparison} {comparisonNames}
  sourcePath="research/benchmarks/der-kiureghian-neuenhofer-1992"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.inputHeading}</h2><p>{s.input}</p>
    <h2>{s.stepsHeading}</h2><p>{s.steps}</p>
    <h2>{s.resultHeading}</h2>
    <p>{fill(s.result, { m1: num(flexible1.peaks[2].total, { dp: 1 }), m2: num(flexible2.peaks[2].total, { dp: 1 }) })}</p>
    <h2>{s.signHeading}</h2><p>{s.sign}</p><p>{s.transpose}</p>
    <h2>{s.tryHeading}</h2><p>{s.try}</p>
    <p><ExperimentLink params={{ beam: 'flexible', case: '2', vApp: 200 }}>{s.tryCase2}</ExperimentLink> · <ExperimentLink params={{ beam: 'stiff', case: '5' }}>{s.tryCase5}</ExperimentLink> · <ExperimentLink params={{ sign: 1 }}>{s.tryEquations}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.comparisonIntro}</p><p>{s.failures}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="msrs-app" bind:this={host}>
      <p class="source" data-testid="msrs-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={run} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        <label>{s.beam}<select data-testid="msrs-beam" value={beam} onchange={e => setBeam(e.currentTarget.value as BeamName)}>{#each BEAMS as b}<option value={b}>{s[b]}</option>{/each}</select></label>
        <label>{s.case}<select data-testid="msrs-case" bind:value={caseId} onchange={() => playback.interact()}>{#each CASES as c, i}<option value={c}>{s.cases[i]}</option>{/each}</select></label>
        <label>{s.vApp}<select data-testid="msrs-vapp" bind:value={vApp} disabled={!wavePassage} onchange={() => playback.interact()}>{#each V_APP as v}<option value={v}>{speed(v)}</option>{/each}</select></label>
        <label>{s.signLabel}<select data-testid="msrs-sign" bind:value={sign} onchange={() => playback.interact()}><option value={-1}>{s.signPaper}</option><option value={1}>{s.signEquations}</option></select></label>
        <label>{s.mode}<select bind:value={mode} onchange={() => playback.interact()}>{#each [0, 1, 2, 3] as m}<option value={m}>{m + 1}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <div class="scroll">
        <table data-testid="msrs-results">
          <thead><tr><th scope="col">{s.response}</th><th scope="col">{s.total}</th><th scope="col">{s.paper}</th><th scope="col">z/z₁</th><th scope="col">{s.ss}</th><th scope="col">{s.sd}</th><th scope="col">{s.dd}</th></tr></thead>
          <tbody>
            {#each current.peaks as p, q}
              <tr><th scope="row">{s.responses[q]}</th><td data-testid={`msrs-z${q + 1}`}>{num(p.total, { sig: 3 })}</td><td>{atPaper && sign === -1 ? num(Number(paperRow(q)[0]), { sig: 3 }) : '—'}</td><td>{num(p.total / reference.peaks[q].total, { dp: 3 })}</td><td>{num(p.ss, { dp: 3 })}</td><td>{num(p.sd, { dp: 3 })}</td><td>{num(p.dd, { dp: 3 })}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="note" data-testid="msrs-frequencies">{s.frequencies}: {structures[beam].omega.map(w => num(w, { dp: 2 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .msrs-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: .2rem .5rem; text-align: right; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
</style>
