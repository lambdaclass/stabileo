<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { analyse, COUNTS, PERIODS, pfa, profile, projection, recompute, RULES, stationNode, type Modal, type Rule } from './benchmark';
  import replay from '../../../../../research/benchmarks/pozzi-der-kiureghian-2015/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/pozzi-der-kiureghian-2015/VALIDATION.json';
  import { floorLocale, floorStrings } from './strings';

  const s = $derived(floorStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayModal = replay.modal as unknown as Modal;
  const replayAnalysis = analyse(replayModal);
  let modal = $state<Modal>(replayModal);
  let analysis = $state(replayAnalysis);
  let source = $state<'replay' | 'live'>('replay');
  let n = $state(3);
  let rule = $state<Rule>('cqcRigid');
  let period = $state(1);
  let mode = $state(0);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const view = $derived(projection(modal, analysis, mode, n, rule, playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [6, 0], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches, 0.5);
  const tones = { cqcRigid: 'accent', cqc: 'warn', srssRigid: 'good', srss: 'muted' } as const;
  const series = $derived(RULES.map(r => ({ points: profile(analysis, n, r), label: s.rules[r], tone: tones[r], dashed: r !== rule })));
  const low = stationNode(0.05);
  const two = (v: number) => num(v, { dp: 2 });

  async function run(next = period) {
    const id = ++request;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(next);
      if (id !== request) return;
      modal = result;
      analysis = analyse(result);
      period = next;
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
    modal = replayModal; analysis = replayAnalysis; source = 'replay'; failed = false;
    n = 3; rule = 'cqcRigid'; period = 1; mode = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (typeof p.n === 'number' && COUNTS.includes(p.n)) n = p.n;
    if (typeof p.rule === 'string' && (RULES as string[]).includes(p.rule)) rule = p.rule as Rule;
    if (typeof p.period === 'number' && PERIODS.includes(p.period)) void run(p.period);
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

<ExperimentShell paperId="pozzi-der-kiureghian-2015" name={s.title} lead={s.lead} {actions} locale={floorLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'none', why: s.noPublished } }}
  sourcePath="research/benchmarks/pozzi-der-kiureghian-2015"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.inputHeading}</h2><p>{s.input}</p>
    <h2>{s.resultHeading}</h2>
    <p>{fill(s.result, { r3: two(pfa(replayAnalysis, low, 3, 'cqcRigid')), r50: two(pfa(replayAnalysis, low, 50, 'cqcRigid')), c3: two(pfa(replayAnalysis, low, 3, 'cqc')), c50: two(pfa(replayAnalysis, low, 50, 'cqc')) })}</p>
    <h2>{s.tryHeading}</h2><p>{s.try}</p>
    <p><ExperimentLink params={{ n: 1 }}>{s.tryOne}</ExperimentLink> · <ExperimentLink params={{ rule: 'cqc', n: 50 }}>{s.tryNoRigid}</ExperimentLink> · <ExperimentLink params={{ period: 0.5 }}>{s.tryStiff}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.noPublished}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="floor-app" bind:this={host}>
      <p class="source" data-testid="floor-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={() => run()} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        <label>{s.modes}<select data-testid="floor-n" bind:value={n} onchange={() => playback.interact()}>{#each COUNTS as c}<option value={c}>{c}</option>{/each}</select></label>
        <label>{s.rule}<select data-testid="floor-rule" bind:value={rule} onchange={() => playback.interact()}>{#each RULES as r}<option value={r}>{s.rules[r]}</option>{/each}</select></label>
        <label>{s.period}<select data-testid="floor-period" value={period} onchange={e => void run(Number(e.currentTarget.value))}>{#each PERIODS as p}<option value={p}>{num(p, { dp: 1 })} s</option>{/each}</select></label>
        <label>{s.mode}<select bind:value={mode} onchange={() => playback.interact()}>{#each modal.modes.slice(0, 10) as _, m}<option value={m}>{m + 1}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="m/s²" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <Chart testid="floor-profile" xLabel={s.pfaAxis} yLabel={s.heightAxis} {series} />
      <p data-testid="floor-base">{s.rules[rule]} · {num(2.5, { dp: 1 })} m: {two(pfa(analysis, low, n, rule))} m/s²</p>
      <p class="note">{s.frequencies}: {modal.modes.slice(0, 5).map(m => num(m.frequency, { dp: 2 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .floor-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
</style>
