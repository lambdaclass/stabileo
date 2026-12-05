<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { num, sci } from '../shell/format';
  import { BenchmarkFailure, benchmark, closedForm, DAMPING, difference, impliedRho, projection, recompute, roof, type Results } from './benchmark';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import { roofNodeIds } from './checks';
  import replay from '../../../../../research/benchmarks/cqc-1981/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/cqc-1981/VALIDATION.json';
  import { cqcLocale, cqcStrings } from './strings';

  const s = $derived(cqcStrings());
  const passed = validation.checks.filter(c => c.passed).length;
  const SUPERSCRIPT: Record<string, string> = { '-': '⁻', '−': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const largest = $derived.by(() => {
    const e = sci(Math.max(...validation.checks.map(c => c.observed)), 2, cqcLocale());
    return e.exp ? `${e.mantissa} × 10${[...e.exp].map(c => SUPERSCRIPT[c] ?? c).join('')}` : e.mantissa;
  });
  let results = $state<Results>(replay.results);
  let source = $state<'replay' | 'live'>('replay');
  let rule = $state<'SRSS' | 'CQC'>('CQC');
  let xi = $state(benchmark.xi);
  let resultXi = $state(benchmark.xi);
  const reference = $derived(closedForm(resultXi));
  let busy = $state(false);
  let error = $state<'error' | BenchmarkFailure['label'] | null>(null);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const view = $derived(projection(results[rule], playback.shown / 30));
  const actions = { goToStep: (step: number) => playback.seek(step), setParams: (p: Record<string, unknown>) => { if (DAMPING.includes(Number(p.xi))) setDamping(Number(p.xi)); }, showTab: () => host.scrollIntoView({ behavior: 'smooth' }) };
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const modal = $derived([
    { label: s.f1, reference: reference.frequencies[0], actual: results.modal.modes[0].frequency },
    { label: s.f2, reference: reference.frequencies[1], actual: results.modal.modes[1].frequency },
    { label: s.rho, reference: reference.rho, actual: impliedRho(results) },
  ]);

  function stop() {
    request += 1;
    busy = false;
    xi = resultXi;
    playback.pause();
  }
  function restart() {
    stop();
    results = replay.results;
    xi = benchmark.xi;
    resultXi = benchmark.xi;
    source = 'replay';
    error = null;
    if (reducedMotion()) {
      playback.seek(30);
      return;
    }
    playback.seek(0);
    playback.play();
  }
  async function run() {
    const damping = xi;
    const id = ++request;
    playback.pause();
    busy = true;
    error = null;
    try {
      const next = await recompute(damping);
      if (id !== request) return;
      results = next;
      resultXi = damping;
      source = 'live';
      playback.seek(30);
    } catch (e) {
      if (id === request) { xi = resultXi; error = e instanceof BenchmarkFailure ? e.label : 'error'; }
    } finally {
      if (id === request) busy = false;
    }
  }
  function setDamping(value: number) {
    xi = value;
    playback.interact();
    void run();
  }
  function show(name: 'SRSS' | 'CQC') {
    rule = name;
    playback.seek(30);
    host.scrollIntoView({ block: 'center' });
  }
  onMount(() => {
    playback.setCount(31);
    playback.startAutoplay({ reducedMotion: reducedMotion(), narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request += 1; observer.disconnect(); playback.dispose(); };
  });
</script>

<ExperimentShell paperId="cqc-1981" name={s.title} lead={s.lead} {actions} locale={cqcLocale()} citationRelation={s.citation}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: s.publishedNote } }}
  referenceLabel={s.referenceLabel}
  sourcePath="research/benchmarks/cqc-1981"
