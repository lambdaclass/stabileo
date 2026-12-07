<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { basis, COUNTS, projection, recompute, REFERENCE_MODES, studyPeaks, type BeamName, type Replay } from './benchmark';
  import replayData from '../../../../../research/benchmarks/wang-der-kiureghian-2014/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/wang-der-kiureghian-2014/VALIDATION.json';
  import { ritzLocale, ritzStrings } from './strings';

  const s = $derived(ritzStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const original = replayData as unknown as Replay;
  let replay = $state<Replay>(original);
  let live = $state<Record<BeamName, boolean>>({ flexible: false, stiff: false });
  let beam = $state<BeamName>('flexible');
  const source = $derived(live[beam] ? 'live' : 'replay');
  let count = $state(6);
  let kind = $state<'ldr' | 'modes'>('ldr');
  let vector = $state(0);
  let response = $state(3);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const pct = (v: number) => `${num(100 * v, { dp: 1 })} %`;
  const study = $derived.by(() => {
    const exact = studyPeaks(replay, beam, 'modes', REFERENCE_MODES);
    const rows = COUNTS.map(n => ({ n, ldr: studyPeaks(replay, beam, 'ldr', n), modes: studyPeaks(replay, beam, 'modes', n) }));
    return { exact, rows };
  });
  const shown = $derived(basis(replay, beam, kind, count));
  const view = $derived(projection(replay, shown.vectors[Math.min(vector, shown.vectors.length - 1)], playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [0, 8], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches);
  const error = (v: number[], q: number) => v[q] / study.exact[q] - 1;
  const firstStudy = (() => {
    const exact = studyPeaks(original, 'flexible', 'modes', REFERENCE_MODES);
    const at = (kind_: 'ldr' | 'modes', n: number) => studyPeaks(original, 'flexible', kind_, n)[3] / exact[3] - 1;
    return { l3: pct(at('ldr', 3)), m3: pct(-at('modes', 3)), l6: pct(Math.abs(at('ldr', 6))), m6: pct(Math.abs(at('modes', 6))) };
  })();

  async function run() {
    const id = ++request;
    const which = beam;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(which, replay);
      if (id !== request) return;
      replay = { ...replay, [which]: result } as Replay;
      live = { ...live, [which]: true };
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
    replay = original; live = { flexible: false, stiff: false }; failed = false; beam = 'flexible'; count = 6; kind = 'ldr'; vector = 0; response = 3;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (typeof p.count === 'number' && COUNTS.includes(p.count)) count = p.count;
    if (p.beam === 'flexible' || p.beam === 'stiff') beam = p.beam;
  }
  const actions = { goToStep: (step: number) => playback.seek(step), setParams, showTab: () => host.scrollIntoView({ behavior: 'smooth' }) };
  onMount(() => {
    playback.setCount(31);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request += 1; observer.disconnect(); playback.dispose(); };
  });
</script>

<ExperimentShell paperId="wang-der-kiureghian-2014" name={s.title} lead={s.lead} {actions} locale={ritzLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'none', why: s.noPublished } }}
  sourcePath="research/benchmarks/wang-der-kiureghian-2014"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.resultHeading}</h2><p>{fill(s.result, firstStudy)}</p>
    <h2>{s.tryHeading}</h2><p>{s.try}</p>
    <p><ExperimentLink params={{ count: 9 }}>{s.tryNine}</ExperimentLink> · <ExperimentLink params={{ beam: 'stiff' }}>{s.tryStiff}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.noPublished}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="ritz-app" bind:this={host}>
      <p class="source" data-testid="ritz-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={run} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        <label>{s.beam}<select data-testid="ritz-beam" bind:value={beam} onchange={() => playback.interact()}><option value="flexible">{s.flexible}</option><option value="stiff">{s.stiff}</option></select></label>
        <label>{s.count}<select data-testid="ritz-count" bind:value={count} onchange={() => playback.interact()}>{#each COUNTS as n}<option value={n}>{n}</option>{/each}</select></label>
        <label>{s.basis}<select bind:value={kind} onchange={() => playback.interact()}><option value="ldr">{s.ldr}</option><option value="modes">{s.modes}</option></select></label>
        <label>{s.vector}<select bind:value={vector} onchange={() => playback.interact()}>{#each shown.vectors as _, i}<option value={i}>{i + 1}</option>{/each}</select></label>
        <label>{s.response}<select bind:value={response} onchange={() => playback.interact()}>{#each s.responses as r, q}<option value={q}>{r}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <Chart testid="ritz-error" xLabel={s.countAxis} yLabel={s.errorAxis} series={[
        { points: study.rows.map(r => [r.n, 100 * error(r.ldr, response)] as [number, number]), label: s.ldr, tone: 'accent' },
        { points: study.rows.map(r => [r.n, 100 * error(r.modes, response)] as [number, number]), label: s.modes, tone: 'muted' },
      ]} />
      <div class="scroll">
        <table data-testid="ritz-table">
          <thead><tr><th scope="col">{s.count}</th><th scope="col">{s.ldr}</th><th scope="col">{s.modes}</th><th scope="col">{s.reference}</th></tr></thead>
          <tbody>{#each study.rows as r}<tr><th scope="row">{r.n}</th><td data-testid={`ritz-ldr-${r.n}`}>{num(r.ldr[response], { sig: 4 })}</td><td>{num(r.modes[response], { sig: 4 })}</td><td>{num(study.exact[response], { sig: 4 })}</td></tr>{/each}</tbody>
        </table>
      </div>
      <p class="note">{s.frequencies}: {shown.omega.map(w => num(w, { dp: 2 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .ritz-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: .2rem .5rem; text-align: right; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
</style>
