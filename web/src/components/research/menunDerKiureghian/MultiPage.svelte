<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { cqc3, criticalAngle, ellipse, percentageRules, responseMatrix } from '../spectra/multicomponent';
  import { ABUTMENTS, benchmark, components, GAMMAS, projection, recompute, responseTerms, RESPONSES, type Response, type Run } from './benchmark';
  import replay from '../../../../../research/benchmarks/menun-der-kiureghian-1998/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/menun-der-kiureghian-1998/VALIDATION.json';
  import { multiLocale, multiStrings } from './strings';

  let { variant }: { variant: 'cqc3' | 'envelope' } = $props();
  const s = $derived(multiStrings());
  const card = $derived(s[variant]);
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayRun = replay as unknown as Run;
  let run = $state<Run>(replayRun);
  let source = $state<'replay' | 'live'>('replay');
  let response = $state<Response>('Mz');
  let gamma = $state(0.85);
  let thetaDeg = $state(0);
  let abutment = $state(2e5);
  let mode = $state(0);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const rad = (d: number) => d * Math.PI / 180;
  const t = $derived(responseTerms(run, response));
  const critical = $derived(criticalAngle(t));
  const rules = $derived(percentageRules(t, gamma));
  const curve = $derived(Array.from({ length: 91 }, (_, k) => [2 * k, cqc3(t, rad(2 * k), gamma)] as [number, number]));
  const flat = (v: number) => [[0, v], [180, v]] as [number, number][];
  const vectors = $derived([components(run, 'My'), components(run, 'Mz')]);
  const X = $derived(responseMatrix(vectors, run.omega, benchmark.xi, rad(thetaDeg), gamma));
  const box = (a: number, b: number) => [[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]] as [number, number][];
  const outer = $derived([responseTerms(run, 'My'), responseTerms(run, 'Mz')].map(x => cqc3(x, criticalAngle(x), gamma)));
  const view = $derived(projection(run, mode, playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [12, 12], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches);
  const replayT = responseTerms(replayRun, 'Mz');
  const gain = cqc3(replayT, criticalAngle(replayT), 0.85) / percentageRules(replayT, 0.85).srss - 1;
  const X0 = responseMatrix([components(replayRun, 'My'), components(replayRun, 'Mz')], replayRun.omega, benchmark.xi, 0, 0.85);
  const fillFraction = Math.PI * Math.sqrt(X0[0][0] * X0[1][1] - X0[0][1] ** 2) / (4 * Math.sqrt(X0[0][0] * X0[1][1]));
  const pct = (v: number) => new Intl.NumberFormat(multiLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v);

  async function rerun(next = abutment) {
    const id = ++request;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(next);
      if (id !== request) return;
      run = result;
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
    run = replayRun; source = 'replay'; failed = false;
    response = 'Mz'; gamma = 0.85; thetaDeg = 0; abutment = 2e5; mode = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (typeof p.gamma === 'number' && GAMMAS.includes(p.gamma)) gamma = p.gamma;
    if (typeof p.theta === 'number') thetaDeg = p.theta;
    if (typeof p.abutment === 'number' && ABUTMENTS.includes(p.abutment)) { abutment = p.abutment; void rerun(abutment); }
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

<ExperimentShell paperId={variant === 'cqc3' ? 'menun-der-kiureghian-1998' : 'menun-der-kiureghian-2000'} name={card.title} lead={card.lead} {actions} locale={multiLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'none', why: s.noPublished } }}
  sourcePath="research/benchmarks/menun-der-kiureghian-1998"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{variant === 'cqc3' ? s.cqc3Idea : s.envelopeIdea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.tryHeading}</h2>
    <p>{variant === 'cqc3' ? fill(s.cqc3Result, { angle: num(critical * 180 / Math.PI, { dp: 1 }), gain: pct(gain) }) : fill(s.envelopeResult, { fill: pct(fillFraction) })}</p>
    <p>{variant === 'cqc3' ? s.cqc3Try : s.envelopeTry}</p>
    <p><ExperimentLink params={{ gamma: 1 }}>{s.tryGammaOne}</ExperimentLink> · <ExperimentLink params={{ abutment: 1e6 }}>{s.tryStiff}</ExperimentLink>{#if variant === 'envelope'} · <ExperimentLink params={{ theta: 60 }}>{s.tryTheta}</ExperimentLink>{/if}</p>
    <h2>{s.stepsHeading}</h2><p>{s.steps}</p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.noPublished}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="multi-app" bind:this={host}>
      <p class="source" data-testid="multi-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={() => rerun()} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        {#if variant === 'cqc3'}<label>{s.response}<select data-testid="multi-response" bind:value={response} onchange={() => playback.interact()}>{#each RESPONSES as r}<option value={r}>{s.responses[r]}</option>{/each}</select></label>{/if}
        <label>{s.gamma}<select data-testid="multi-gamma" bind:value={gamma} onchange={() => playback.interact()}>{#each GAMMAS as g}<option value={g}>{num(g, { dp: 2 })}</option>{/each}</select></label>
        {#if variant === 'envelope'}<label class="slider">{s.theta} {num(thetaDeg)}°<input data-testid="multi-theta" type="range" min="0" max="180" step="5" bind:value={thetaDeg} oninput={() => playback.interact()} /></label>{/if}
        <label>{s.abutment}<select data-testid="multi-abutment" value={abutment} onchange={e => { abutment = Number(e.currentTarget.value); void rerun(abutment); }}>{#each ABUTMENTS as a}<option value={a}>{num(a / 1000)} MN/m</option>{/each}</select></label>
        <label>{s.mode}<select bind:value={mode} onchange={() => playback.interact()}>{#each run.omega as _, m}<option value={m}>{m + 1}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      {#if variant === 'cqc3'}
        <Chart testid="multi-curve" xLabel={s.thetaAxis} yLabel={s.responses[response]} series={[
          { points: curve, label: s.cqc3Series, tone: 'accent' },
          { points: flat(rules.srss), label: s.srss, tone: 'muted', dashed: true },
          { points: flat(rules.p30), label: s.p30, tone: 'good', dashed: true },
          { points: flat(rules.p40), label: s.p40, tone: 'warn', dashed: true },
        ]} />
        <p data-testid="multi-critical">{s.critical}: {num(critical * 180 / Math.PI, { dp: 1 })}° · {s.atCritical}: {num(cqc3(t, critical, gamma), { sig: 4 })} · {s.srss}: {num(rules.srss, { sig: 4 })}</p>
      {:else}
        <Chart testid="multi-ellipse" equal xLabel={s.My} yLabel={s.Mz} series={[
          { points: ellipse(X), label: s.ellipseSeries, tone: 'accent' },
          { points: box(Math.sqrt(X[0][0]), Math.sqrt(X[1][1])), label: s.box, tone: 'muted', dashed: true },
          { points: box(outer[0], outer[1]), label: s.allOrientations, tone: 'warn', dashed: true },
        ]} />
      {/if}
      <p class="note">{s.frequencies}: {run.period.map(T => num(T, { dp: 3 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .multi-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
</style>
