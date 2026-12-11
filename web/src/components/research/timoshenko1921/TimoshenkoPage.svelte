<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { timoshenkoStrings } from './strings';
  import { benchmark, closedForm, editorHash, normalised, precomputed, solve, variantOf, type Mode, type Options, type Variant } from './case';
  import validation from '../../../../../research/benchmarks/timoshenko-1921/VALIDATION.json';

  const t = $derived(timoshenkoStrings());
  const shared = $derived(rs());
  const replayOptions: Options = { slenderness: precomputed.slenderness, elements: precomputed.elements, shear: true, rotary: true };

  let options = $state<Options>({ ...replayOptions });
  let modes = $state.raw<Mode[]>(precomputed.modes);
  let computed = $state.raw<Options>({ ...replayOptions });
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let modeKey = $state('0');
  const mode = $derived(Number(modeKey));
  let playing = $state(true);
  let auto = $state(true);
  let phase = $state(0.75);
  let visible = true;
  let reduced = false;
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let run = 0;

  const variant = $derived(variantOf(computed));
  const exact = $derived(closedForm(computed.slenderness));
  const xy = $derived(Array.from({ length: computed.elements + 1 }, (_, i) => [(i * benchmark.beam.length) / computed.elements, 0]).flat());
  const cells = $derived(Array.from({ length: computed.elements }, (_, i) => [i, i + 1]).flat());
  const shape = $derived(normalised(modes[mode]?.uz ?? []));
  const amplitude = $derived(0.12 * benchmark.beam.length * Math.sin(2 * Math.PI * phase));
  const displacement = $derived(shape.flatMap((v) => [0, amplitude * v]));
  const values = $derived(shape.map((v) => Math.abs(v)));
  const rows = $derived(modes.map((m, i) => ({ n: i + 1, euler: exact.euler[i], reference: exact[variant][i], ours: m.frequency, diff: (100 * (m.frequency - exact[variant][i])) / exact[variant][i] })));
  const sweep = Array.from({ length: 38 }, (_, i) => 3 + i);
  const series = $derived.by(() => {
    const ratio = (key: Variant) => sweep.map((s) => { const f = closedForm(s); return [s, f[key][mode] / f.euler[mode]] as [number, number]; });
    return [
      { name: t.variants.timoshenko, color: 'var(--rs-plot-ref)', points: ratio('timoshenko') },
      { name: t.variants.shear, color: 'var(--rs-plot-variant)', dashed: true, points: ratio('shear') },
      { name: t.variants.rotary, color: 'var(--rs-plot-run)', dashed: true, points: ratio('rotary') },
      { name: shared.benchmark.stabileo, color: 'var(--rs-plot-ours)', markers: true, points: [[computed.slenderness, modes[mode].frequency / exact.euler[mode]]] as [number, number][] },
    ];
  });
  const sourceText = $derived(busy ? shared.liveSource : source === 'replay' ? `${shared.replaySource} · ${t.replayNote}` : shared.liveSource);
  const passed = validation.checks.filter((c) => c.passed).length;
  const fmt = (v: number) => num(v, { dp: v >= 100 ? 1 : 2 });

  function interact() {
    auto = false;
  }

  async function recompute() {
    interact();
    clearTimeout(debounce);
    const id = ++run;
    const snapshot = $state.snapshot(options);
    busy = true;
    failed = false;
    try {
      const result = await solve(snapshot);
      if (id !== run) return;
      modes = result;
      computed = snapshot;
      source = 'live';
    } catch {
      if (id === run) failed = true;
    } finally {
      if (id === run) busy = false;
    }
  }

  function changed() {
    interact();
    clearTimeout(debounce);
    debounce = setTimeout(recompute, 120);
  }

  function restart() {
    interact();
    run++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    options = { ...replayOptions };
    computed = { ...replayOptions };
    modes = precomputed.modes;
    source = 'replay';
    modeKey = '0';
    playing = !reduced;
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.slenderness === 'number' && Number.isFinite(p.slenderness)) options.slenderness = Math.min(40, Math.max(3, Math.round(p.slenderness)));
    if (typeof p.mode === 'number' && p.mode >= 1 && p.mode <= benchmark.modes) modeKey = String(p.mode - 1);
    if (typeof p.shear === 'boolean') options.shear = p.shear;
    if (typeof p.rotary === 'boolean') options.rotary = p.rotary;
    if (typeof p.slenderness === 'number' || typeof p.shear === 'boolean' || typeof p.rotary === 'boolean') recompute(); else interact();
  }

  async function openEditor() {
    interact();
    exportFailed = false;
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    try {
      const hash = await editorHash($state.snapshot(computed), `${shared.notDesign} · ${t.title}`, t.loadCase);
      const url = `${import.meta.env.BASE_URL}app/basic${location.search.includes('e2e=1') ? '?e2e=1' : ''}${hash}`;
      if (popup) popup.location.href = url; else location.href = url;
    } catch {
      popup?.close();
      exportFailed = true;
    }
  }

  onMount(() => {
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) playing = false;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(host);
    let raf = 0;
    let last = performance.now();
    let held = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing && visible) {
        phase = (phase + dt * 0.8) % 1;
        if (auto) {
          held += dt;
          if (held > 3) { held = 0; modeKey = String((mode + 1) % modes.length); }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); clearTimeout(debounce); };
  });
