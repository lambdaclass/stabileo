<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import { Playback } from '../shell/playback.svelte';
  import { valueRange } from '../spectra/range';
  import { num } from '../shell/format';
  import { analyse, benchmark, DAMPING, ECCENTRICITIES, KINDS, paperTable, projection, recompute, STOREYS, type Kind, type Modal } from './benchmark';
  import replay from '../../../../../research/benchmarks/der-kiureghian-1981/results/stabileo_results.json';
  import validation from '../../../../../research/benchmarks/der-kiureghian-1981/VALIDATION.json';
  import published from '../../../../../research/benchmarks/der-kiureghian-1981/reference-results/published_comparison.json';
  import { dkLocale, dkStrings } from './strings';

  const s = $derived(dkStrings());
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const checks = validation.checks;
  const comparison = published.checks;
  const comparisonNames = $derived(Object.fromEntries(comparison.map(r => {
    if (r.id.startsWith('f')) return [r.id, `${s.frequency} ${r.id.slice(1)}`];
    const [kind, level, eq] = r.id.split('-') as [Kind, string, 'eq26' | 'eq28' | 'eq31' | 'eq33'];
    return [r.id, `${s.kinds[kind]} · ${s.level} ${level} · ${s[eq]}`];
  })));
  const largest = $derived(num(Math.max(...checks.map(c => c.observed)), { sig: 2 }));
  const replayModal = replay.modal as unknown as Modal;
  let modal = $state<Modal>(replayModal);
  let source = $state<'replay' | 'live'>('replay');
  let e = $state(benchmark.paper.eccentricity);
  let resultE = $state(benchmark.paper.eccentricity);
  let xi = $state(benchmark.paper.xi);
  let kind = $state<Kind>('displacement');
  let busy = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let request = 0;
  const playback = new Playback(80);
  const analysis = $derived(analyse(modal, xi));
  const view = $derived(projection(modal, analysis, resultE, 20 * playback.shown / 30));
  const paperRoof = paperTable.responses.displacement.rows[0];
  const replayAnalysis = analyse(replayModal);

  async function run(next = e) {
    const id = ++request;
    playback.pause();
    busy = true;
    failed = false;
    try {
      const result = await recompute(next);
      if (id !== request) return;
      modal = result;
      resultE = next;
      source = 'live';
      playback.seek(30);
    } catch {
      if (id === request) { e = resultE; failed = true; }
    } finally {
      if (id === request) busy = false;
    }
  }
  function stop() {
    request += 1;
    busy = false;
    e = resultE;
    playback.pause();
  }
  function restart() {
    stop();
    modal = replayModal;
    e = benchmark.paper.eccentricity;
    resultE = e;
    xi = benchmark.paper.xi;
    source = 'replay';
    failed = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playback.seek(30); return; }
    playback.seek(0);
    playback.play();
  }
  function setParams(p: Record<string, unknown>) {
    if (p.xi !== undefined && DAMPING.includes(Number(p.xi))) { xi = Number(p.xi); playback.interact(); }
    if (p.e !== undefined && ECCENTRICITIES.includes(Number(p.e))) { e = Number(p.e); void run(e); }
  }
  const actions = { goToStep: (step: number) => playback.seek(step), setParams, showTab: () => host.scrollIntoView({ behavior: 'smooth' }) };
  onMount(() => {
    playback.setCount(31);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    observer.observe(host);
    return () => { request += 1; observer.disconnect(); playback.dispose(); };
  });
  const pct = (v: number) => new Intl.NumberFormat(dkLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v);
  const metres = (v: number) => `${num(v, { dp: 2 })} m`;
</script>

<ExperimentShell paperId="der-kiureghian-1981" name={s.title} lead={s.lead} {actions} locale={dkLocale()} citationRelation={s.citation}
  referenceLabel={s.referenceLabel} publishedLabel={s.publishedLabel}
  verification={{ reference: { kind: 'checks', passed: checks.filter(c => c.passed).length, total: checks.length, href: '#checks' }, published: { kind: 'checks', passed: comparison.filter(c => c.passed).length, total: comparison.length, href: '#comparison' } }}
  {comparison} {comparisonNames}
  sourcePath="research/benchmarks/der-kiureghian-1981"
