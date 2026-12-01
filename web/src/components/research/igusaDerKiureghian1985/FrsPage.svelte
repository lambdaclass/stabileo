<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { FREQUENCIES, projection, recompute, RATIOS, spectrum, tunedPair, tunedSpectrum, type InputName } from './benchmark';
  import replay from '../../../../../research/benchmarks/igusa-der-kiureghian-1985/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/igusa-der-kiureghian-1985/VALIDATION.json';
  import published from '../../../../../research/benchmarks/igusa-der-kiureghian-1985/reference-results/published_comparison.json';
  import { frsLocale, frsStrings } from './strings';

  type Modal = Parameters<typeof projection>[0];
  const s = $derived(frsStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const comparison = published.checks;
  const comparisonNames = $derived(Object.fromEntries(comparison.map(r => [r.id, `${s.frequency} ${r.id.slice(1)}`])));
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayModal = replay.modal as unknown as Modal;
  let modal = $state<Modal>(replayModal);
  let source = $state<'replay' | 'live'>('replay');
  let ratio = $state(0.002);
  let input = $state<InputName>('wideBand');
  let mode = $state(1);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const tones = ['muted', 'good', 'accent', 'warn'] as const;
  const curves = $derived(RATIOS.map((r, k) => ({ points: spectrum(r, input).map((v, i) => [FREQUENCIES[i], v] as [number, number]), label: r ? num(r) : s.none, tone: tones[k], dashed: r !== ratio })));
  const pair = $derived(tunedPair(ratio));
  const view = $derived(projection(modal, mode, playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [6, 0], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches, 0.5);
  const summary = { none: num(tunedSpectrum(0), { dp: 1 }), r1: num(tunedSpectrum(RATIOS[1]), { dp: 1 }), r2: num(tunedSpectrum(RATIOS[2]), { dp: 1 }), r3: num(tunedSpectrum(RATIOS[3]), { dp: 1 }) };

  async function run() {
    const id = ++request;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute();
      if (id !== request) return;
      modal = result as unknown as Modal;
      source = 'live';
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
    modal = replayModal; source = 'replay'; failed = false; ratio = 0.002; input = 'wideBand'; mode = 1;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (typeof p.ratio === 'number' && RATIOS.includes(p.ratio)) ratio = p.ratio;
    if (p.input === 'wideBand' || p.input === 'narrowBand') input = p.input;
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

<ExperimentShell paperId="igusa-der-kiureghian-1985" name={s.title} lead={s.lead} {actions} locale={frsLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel} publishedLabel={s.publishedLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'checks', passed: comparison.filter(c => c.passed).length, total: comparison.length, href: '#comparison' } }}
  {comparison} {comparisonNames}
  sourcePath="research/benchmarks/igusa-der-kiureghian-1985"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.inputHeading}</h2><p>{s.inputText}</p>
    <h2>{s.resultHeading}</h2><p>{fill(s.result, summary)}</p>
    <h2>{s.tryHeading}</h2><p>{s.try}</p>
    <p><ExperimentLink params={{ ratio: 0.01 }}>{s.tryHeavy}</ExperimentLink> · <ExperimentLink params={{ input: 'narrowBand' }}>{s.tryNarrow}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.comparisonIntro}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="frs-app" bind:this={host}>
      <p class="source" data-testid="frs-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={run} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        <label>{s.ratio}<select data-testid="frs-ratio" bind:value={ratio} onchange={() => playback.interact()}>{#each RATIOS as r}<option value={r}>{r ? num(r) : s.none}</option>{/each}</select></label>
        <label>{s.input}<select data-testid="frs-input" bind:value={input} onchange={() => playback.interact()}><option value="wideBand">{s.wideBand}</option><option value="narrowBand">{s.narrowBand}</option></select></label>
        <label>{s.mode}<select bind:value={mode} onchange={() => playback.interact()}>{#each modal.modes as _, m}<option value={m}>{m + 1}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <Chart testid="frs-curves" xLabel={s.frequencyAxis} yLabel={s.spectrumAxis} series={curves} />
      <h2>{s.pairHeading}</h2>
      <div class="scroll">
        <table data-testid="frs-pair">
          <thead><tr><th scope="col"></th><th scope="col">{s.perturbationColumn}</th><th scope="col">{s.exactColumn}</th></tr></thead>
          <tbody>{#each pair.exact as e, i}<tr><th scope="row">{pair.coupled ? i + 1 : [s.modeRow, s.oscillatorRow][i]}</th><td>{num(pair.perturbation[i].omega / (2 * Math.PI), { dp: 3 })} Hz · ζ {num(pair.perturbation[i].zeta, { dp: 4 })}</td><td>{num(e.omega / (2 * Math.PI), { dp: 3 })} Hz · ζ {num(e.zeta, { dp: 4 })}</td></tr>{/each}</tbody>
        </table>
      </div>
      {#if !pair.coupled}<p class="note" data-testid="frs-uncoupled">{s.uncoupled}</p>{/if}
      <p class="note" data-testid="frs-frequencies">{s.frequencies}: {modal.modes.slice(0, 5).map(m => num(m.frequency, { dp: 3 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .frs-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: .2rem .5rem; text-align: right; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
  h2 { font-size: 1rem; margin: .5rem 0 0; }
</style>