>
  {#snippet article()}
    <h2>{s.model}</h2><p>{s.description}</p>
    <h2>{s.method}</h2><p>{s.equations}</p>
    <p>ρ(r, ξ) = 8ξ²(1+r)r³ᐟ² / [(1−r²)² + 4ξ²r(1+r)²], r = ω₂/ω₁.</p>
    <p>{s.rhoSource}</p>
    <p>{s.explanation}</p>
    <p>{s.dampingNote} <ExperimentLink params={{ xi: 0.2 }}>{s.tryDamping}</ExperimentLink></p>
    <p><button onclick={() => show('SRSS')}>{s.rule}: {s.srss}</button> <button onclick={() => show('CQC')}>{s.rule}: {s.cqc}</button></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{s.tolerance.replace('{max}', largest)}</p>
    <h2>{s.scope}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="cqc-app" bind:this={host}>
      <p class="source" data-testid="cqc-source" role="status" aria-live="polite">{s[source]}</p>
      <p>{s.damping} · <span data-testid="cqc-displayed-damping">{new Intl.NumberFormat(cqcLocale(), { style: 'percent' }).format(resultXi)}</span></p>
      <div class="controls">
        <button onclick={run} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
        <label>{s.rule}<select bind:value={rule} onchange={() => playback.interact()}><option value="SRSS">{s.srss}</option><option value="CQC">{s.cqc}</option></select></label>
        <label>{s.damping}<select data-testid="cqc-damping" value={xi} onchange={e => setDamping(Number(e.currentTarget.value))}>{#each DAMPING as value}<option value={value}>{new Intl.NumberFormat(cqcLocale(), { style: 'percent' }).format(value)}</option>{/each}</select></label>
      </div>
      {#if error}<p role="alert">{s.error}{error === 'error' ? '' : ' · ' + s[error]}</p>{/if}
      <StabileoViewer plane="elevation" {...view} cellSize={2} range={{ min: 0, max: 12 }} title={s.viewer} unit="mm" deformScale={40} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={e => playback.seek(Number(e.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <h2>{s.comparison}</h2>
      <table data-testid="cqc-results"><thead><tr><th scope="col">{s.rule}</th><th scope="col">{s.reference}</th><th scope="col">{s.result}</th><th scope="col">{s.delta}</th></tr></thead>
        <tbody>{#each ['SRSS', 'CQC'] as name}{@const key = name as 'SRSS' | 'CQC'}<tr><th scope="row">{key}</th><td>{num(reference[key], { dp: 6 })}</td><td data-testid={'result-' + key}>{num(results[key].baseShear, { dp: 6 })}</td><td>{num(difference(results[key].baseShear, reference[key]), { dp: 8 })}</td></tr>{/each}</tbody>
      </table>
      <h2>{s.roofHeading}</h2>
      <table data-testid="cqc-roof"><thead><tr><th scope="col">{s.node}</th><th scope="col">{s.rule}</th><th scope="col">{s.reference}</th><th scope="col">{s.result}</th></tr></thead>
        <tbody>{#each roofNodeIds as nodeId, i}{#each ['SRSS', 'CQC'] as name}{@const key = name as 'SRSS' | 'CQC'}<tr><th scope="row">{nodeId}</th><td>{key}</td><td>{num(1000 * reference[key === 'SRSS' ? 'roofSRSS' : 'roofCQC'][i], { dp: 6 })}</td><td data-testid={`roof-${nodeId}-${key}`}>{num(1000 * roof(results[key])[i], { dp: 6 })}</td></tr>{/each}{/each}</tbody>
      </table>
      <h2>{s.modalHeading}</h2>
      <table data-testid="cqc-modal"><thead><tr><th scope="col">{s.quantity}</th><th scope="col">{s.reference}</th><th scope="col">{s.result}</th></tr></thead>
        <tbody>{#each modal as row, i}<tr><th scope="row">{row.label}</th><td>{num(row.reference, { dp: 9 })}</td><td data-testid={'modal-' + i}>{num(row.actual, { dp: 9 })}</td></tr>{/each}</tbody>
      </table>
      <p class="note">{s.impliedNote}</p>
      <p>{s.deficit}: <span data-testid="cqc-deficit">{num(difference(results.SRSS.baseShear, results.CQC.baseShear), { dp: 2 })}</span></p>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .cqc-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  button, select { min-height: 44px; padding: .4rem .6rem; background: var(--lp-ground); color: var(--fg); border: 1px solid var(--hair); border-radius: 4px; }
  label { display: flex; align-items: center; gap: .5rem; }
  .slider { display: block; }
  input { width: 100%; min-height: 44px; }
  .note, .source { font-size: .85rem; }
  table { border-collapse: collapse; width: 100%; font-size: clamp(.75rem, 1.8vw, .9rem); font-variant-numeric: tabular-nums; }
  td, th { padding: .45rem .15rem; text-align: right; border-bottom: 1px solid var(--hair); }
  td { white-space: nowrap; }
  th { hyphens: auto; }
  th:first-child { text-align: left; }
  h2 { font-size: 1.1rem; }
  p { overflow-wrap: anywhere; }
</style>
