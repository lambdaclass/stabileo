<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { calladineStrings } from './strings';
  import { count, editorModel, EQUILIBRIUM, precomputed, prism, project, solve, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/calladine-1978/VALIDATION.json';

  const t = $derived(calladineStrings());
  const shared = $derived(rs());

  let twist = $state(EQUILIBRIUM);
  let solved = $state.raw<Solved | null>(null);
  let busy = $state(false);
  let exportFailed = $state(false);
  let phase = $state(0.25);
  let host: HTMLDivElement;
  let run = 0;

  const p = $derived(prism(twist));
  const c = $derived(count(p));
  const xy = $derived(p.nodes.flatMap((node) => project(node)));
  const cells = $derived(p.bars.flatMap(([i, j]) => [i, j]));
  const mode = $derived(c.m > 0 && c.mechanism ? c.mechanism : null);
  const projectVector = (u: number[], scale: number) => p.nodes.flatMap((_, n) => {
    const [a, b] = project([u[3 * n] * scale, u[3 * n + 1] * scale, u[3 * n + 2] * scale]);
    return [a, b];
  });
  const displacement = $derived.by(() => {
    if (mode) {
      const peak = Math.max(...mode.map(Math.abs), 1e-12);
      return projectVector(mode, (0.25 * Math.sin(2 * Math.PI * phase)) / peak);
    }
    const r = solved;
    if (r?.ok && r.u.length === 3 * p.nodes.length) {
      const peak = Math.max(...r.u.map(Math.abs), 1e-12);
      return projectVector(r.u, 0.12 / peak);
    }
    return null;
  });
  const values = $derived.by(() => {
    if (c.selfStress) return c.selfStress;
    const r = solved;
    return r?.ok && r.axial.length === p.bars.length ? r.axial : null;
  });
  const peak = $derived(values ? Math.max(...values.map(Math.abs), 1e-9) : 1);
  const verdict = $derived(c.m > 0 ? t.verdictMechanism : t.verdictStiff);
  const engineLine = $derived(solved === null ? '' : solved.ok ? t.engineSolved : t.engineRefused);
  const sweep = precomputed.sweep as { twist: number; displacement: number }[];
  const series = $derived([
    { name: t.sweepName, color: 'var(--rs-plot-ours)', markers: true, points: sweep.flatMap((s, i) => [...(i && sweep[i - 1].twist < EQUILIBRIUM && s.twist > EQUILIBRIUM ? [[EQUILIBRIUM, NaN] as [number, number]] : []), [s.twist, 1000 * s.displacement] as [number, number]]) },
  ]);
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    solved = null;
    const result = await solve($state.snapshot(p));
    if (id !== run) return;
    solved = result;
    busy = false;
  }

  function setTwist(v: number) {
    twist = Math.min(180, Math.max(120, Math.round(v * 2) / 2));
    recompute();
  }

  function setParams(q: Record<string, number | string | boolean>) {
    if (typeof q.twist === 'number') setTwist(q.twist);
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel($state.snapshot(p), `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    void holdPrerender(recompute());
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    if (host) observer.observe(host);
    const tick = (now: number) => {
      if (visible && mode) phase = (phase + ((now - last) / 1000) * 0.6) % 1;
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  });
</script>

<ExperimentShell paperId="calladine-1978" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/calladine-1978"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ twist: EQUILIBRIUM }}>{t.goEquilibrium}</ExperimentLink> · <ExperimentLink params={{ twist: 140 }}>{t.goNearby}</ExperimentLink></p>
    <h2>{t.prestressTitle}</h2><p>{t.prestressText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="calladine" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{busy ? shared.liveSource : `${shared.liveSource} · ${verdict}`}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={2} values={values ?? p.bars.map(() => 0)} displayMode={values ? 'field' : 'geometry'} {displacement} deformScale={1}
        perCell={true} range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={4}
        title={c.selfStress ? t.selfStress : t.axial} unit={c.selfStress ? '' : 'kN'}
        view={[-1.45, -0.85, 1.45, 1.55]} height="clamp(13rem, 32dvh, 18rem)" ariaLabel={t.alt} />
      <section>
        <label class="slider"><span>{t.twist}: <strong data-testid="twist">{num(twist, { dp: 1 })}°</strong></span>
          <input type="range" min="120" max="180" step="0.5" value={twist} oninput={(e) => setTwist(+(e.currentTarget as HTMLInputElement).value)} aria-label={t.twist} /></label>
        <div class="jump">
          <button onclick={() => setTwist(EQUILIBRIUM)} disabled={twist === EQUILIBRIUM}>{t.goEquilibrium}</button>
          <button onclick={() => setTwist(140)} disabled={twist === 140}>{t.goNearby}</button>
        </div>
      </section>
      <section>
        <h3>{t.countTitle}</h3>
        <dl class="count" data-testid="count">
          <dt>{t.joints}</dt><dd>{c.joints}</dd>
          <dt>{t.bars}</dt><dd>{c.bars}</dd>
          <dt>{t.dof}</dt><dd>{c.dof}</dd>
          <dt>{t.rank}</dt><dd>{c.rank}</dd>
          <dt>{t.selfStresses}</dt><dd>{c.s}</dd>
          <dt>{t.mechanisms}</dt><dd>{c.m}</dd>
          <dt>{t.engineMechanisms}</dt><dd data-testid="engine-mechanisms">{solved && Number.isFinite(solved.engineMechanisms) ? solved.engineMechanisms : '…'}</dd>
        </dl>
        <p class="verdict" data-testid="verdict">{verdict}</p>
        <p class="hint" data-testid="engine">{engineLine}</p>
        {#if solved?.ok}<p class="hint">{t.twistDisplacement}: <strong data-testid="rotation">{num(1000 * solved.twist, { sig: 3 })} mm</strong></p>{/if}
      </section>
      <section>
        <h3>{t.sweepTitle}</h3>
        <p class="hint">{t.sweepHint}</p>
        <LineChart {series} xLabel={t.twistAxis} yLabel={t.displacementAxis} height={200} log marker={twist} xFrom={120} />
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
  .calladine { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .slider { display: grid; gap: 0.3rem; }
  .slider input { width: 100%; min-height: 44px; }
  .jump { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.4rem; }
  .count { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.25rem 1rem; margin: 0; }
  .count dt { color: var(--fg-2); font-size: 0.8rem; }
  .count dd { margin: 0 0 0.3rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .verdict { font-weight: 600; margin: 0.4rem 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