>
  {#snippet article()}
    <h2>{s.ideaHeading}</h2><p>{s.idea}</p>
    <h2>{s.modelHeading}</h2><p>{s.model}</p>
    <h2>{s.inputHeading}</h2><p>{s.input}</p>
    <h2>{s.equationsHeading}</h2><p>{s.equations}</p>
    <h2>{s.resultHeading}</h2>
    <p>{fill(s.result, { u31: num(replayAnalysis.responses.displacement[STOREYS - 1].eq31, { dp: 2 }), p31: num(paperRoof[0] * paperRoof[2], { dp: 2 }) })}</p>
    <h2>{s.tryHeading}</h2>
    <p>{s.try}</p>
    <p><ExperimentLink params={{ e: 0 }}>{s.tryCentred}</ExperimentLink> · <ExperimentLink params={{ e: 1.2 }}>{s.tryFar}</ExperimentLink> · <ExperimentLink params={{ xi: 0.1 }}>{s.tryDamping}</ExperimentLink></p>
    <h2 id="checks">{s.checksHeading}</h2>
    <p>{fill(s.checks, { n: String(checks.length), max: largest })}</p>
    <p>{s.comparisonIntro}</p>
    <p>{s.failures}</p>
    <h2>{s.scopeHeading}</h2>
    <ul>{#each s.limitations as item}<li>{item}</li>{/each}</ul>
  {/snippet}
  {#snippet app()}
    <div class="dk-app" bind:this={host}>
      <p class="source" data-testid="dk-source" role="status" aria-live="polite">{s[source]}</p>
      <div class="controls">
        <button onclick={() => run()} disabled={busy}>{busy ? s.running : s.run}</button>
        <button onclick={stop}>{s.stop}</button><button onclick={restart}>{s.restart}</button>
        <label>{s.eccentricity}<select data-testid="dk-e" value={e} onchange={ev => { e = Number(ev.currentTarget.value); playback.interact(); void run(e); }}>{#each ECCENTRICITIES as v}<option value={v}>{metres(v)}</option>{/each}</select></label>
        <label>{s.damping}<select data-testid="dk-xi" value={xi} onchange={ev => { xi = Number(ev.currentTarget.value); playback.interact(); }}>{#each DAMPING as v}<option value={v}>{pct(v)}</option>{/each}</select></label>
      </div>
      {#if failed}<p role="alert">{s.error}</p>{/if}
      <StabileoViewer plane="elevation" {...view} range={valueRange(view.values)} cellSize={2} title={s.viewer} unit="cm" deformScale={1} height="18rem" editorButton={false} showMesh={false} oninteract={() => playback.interact()} />
      <label class="slider">{s.step}<input type="range" min="0" max="30" value={playback.shown} oninput={ev => playback.seek(Number(ev.currentTarget.value))} /></label>
      <p class="note">{s.viewNote}</p>
      <label>{s.response}<select data-testid="dk-kind" bind:value={kind} onchange={() => playback.interact()}>{#each KINDS as k}<option value={k}>{s.kinds[k]}</option>{/each}</select></label>
      <div class="scroll">
        <table data-testid="dk-results">
          <thead><tr><th scope="col">{s.level}</th><th scope="col">{s.eq28}</th><th scope="col">{s.eq31}</th><th scope="col">{s.eq33}</th><th scope="col">{s.ratio}</th></tr></thead>
          <tbody>
            {#each Array.from({ length: STOREYS }, (_, i) => STOREYS - 1 - i) as storey}
              {@const c = analysis.responses[kind][storey]}
              <tr><th scope="row">{storey + 1}</th><td>{num(c.eq28, { sig: 4 })}</td><td data-testid={`dk-cqc-${storey + 1}`}>{num(c.eq31, { sig: 4 })}</td><td>{num(c.eq33, { sig: 4 })}</td><td>{num(c.eq31 / c.eq33, { dp: 3 })}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <h2>{s.frequenciesHeading}</h2>
      <div class="scroll">
        <table data-testid="dk-frequencies">
          <thead><tr><th scope="col">{s.mode}</th><th scope="col">{s.paper}</th><th scope="col">{s.stabileo}</th></tr></thead>
          <tbody>{#each modal.modes as mode, i}<tr><th scope="row">{i + 1}</th><td>{resultE === benchmark.paper.eccentricity ? num(paperTable.figure6.frequenciesHz[i], { dp: 2 }) : '—'}</td><td>{num(mode.frequency, { dp: 3 })}</td></tr>{/each}</tbody>
        </table>
      </div>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .dk-app { max-height: 100%; overflow: auto; padding: .5rem; border: 1px solid var(--hair); border-radius: .5rem; display: grid; gap: .5rem; }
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