</script>

<ExperimentShell paperId="timoshenko-1921" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/timoshenko-1921"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: (i) => { interact(); modeKey = String(Math.max(0, Math.min(benchmark.modes - 1, i))); }, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <p><ExperimentLink params={{ slenderness: 4 }}>{t.deep}</ExperimentLink> · <ExperimentLink params={{ slenderness: 32 }}>{t.slender}</ExperimentLink> · <ExperimentLink params={{ mode: 5 }}>{t.modeN.replace('{n}', '5')}</ExperimentLink></p>
    <h2>{t.referenceTitle}</h2><p>{t.referenceText}</p>
    <p><ExperimentLink params={{ shear: true, rotary: false }}>{t.variants.shear}</ExperimentLink> · <ExperimentLink params={{ shear: false, rotary: true }}>{t.variants.rotary}</ExperimentLink> · <ExperimentLink params={{ shear: true, rotary: true }}>{t.variants.timoshenko}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="timoshenko" role="group" aria-label={t.title} onpointerdowncapture={interact} onwheelcapture={interact}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <StabileoViewer plane="elevation" editorButton={false} {xy} {cells} cellSize={2} {values} {displacement} deformScale={1}
        range={{ min: 0, max: 1 }} perCell={false} title={t.modeTitle.replace('{n}', String(mode + 1)).replace('{f}', fmt(modes[mode]?.frequency ?? 0))}
        view={[-0.08 * benchmark.beam.length, -0.35 * benchmark.beam.length, 1.38 * benchmark.beam.length, 0.35 * benchmark.beam.length]} lineWidth={4} height="clamp(12rem, 32dvh, 18rem)" ariaLabel={t.alt} />
      <div class="row">
        <button class="icon" onclick={() => { interact(); playing = !playing; }} aria-label={playing ? shared.benchmark.pause : shared.benchmark.play}>{playing ? '❚❚' : '▶'}</button>
        <Segmented label={t.mode} options={modes.map((_, i) => ({ id: String(i), label: String(i + 1) }))} bind:value={modeKey} onchange={interact} />
      </div>
      <section>
        <h3>{t.parameters}</h3>
        <label class="param"><span>{t.slenderness} <strong>{num(options.slenderness, { dp: 0 })}</strong></span>
          <input type="range" min="3" max="40" step="1" bind:value={options.slenderness} oninput={changed} /></label>
        <label class="param"><span>{t.elements} <strong>{options.elements}</strong></span>
          <input type="range" min="10" max="80" step="10" bind:value={options.elements} oninput={changed} /></label>
        <label class="switch"><input type="checkbox" role="switch" bind:checked={options.shear} onchange={changed} /><span>{t.shear}</span></label>
        <label class="switch"><input type="checkbox" role="switch" bind:checked={options.rotary} onchange={changed} /><span>{t.rotary}</span></label>
        <p class="hint">{t.variantHint.replace('{v}', t.variants[variantOf(options)])}</p>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{shared.benchmark.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="results" data-testid="frequencies">
          <thead><tr><th>{t.mode}</th><th>{t.variants.euler}</th><th>{t.variants[variant]}</th><th>{shared.benchmark.stabileo}</th><th>{t.difference}</th></tr></thead>
          <tbody>{#each rows as r (r.n)}<tr class:current={r.n === mode + 1}><td>{r.n}</td><td>{fmt(r.euler)}</td><td>{fmt(r.reference)}</td><td>{fmt(r.ours)}</td><td>{num(r.diff, { dp: 3 })} %</td></tr>{/each}</tbody>
        </table></div>
        <p class="hint">{t.unitsNote}</p>
        <LineChart {series} xLabel={t.slenderness} yLabel={t.ratio.replace('{n}', String(mode + 1))} height={200} marker={computed.slenderness} />
        <p class="hint">{t.chartNote}</p>
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .timoshenko { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .switch { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: 0.85rem; cursor: pointer; }
  .switch input { width: 44px; height: 44px; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .icon { min-width: 44px; min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .results, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .results th, .results td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .results th:first-child, .results td:first-child, .checks td:first-child, .checks th:first-child { text-align: left; white-space: normal; }
  .results tr.current td { font-weight: 600; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
