<script lang="ts">
  import { onMount } from 'svelte';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import { num } from '../shell/format';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { zheng2014Strings } from './strings';
  import { BLOCKS, editorModel, KINDS, lattice, prefactorLimit, project, RADII, relativeDensity, solve, sweep, type Kind, type Solved } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/zheng-2014/VALIDATION.json';

  const t = $derived(zheng2014Strings());
  const shared = $derived(rs());
  const LIVE_BLOCKS = BLOCKS.slice(0, 2);

  let kind = $state<Kind>('octet');
  let blockKey = $state(String(LIVE_BLOCKS[0]));
  let radiusKey = $state(String(RADII[1]));
  let joints = $state<'frame' | 'truss'>('frame');
  let result = $state.raw<Solved | null>(null);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const block = $derived(lattice(kind, Number(blockKey)));
  const r = $derived(Number(radiusKey));
  const rho = $derived(relativeDensity(block, r));
  const xy = $derived(block.nodes.flatMap((p) => project(p)));
  const cells = $derived(block.struts.flat());
  const peak = $derived(result?.ok ? Math.max(...result.axial.map(Math.abs), 1e-30) : 1);
  const series = $derived([
    ...KINDS.map((k, i) => ({ name: t.kinds[k], color: i === 0 ? 'var(--rs-plot-ours)' : 'var(--st-warning, #b7791f)', markers: true,
      points: sweep(k).relativeDensity.map((d, j) => [Math.log10(d), sweep(k).modulus[j]] as [number, number]) })),
    { name: t.ninth, color: 'var(--rs-plot-ref)', markers: false, points: sweep('octet').relativeDensity.map((d) => [Math.log10(d), d / 9] as [number, number]) },
  ]);
  const sci = (v: number) => {
    if (v === 0 || (Math.abs(v) >= 1e-3 && Math.abs(v) < 1e4)) return num(v, { sig: 4 });
    let e = Math.floor(Math.log10(Math.abs(v)));
    if (Math.abs(Number((v / 10 ** e).toFixed(3))) >= 10) e += 1;
    return `${num(v / 10 ** e, { dp: 3 })} × 10${String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`;
  };
  const passed = validation.checks.filter((c) => c.passed).length;

  async function recompute() {
    const id = ++run;
    result = null;
    failed = false;
    try {
      const out = await solve(block, r, joints === 'frame');
      if (id === run) result = out;
    } catch {
      if (id === run) failed = true;
    }
  }

  function setParams(p: Record<string, number | string | boolean>) {
    if (typeof p.kind === 'string' && (KINDS as string[]).includes(p.kind)) kind = p.kind as Kind;
    if (p.joints === 'frame' || p.joints === 'truss') joints = p.joints;
    recompute();
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(block, r, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="zheng-2014" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/zheng-2014"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ kind: 'octet', joints: 'truss' }}>{t.octetTruss}</ExperimentLink> · <ExperimentLink params={{ kind: 'kelvin', joints: 'truss' }}>{t.kelvinTruss}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="zheng" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} {xy} {cells} cellSize={2} perCell values={result?.ok ? result.axial : block.struts.map(() => 0)} displayMode={result?.ok ? 'field' : 'geometry'}
        range={{ min: -peak, max: peak }} colourMap="diverging" lineWidth={1.5} title={t.field} unit="kN"
        height="clamp(13rem, 34dvh, 19rem)" ariaLabel={t.alt} />
      <section>
        <div class="row"><Segmented label={t.lattice} options={KINDS.map((k) => ({ id: k, label: t.kinds[k] }))} bind:value={kind} onchange={recompute} /></div>
        <div class="row"><Segmented label={t.joints} options={[{ id: 'frame', label: t.rigid }, { id: 'truss', label: t.pinned }]} bind:value={joints} onchange={recompute} /></div>
        <div class="row"><Segmented label={t.block} options={LIVE_BLOCKS.map((b) => ({ id: String(b), label: `${b}³` }))} bind:value={blockKey} onchange={recompute} /></div>
        <div class="row"><Segmented label={t.radius} options={RADII.map((v) => ({ id: String(v), label: `${num(v * 1000, { dp: 0 })}` }))} bind:value={radiusKey} onchange={recompute} /></div>
        <p class="hint">{t.radiusHint}</p>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>{t.density}</dt><dd>{num(rho, { sig: 3 })}</dd>
          {#if result === null}<dt>{t.modulus}</dt><dd>…</dd>
          {:else if result.ok}
            <dt>{t.modulus}</dt><dd>{sci(result.modulus)}</dd>
            <dt>{t.perDensity}</dt><dd>{num(result.modulus / rho, { sig: 4 })}</dd>
          {:else}<dt>{t.modulus}</dt><dd>{t.mechanism.replace('{n}', String(result.mechanisms))}</dd>{/if}
        </dl>
        <p class="hint">{t.readoutNote.replace('{v}', num(prefactorLimit, { sig: 4 }))}</p>
      </section>
      <section>
        <h3>{t.chartTitle}</h3>
        <p class="hint">{t.chartHint}</p>
        <LineChart {series} xLabel={t.densityAxis} yLabel={t.modulusAxis} height={210} log xFrom={-3.5} />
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
  .zheng { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { margin: 0.35rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .readout { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
