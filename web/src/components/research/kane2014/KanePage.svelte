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
  import { kane2014Strings } from './strings';
  import { display, editorModel, engineMechanisms, lattice as latticeVector, LATTICES, native, polarization, ROWS, strip, X, zeroModes } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/benchmarks/kane-2014/VALIDATION.json';

  const t = $derived(kane2014Strings());
  const shared = $derived(rs());
  const SIGNS = ['+', '-'];

  let s1 = $state('+');
  let s2 = $state('+');
  let s3 = $state('-');
  let rowsKey = $state('12');
  let engine = $state<number | null>(null);
  let failed = $state(false);
  let exportFailed = $state(false);
  let run = 0;

  const x = $derived([s1, s2, s3].map((s) => (s === '+' ? X : -X)) as [number, number, number]);
  const rows = $derived(Number(rowsKey));
  const lattice = $derived(strip(x, rows));
  const modes = $derived(zeroModes(lattice));
  const view = $derived(display(lattice, modes.density));
  const rt = $derived(polarization(x));
  const twisted = $derived(zeroModes(strip([X, X, X], rows)));
  const shift = $derived(Math.round(modes.bottom) - Math.round(twisted.bottom));
  const rtText = (r: [number, number]) => {
    const [a1, a2] = [latticeVector(1), latticeVector(2)];
    const v = [r[0] * a1[0] + r[1] * (a1[0] + a2[0]), r[0] * a1[1] + r[1] * (a1[1] + a2[1])];
    if (Math.hypot(v[0], v[1]) < 1e-9) return '0';
    for (const p of [1, 2, 3]) for (const sgn of [1, -1]) {
      const a = latticeVector(p);
      if (Math.hypot(v[0] - sgn * a[0], v[1] - sgn * a[1]) < 1e-9) return `${sgn < 0 ? '−' : ''}a${'₁₂₃'[p - 1]}`;
    }
    return `(${num(v[0], { dp: 2 })}, ${num(v[1], { dp: 2 })})`;
  };
  const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  const passed = validation.checks.filter((c) => c.passed).length;

  async function recompute() {
    const id = ++run;
    engine = null;
    failed = false;
    try {
      const m = await engineMechanisms(lattice);
      if (id === run) engine = m;
    } catch {
      if (id === run) failed = true;
    }
  }

  function setParams(p: Record<string, number | string | boolean>) {
    for (const [k, set] of [['x1', (v: string) => (s1 = v)], ['x2', (v: string) => (s2 = v)], ['x3', (v: string) => (s3 = v)]] as const) {
      if (typeof p[k] === 'string' && SIGNS.includes(p[k] as string)) set(p[k] as string);
    }
    recompute();
  }

  async function openEditor() {
    exportFailed = false;
    try {
      await openInEditor(editorModel(x, `${shared.notDesign} · ${t.title}`, t.loadCase));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => { void holdPrerender(recompute()); });
</script>

<ExperimentShell paperId="kane-2014" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/kane-2014"
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' }, published: { kind: 'none', why: t.noPublished } }}
  referenceLabel={t.checksTitle}
  actions={{ goToStep: () => {}, setParams, showTab: () => {} }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.modelTitle}</h2><p>{t.modelText} <ExperimentLink params={{ x1: '+', x2: '+', x3: '+' }}>{t.twistedLink}</ExperimentLink> · <ExperimentLink params={{ x1: '+', x2: '-', x3: '+' }}>{t.polarizedLink}</ExperimentLink></p>
    <h2>{t.findingTitle}</h2><p>{t.findingText}</p>
    <div class="rs-table-scroll"><table class="rows" data-testid="octants">
      <thead><tr><th>(x₁, x₂, x₃)</th><th>R_T</th><th>{t.bottom}</th><th>{t.top}</th></tr></thead>
      <tbody>{#each LATTICES as l (l.name)}{@const r = native(l.name)}<tr><td>({l.x.map((v) => (v > 0 ? '+' : '−')).join(', ')})</td><td>{rtText(polarization(l.x as [number, number, number]))}</td><td>{num(r.bottom, { dp: 3 })}</td><td>{num(r.top, { dp: 3 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.engineTitle}</h2><p>{t.engineText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as c (c.id)}<tr><td>{t.checkNames[c.id] ?? c.metric}</td><td>{num(c.observed, { sig: 2 })}</td><td>{num(c.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
  {/snippet}
  {#snippet app()}
    <div class="kane" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{failed ? t.failed : shared.liveSource}</p>
      <StabileoViewer plane="plan" editorButton={false} xy={view.xy} cells={view.cells} cellSize={2} values={view.values} displayMode="field"
        range={{ min: 0, max: Math.max(1, ...modes.density) }} colourMap="sequential" lineWidth={2} title={t.field} unit=""
        height="clamp(13rem, 34dvh, 19rem)" ariaLabel={t.alt} />
      <section>
        <p class="hint">{t.signsHint}</p>
        <div class="row"><Segmented label="x₁" options={SIGNS.map((s) => ({ id: s, label: s === '+' ? '+0.1' : '−0.1' }))} bind:value={s1} onchange={recompute} /></div>
        <div class="row"><Segmented label="x₂" options={SIGNS.map((s) => ({ id: s, label: s === '+' ? '+0.1' : '−0.1' }))} bind:value={s2} onchange={recompute} /></div>
        <div class="row"><Segmented label="x₃" options={SIGNS.map((s) => ({ id: s, label: s === '+' ? '+0.1' : '−0.1' }))} bind:value={s3} onchange={recompute} /></div>
        <div class="row"><Segmented label={t.rows} options={ROWS.map((r) => ({ id: String(r), label: String(r) }))} bind:value={rowsKey} onchange={recompute} /></div>
      </section>
      <section>
        <h3>{t.resultTitle}</h3>
        <dl class="readout" data-testid="readout">
          <dt>R_T</dt><dd>{rtText(rt)}</dd>
          <dt>{t.bottom}</dt><dd>{num(modes.bottom, { dp: 3 })}</dd>
          <dt>{t.top}</dt><dd>{num(modes.top, { dp: 3 })}</dd>
          <dt>{t.shift}</dt><dd>{signed(shift)} ({t.predicted} {signed(-rt[1])})</dd>
          <dt>{t.engineCount}</dt><dd>{engine === null ? '…' : engine} / {modes.zeros}</dd>
        </dl>
        {#if engine !== null && engine !== modes.zeros}<p class="hint warn" data-testid="engine-note">{t.engineMismatch}</p>{/if}
        <p class="hint">{t.readoutNote}</p>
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
  .kane { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { margin: 0.35rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.5rem; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.3rem 0; }
  .warn { color: var(--st-warning, #b7791f); }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  button.primary { font-weight: 600; border-color: var(--fg); }
  .readout { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .rows, .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .rows th, .rows td, .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .rows td:first-child, .rows th:first-child, .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
