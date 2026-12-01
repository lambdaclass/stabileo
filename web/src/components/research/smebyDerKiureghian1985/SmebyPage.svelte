<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import Chart from '../spectra/Chart.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { frame, valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { ABUTMENTS, eq22, eq23, eq24, eq25, faultH, GAMMAS, NUS, projection, recompute, responseTerms, RESPONSES, srssTerms, type Response, type Run } from './benchmark';
  import replay from '../../../../../research/benchmarks/menun-der-kiureghian-1998/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/smeby-der-kiureghian-1985/VALIDATION.json';
  import { smebyLocale, smebyStrings } from './strings';

  const s = $derived(smebyStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayRun = replay as unknown as Run;
  let run = $state<Run>(replayRun);
  let source = $state<'replay' | 'live'>('replay');
  let response = $state<Response>('Mz');
  let gamma = $state(0.5);
  let nu = $state(0);
  let abutment = $state(2e5);
  let mode = $state(0);
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const rad = (d: number) => d * Math.PI / 180;
  const deg = (r: number) => num(r * 180 / Math.PI, { dp: 1 });
  const pct = (v: number) => `${num(100 * v, { dp: 1 })} %`;
  const t = $derived(responseTerms(run, response));
  const critical = $derived(eq23(t));
  const wilson = $derived(eq24(t, gamma));
  const atCritical = $derived(eq22(t, critical, gamma));
  const faultValue = $derived(eq25(t, gamma, ...faultH(rad(nu))));
  const tones = ['warn', 'accent', 'good', 'muted'] as const;
  const curves = $derived(GAMMAS.map((g, k) => ({ points: Array.from({ length: 91 }, (_, j) => [2 * j, eq22(t, rad(2 * j), g)] as [number, number]), label: `γ = ${num(g, { dp: 2 })}`, tone: tones[k], dashed: g !== gamma })));
  const flat = (v: number) => [[0, v], [180, v]] as [number, number][];
  const srssCurve = $derived.by(() => {
    const q = srssTerms(run, response);
    return Array.from({ length: 21 }, (_, k) => [k / 20, 100 * (eq22(q, 0, k / 20) / eq22(t, 0, k / 20) - 1)] as [number, number]);
  });
  const rows = $derived([
    { key: 'zero', angle: 0, value: eq22(t, 0, gamma) },
    { key: 'critical', angle: critical, value: atCritical },
    { key: 'wilson', angle: wilson, value: eq22(t, wilson, gamma) },
    { key: 'uniform', angle: null, value: eq25(t, gamma, 0.5, 0) },
    { key: 'fault', angle: null, value: faultValue },
    { key: 'srss', angle: 0, value: eq22(srssTerms(run, response), 0, gamma) },
  ] as const);
  const view = $derived(projection(run, mode, playback.shown / 30));
  const camera = frame(untrack(() => view.xy), [12, 12], typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches);
  const summary = (() => {
    const tz = responseTerms(replayRun, 'Mz');
    const wb = eq24(tz, 0.5);
    return {
      crit: deg(eq23(tz)), wb: deg(wb), wbLoss: pct(1 - eq22(tz, wb, 0.5) / eq22(tz, eq23(tz), 0.5)),
      srss: pct(1 - eq22(srssTerms(replayRun, 'Mz'), 0, 1) / eq22(tz, 0, 1)),
    };
  })();

  async function rerun(next = abutment) {
    const id = ++request;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(next);
      if (id !== request) return;
      run = result;
      abutment = next;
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
    response = 'Mz'; gamma = 0.5; nu = 0; abutment = 2e5; mode = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    playback.interact();
    if (typeof p.gamma === 'number' && GAMMAS.includes(p.gamma)) gamma = p.gamma;
    if (typeof p.response === 'string' && (RESPONSES as string[]).includes(p.response)) response = p.response as Response;
    if (typeof p.nu === 'number' && NUS.includes(p.nu)) nu = p.nu;
    if (typeof p.abutment === 'number' && ABUTMENTS.includes(p.abutment)) void rerun(p.abutment);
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

<ExperimentShell paperId="smeby-der-kiureghian-1985" name={s.title} lead={s.lead} {actions} locale={smebyLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'none', why: s.noPublished } }}
  sourcePath="research/benchmarks/smeby-der-kiureghian-1985"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.resultHeading}</h2><p>{fill(s.result, summary)}</p>
    <h2>{s.tryHeading}</h2><p>{s.try}</p>
    <p><ExperimentLink params={{ gamma: 0.25 }}>{s.tryWeak}</ExperimentLink> · <ExperimentLink params={{ response: 'My' }}>{s.tryMy}</ExperimentLink> · <ExperimentLink params={{ nu: 90 }}>{s.tryFault}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.noPublished}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="smeby-app" bind:this={host}>
      <p class="source" data-testid="smeby-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={() => rerun()} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
      </div>
      <div class="controls">
        <label>{s.response}<select data-testid="smeby-response" bind:value={response} onchange={() => playback.interact()}>{#each RESPONSES as r}<option value={r}>{s.responses[r]}</option>{/each}</select></label>
        <label>{s.gamma}<select data-testid="smeby-gamma" bind:value={gamma} onchange={() => playback.interact()}>{#each GAMMAS as g}<option value={g}>{num(g, { dp: 2 })}</option>{/each}</select></label>
        <label>{s.nu}<select data-testid="smeby-nu" bind:value={nu} onchange={() => playback.interact()}>{#each NUS as n}<option value={n}>{num(n)}°</option>{/each}</select></label>
        <label>{s.abutment}<select data-testid="smeby-abutment" value={abutment} onchange={e => void rerun(Number(e.currentTarget.value))}>{#each ABUTMENTS as a}<option value={a}>{num(a / 1000)} MN/m</option>{/each}</select></label>
        <label>{s.mode}<select bind:value={mode} onchange={() => playback.interact()}>{#each run.omega as _, m}<option value={m}>{m + 1}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} view={camera} cellSize={2} title={s.viewer} unit="" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <Chart testid="smeby-angle" xLabel={s.angleAxis} yLabel={s.responses[response]} series={[
        ...curves,
        { points: flat(rows[3].value), label: s.uniformSeries, tone: 'muted', dashed: true },
        { points: flat(faultValue), label: s.faultSeries, tone: 'good', dashed: true },
      ]} />
      <h2>{s.tableHeading}</h2>
      <div class="scroll">
        <table data-testid="smeby-table">
          <thead><tr><th scope="col">{s.rule}</th><th scope="col">{s.angle}</th><th scope="col">{s.value}</th><th scope="col">{s.ratio}</th></tr></thead>
          <tbody>{#each rows as r}<tr><th scope="row">{s.rows[r.key]}</th><td>{r.angle === null ? '—' : `${deg(r.angle)}°`}</td><td data-testid={`smeby-${r.key}`}>{num(r.value, { sig: 4 })}</td><td>{pct(r.value / atCritical - 1)}</td></tr>{/each}</tbody>
        </table>
      </div>
      <h2>{s.srssHeading}</h2>
      <Chart testid="smeby-srss" xLabel={s.gammaAxis} yLabel={s.errorAxis} series={[{ points: srssCurve, label: s.responses[response], tone: 'warn' }]} />
      <p class="note">{s.frequencies}: {run.period.map(T => num(T, { dp: 3 })).join(' · ')}</p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .smeby-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .controls button, select { min-height: 44px; min-width: 44px; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .slider input { flex: 1; min-height: 44px; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: .2rem .5rem; text-align: right; }
  tbody th { text-align: left; font-weight: normal; }
  .note, .source { font-size: max(12px, .8rem); color: var(--fg-2); margin: 0; }
  h2 { font-size: 1rem; margin: .5rem 0 0; }
</style>
