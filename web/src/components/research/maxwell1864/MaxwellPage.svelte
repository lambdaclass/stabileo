<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { maxwellStrings } from './strings';
  import { count, editorModel, frameOf, FRAMES, solve, type FrameId, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/maxwell-1864/VALIDATION.json';

  const t = $derived(maxwellStrings());
  const shared = $derived(rs());

  let frameId = $state<FrameId>('pratt');
  let frameKey = $state<string>('pratt');
  let removed = $state<number[]>([]);
  let showStress = $state(false);
  let solved = $state.raw<Solved | null>(null);
  let busy = $state(false);
  let exportFailed = $state(false);
  let phase = $state(0.25);
  let host: HTMLDivElement;
  let run = 0;

  const frame = $derived(frameOf(frameId, removed));
  const all = $derived(frameOf(frameId));
  const c = $derived(count(frame));
  const xy = $derived(frame.nodes.flat());
  const cells = $derived(frame.bars.flat());
  const span = $derived(Math.max(...frame.nodes.map((p) => p[0])) - Math.min(...frame.nodes.map((p) => p[0])) || 1);
  const view = $derived.by(() => {
    const xs = all.nodes.map((p) => p[0]), ys = all.nodes.map((p) => p[1]);
    const pad = 0.06 * span;
    return [Math.min(...xs) - pad, Math.min(...ys) - pad - 0.12 * span, Math.max(...xs) + pad, Math.max(...ys) + pad + 0.12 * span];
  });
  const mode = $derived(c.m > 0 && c.mechanism ? c.mechanism : null);
  const modePeak = $derived(mode ? Math.max(...mode.map(Math.abs), 1e-12) : 1);
  const displacement = $derived.by(() => {
    if (showStress && c.selfStress) return null;
    if (mode) return mode.map((v) => (0.12 * span * Math.sin(2 * Math.PI * phase) * v) / modePeak);
    const r = solved;
    if (r?.ok && r.ux.length === frame.nodes.length) {
      const peak = Math.max(...r.uy.map(Math.abs), ...r.ux.map(Math.abs), 1e-12);
      return r.ux.flatMap((ux, k) => [(0.06 * span * ux) / peak, (0.06 * span * r.uy[k]) / peak]);
    }
    return null;
  });
  const values = $derived(showStress && c.selfStress ? c.selfStress : solved?.ok && solved.axial.length === frame.bars.length ? solved.axial : null);
  const peak = $derived(values ? Math.max(...values.map(Math.abs), 1e-9) : 1);
  const verdict = $derived(c.m > 0 ? (c.s > 0 ? t.verdicts.both : t.verdicts.mechanism) : c.s > 0 ? t.verdicts.redundant : t.verdicts.determinate);
  const passed = validation.checks.filter((x) => x.passed).length;

  async function recompute() {
    const id = ++run;
    busy = true;
    solved = null;
    const result = await solve($state.snapshot(frame));
    if (id !== run) return;
    solved = result;
    busy = false;
  }

  function pick(id: FrameId) {
    frameId = id;
    frameKey = id;
    removed = [];
    showStress = false;
    recompute();
  }

  function toggle(k: number) {
    removed = removed.includes(k) ? removed.filter((x) => x !== k) : [...removed, k];
    recompute();
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.frame === 'string' && (FRAMES as string[]).includes(p.frame)) pick(p.frame as FrameId);
    if (typeof p.stress === 'boolean') showStress = p.stress;
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel($state.snapshot(frame), `${shared.notDesign} · ${t.frames[frameId]}`, t.loadCase));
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
    observer.observe(host);
    const tick = (now: number) => {
      if (visible && mode) phase = (phase + ((now - last) / 1000) * 0.6) % 1;
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  });
</script>

<ExperimentShell paperId="maxwell-1864" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/maxwell-1864"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText}</p>
    <p>{#each FRAMES as id, i (id)}{#if i}{' · '}{/if}<ExperimentLink params={{ frame: id }}>{t.frames[id]}</ExperimentLink>{/each}</p>
    <h2>{t.exceptionTitle}</h2><p>{t.exceptionText} <ExperimentLink params={{ frame: 'collinear' }}>{t.frames.collinear}</ExperimentLink> · <ExperimentLink params={{ frame: 'crossed', stress: true }}>{t.showStress}</ExperimentLink></p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="maxwell" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{busy ? shared.liveSource : `${shared.liveSource} · ${verdict}`}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={2} values={values ?? frame.bars.map(() => 0)} displayMode={values ? 'field' : 'geometry'} {displacement} deformScale={1}
        perCell={true} range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={4}
        title={showStress && c.selfStress ? t.selfStress : mode ? t.mechanismTitle : t.axial} unit={(showStress && c.selfStress) || mode ? '' : 'kN'}
        {view} height="clamp(12rem, 30dvh, 17rem)" ariaLabel={t.alt} />
      <div class="frames">
        <Segmented label={t.frame} options={FRAMES.map((id) => ({ id, label: t.frames[id] }))} bind:value={frameKey} onchange={() => pick(frameKey as FrameId)} />
      </div>
      <section>
        <h3>{t.countTitle}</h3>
        <dl class="count" data-testid="count">
          <dt>{t.joints}</dt><dd>{c.joints}</dd>
          <dt>{t.bars}</dt><dd>{c.bars}</dd>
          <dt>{t.dof}</dt><dd>{c.dof}</dd>
          <dt>{t.maxwell}</dt><dd>{c.dof - c.bars}</dd>
          <dt>{t.rank}</dt><dd>{c.rank}</dd>
          <dt>{t.selfStresses}</dt><dd>{c.s}</dd>
          <dt>{t.mechanisms}</dt><dd>{c.m}</dd>
        </dl>
        <p class="verdict" data-testid="verdict">{verdict}</p>
        <p class="hint">{solved ? (solved.ok ? t.solvedNote : t.refused) : ''}</p>
        {#if c.selfStress}<label class="switch"><input type="checkbox" role="switch" bind:checked={showStress} /><span>{t.showStress}</span></label>{/if}
      </section>
      <section>
        <h3>{t.barsTitle}</h3>
        <p class="hint">{t.barsHint}</p>
        <div class="bars">
          {#each all.bars as [i, j], k (k)}
            <button aria-pressed={!removed.includes(k)} onclick={() => toggle(k)} title={t.toggle}>{i + 1}–{j + 1}</button>
          {/each}
        </div>
        {#if removed.length}<button onclick={() => { removed = []; recompute(); }}>{t.restore}</button>{/if}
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
  .maxwell { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .frames, .bars { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0; }
  .frames button[aria-checked='true'], .bars button[aria-pressed='true'] { border-color: var(--fg); font-weight: 600; }
  .bars button[aria-pressed='false'] { text-decoration: line-through; opacity: 0.6; }
  .bars button { min-width: 44px; min-height: 44px; font-variant-numeric: tabular-nums; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .count { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.25rem 1rem; margin: 0; }
  .count dt { color: var(--fg-2); font-size: 0.8rem; }
  .count dd { margin: 0 0 0.3rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .verdict { font-weight: 600; margin: 0.4rem 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .switch { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: 0.85rem; cursor: pointer; }
  .switch input { width: 44px; height: 44px; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
