<!--
  The report of the joints as a catalog of what enters it, with the document as it will print
  beside it: the kind (summary, detailed, bill of materials), which joints (this one, all, those
  ticked), the chapters, the figures of the model and of the results, how much of the working,
  the glossary, the bill of materials with the drawings of its pieces and what making them costs,
  in colour or in black and white and in the language chosen. The same document leaves as PDF,
  HTML, Word, workbook or CSV, and the pieces as one DXF. The choices are kept for next time.
-->
<script lang="ts">
  import { t, tp, i18n, OFFERED_LOCALES } from '../../../lib/i18n';
  import { teAt } from '../../../lib/i18n/engine-text';
  import { modelStore } from '../../../lib/store';
  import { jointStudies } from '../../../lib/store/joint-studies.svelte';
  import { jointBadge } from '../../../lib/joint-study/run';
  import { reportInput } from '../../../lib/joint-study/report/collect';
  import { DEFAULT_REPORT, pieceLabels, renderJointReport, type JointReportOptions } from '../../../lib/joint-study/report/render';
  import { bomOf, DEFAULT_RATES } from '../../../lib/joint-study/report/bom';
  import { pieceDrawing, piecesDxf } from '../../../lib/joint-study/report/drawing';
  import type { FigureView } from '../../../lib/joint-study/report/figures';
  import type { JointRates } from '../../../lib/joint-study/study';
  import { partLabel } from '../../../lib/connection/fe/labels';
  import { downloadReport } from '../../../lib/export/report-download';
  import { downloadResultText } from '../../../lib/export/provenance-attach';
  import { dxf2004Bytes } from '../../../lib/sheets/to-dxf2004';
  import { saveFile } from '../../../lib/export/save-file';
  import type { RenderContext } from '../../../lib/report/memoria/render';
  import ReportFormats from '../export/ReportFormats.svelte';
  import Segmented from './Segmented.svelte';

  let { current, onclose }: { current: number; onclose: () => void } = $props();

  const KEY = 'stabileo-joint-report';
  function stored(): JointReportOptions {
    try { const raw = localStorage.getItem(KEY); if (raw) return { ...DEFAULT_REPORT, ...JSON.parse(raw), paragraph: '' }; } catch { /* the defaults */ }
    return { ...DEFAULT_REPORT };
  }
  let o = $state<JointReportOptions>(stored());
  $effect(() => { const { paragraph: _, ...keep } = $state.snapshot(o); try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* not kept */ } });

  let lang = $state<string>(i18n.locale);
  let scope = $state<'current' | 'all' | 'selected'>('current');
  const watch = () => { void modelStore.model.jointStudies; void modelStore.modelVersion; };
  const studies = $derived.by(() => { watch(); return jointStudies.list(); });
  let ticked = $state<number[]>([]);
  $effect(() => { if (ticked.length === 0) ticked = [current]; });
  const ids = $derived(scope === 'current' ? [current] : scope === 'all' ? studies.map((s) => s.id) : ticked.filter((id) => studies.some((s) => s.id === id)));
  const unanalysed = $derived(ids.filter((id) => !jointStudies.current(id)));
  let analysing = $state(false);

  const ctxFor = (l: string): RenderContext => ({
    tr: (key, params) => teAt({ key, ...(params ? { params } : {}) }, l),
    msg: (m) => teAt(m, l),
    fmt: (v, d) => new Intl.NumberFormat(l, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
  });

  let html = $state('');
  let busy = $state(true);
  let timer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => {
    const options = $state.snapshot(o) as JointReportOptions, list = [...ids], l = lang;
    watch();
    void studies.map((s) => jointStudies.runOf(s.id));
    busy = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const c = ctxFor(l);
      html = renderJointReport(reportInput(list, c.tr('detailing.doc.project')), options, c, l);
      busy = false;
    }, 250);
    return () => { if (timer) clearTimeout(timer); };
  });

  const title = $derived(ctxFor(lang).tr(`jointReport.title.${o.kind}`));
  const stem = $derived(`${t('jointReport.fileStem')}-${new Date().toISOString().slice(0, 10)}`);
  function print() {
    void downloadReport('pdf', { title, html, stem });
  }
  function asFile(f: Parameters<typeof downloadReport>[0]) {
    if (f === 'html') { void downloadResultText(html, `${stem}.html`, 'text/html'); return; }
    void downloadReport(f, { title, html, stem });
  }
  function piecesFile() {
    const c = ctxFor(lang);
    const input = reportInput(ids, c.tr('detailing.doc.project'));
    const drawings = input.studies.flatMap((d) => {
      if (!d.input || !d.geometry) return [];
      const name = (id: number) => d.study.members.find((m) => m.id === id)?.name;
      const label = (p: string) => `${d.study.name} · ${partLabel(p, (k) => c.tr(k), name)}`;
      const steel = (id: string) => { const s = d.input!.steels.find((x) => x.id === id); return s ? c.tr('jointReport.steelName', { fy: Math.round(s.yieldStress / 1e3), fu: Math.round(s.ultimate / 1e3) }) : id; };
      return bomOf(d.geometry, d.input, steel, d.study.origin).plates.map((p) => pieceDrawing(p.piece, pieceLabels(p.piece, label, c)));
    });
    if (drawings.length === 0) return;
    const text = piecesDxf(drawings);
    saveFile(`${stem}.dxf`, () => new Blob([dxf2004Bytes(text) as BlobPart], { type: 'application/dxf' }));
  }
  async function analyseRest() {
    analysing = true;
    try { await jointStudies.analyzeAll(unanalysed); } finally { analysing = false; }
  }

  const VIEWS: FigureView[] = ['iso', 'x', 'y', 'z'];
  const toggleView = (v: FigureView) => { o.views = o.views.includes(v) ? o.views.filter((x) => x !== v) : [...VIEWS.filter((x) => x === v || o.views.includes(x))]; };
  const toggleTick = (id: number) => { ticked = ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]; };

  const rates = $derived.by(() => { watch(); return jointStudies.rates(); });
  const RATE_KEYS = ['steel', 'bolt', 'anchor', 'fillet', 'butt', 'hole', 'cut'] as const;
  function setRate(k: keyof JointRates, raw: string) {
    if (k === 'currency') { if (raw.trim()) jointStudies.setRates({ ...rates, currency: raw.trim() }); return; }
    const v = Number(raw.replace(',', '.'));
    if (Number.isFinite(v) && v >= 0) jointStudies.setRates({ ...rates, [k]: v });
  }
  const gallery = $derived.by(() => { watch(); return jointStudies.get(current)?.gallery ?? []; });

  function handleKeydown(e: KeyboardEvent) { if (e.key === 'Escape') { e.preventDefault(); onclose(); } }
  /** Above the joints' workspace, which is itself moved to the end of the page. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="jr-overlay" use:portal onkeydown={handleKeydown} onclick={onclose} role="dialog" aria-modal="true" aria-labelledby="jr-title" tabindex="-1">
  <div class="jr-dialog" data-testid="joint-report" onclick={(e) => e.stopPropagation()}>
    <header>
      <h2 id="jr-title">{t('jointReport.ui.title')}</h2>
      <Segmented value={o.kind} options={[{ value: 'summary', label: t('jointReport.kind.summary') }, { value: 'detailed', label: t('jointReport.kind.detailed') }, { value: 'bom', label: t('jointReport.kind.bom') }]} onchange={(v) => (o.kind = v as JointReportOptions['kind'])} testid="joint-report-kind" />
      {#if busy}<span class="muted" data-testid="joint-report-busy">{t('jointReport.ui.updating')}</span>{/if}
      <button class="close" data-testid="joint-report-close" onclick={onclose} aria-label={t('memo.ui.close')}>&times;</button>
    </header>
    <div class="jr-body">
      <aside>
        <details open>
          <summary>{t('jointReport.ui.joints')}</summary>
          <Segmented value={scope} options={[{ value: 'current', label: t('jointReport.scope.current') }, { value: 'all', label: t('jointReport.scope.all') }, { value: 'selected', label: t('jointReport.scope.selected') }]} onchange={(v) => (scope = v as typeof scope)} testid="joint-report-scope" />
          {#if scope === 'selected'}
            <ul class="list" data-testid="joint-report-studies">
              {#each studies as s (s.id)}
                {@const b = jointBadge(jointStudies.runOf(s.id))}
                <li><label><input type="checkbox" checked={ticked.includes(s.id)} onchange={() => toggleTick(s.id)} data-testid="joint-report-study" data-study={s.id} /> {s.name} {#if b.text}<small data-state={b.state}>{b.text}</small>{/if}</label></li>
              {/each}
            </ul>
          {/if}
          {#if unanalysed.length}
            <p class="warn" data-testid="joint-report-unanalysed">{tp('jointReport.ui.unanalysed', { n: unanalysed.length })}</p>
            <button type="button" class="btn" onclick={analyseRest} disabled={analysing} data-testid="joint-report-analyse">{analysing ? t('jointStudy.analyzing') : t('jointReport.ui.analyseThem')}</button>
          {/if}
        </details>
        <details open>
          <summary>{t('jointReport.ui.chapters')}</summary>
          {#each ['project', 'materials', 'code', 'theory', 'program'] as k (k)}
            <label class="row"><input type="checkbox" bind:checked={o[k as 'project']} data-testid="joint-report-{k}" /> {t(`jointReport.ui.ch.${k}`)}</label>
          {/each}
          <label class="col">{t('jointReport.ui.paragraph')}<textarea rows="3" bind:value={o.paragraph} data-testid="joint-report-paragraph"></textarea></label>
        </details>
        {#if o.kind === 'detailed'}
          <details open>
            <summary>{t('jointReport.ui.modelFigures')}</summary>
            <div class="chips">
              {#each VIEWS as v (v)}<label><input type="checkbox" checked={o.views.includes(v)} onchange={() => toggleView(v)} data-testid="joint-report-view-{v}" /> {t(`jointReport.view.${v}`)}</label>{/each}
            </div>
            <label class="row"><input type="checkbox" bind:checked={o.sections} data-testid="joint-report-sections" /> {t('jointReport.ui.sections')}</label>
            <label class="row"><input type="checkbox" bind:checked={o.gallery} data-testid="joint-report-gallery" /> {t('jointReport.ui.gallery')} <small>{gallery.length}</small></label>
            {#if o.gallery && gallery.length}
              <ul class="list">
                {#each gallery as g (g.id)}
                  <li class="shot"><input value={g.caption} onchange={(e) => jointStudies.renameShot(current, g.id, e.currentTarget.value)} aria-label={t('jointReport.ui.caption')} data-testid="joint-report-shot" /><button type="button" class="x" onclick={() => jointStudies.removeShot(current, g.id)} aria-label={t('jointReport.ui.removeShot')}>×</button></li>
                {/each}
              </ul>
            {:else if o.gallery}<p class="muted">{t('jointReport.ui.galleryHint')}</p>{/if}
          </details>
          <details open>
            <summary>{t('jointReport.ui.resultFigures')}</summary>
            {#each ['status', 'stress', 'strain', 'deformed', 'welds', 'stability', 'evidence'] as k (k)}
              <label class="row"><input type="checkbox" bind:checked={o[k as 'status']} data-testid="joint-report-{k}" /> {t(`jointReport.ui.fig.${k}`)}</label>
            {/each}
            <label class="col">{t('jointReport.ui.cases')}
              <select bind:value={o.cases} data-testid="joint-report-cases"><option value="governing">{t('jointReport.ui.cases.governing')}</option><option value="all">{t('jointReport.ui.cases.all')}</option></select>
            </label>
          </details>
          <details open>
            <summary>{t('jointReport.ui.working')}</summary>
            <label class="col">{t('jointReport.ui.formulas')}
              <select bind:value={o.formulas} data-testid="joint-report-formulas"><option value="none">{t('jointReport.ui.formulas.none')}</option><option value="extremes">{t('jointReport.ui.formulas.extremes')}</option><option value="all">{t('jointReport.ui.formulas.all')}</option></select>
            </label>
            <label class="col">{t('jointReport.ui.glossary')}
              <select bind:value={o.glossary} data-testid="joint-report-glossary"><option value="none">{t('jointReport.ui.glossary.none')}</option><option value="perTable">{t('jointReport.ui.glossary.perTable')}</option><option value="single">{t('jointReport.ui.glossary.single')}</option></select>
            </label>
          </details>
        {/if}
        {#if o.kind !== 'summary'}
          <details open>
            <summary>{t('jointReport.ui.bom')}</summary>
            {#if o.kind === 'detailed'}
              <label class="col">{t('jointReport.ui.bomLevel')}
                <select bind:value={o.bom} data-testid="joint-report-bom"><option value="none">{t('jointReport.ui.bom.none')}</option><option value="tables">{t('jointReport.ui.bom.tables')}</option><option value="drawings">{t('jointReport.ui.bom.drawings')}</option></select>
              </label>
            {/if}
            <label class="row"><input type="checkbox" bind:checked={o.cost} data-testid="joint-report-cost" /> {t('jointReport.ui.cost')}</label>
            {#if o.cost}
              <div class="rates" data-testid="joint-report-rates">
                <label>{t('jointReport.rate.currency')}<input value={rates.currency} onchange={(e) => setRate('currency', e.currentTarget.value)} data-testid="joint-report-rate-currency" /></label>
                {#each RATE_KEYS as k (k)}<label>{t(`jointReport.rate.${k}`)}<input inputmode="decimal" value={rates[k]} onchange={(e) => setRate(k, e.currentTarget.value)} data-testid="joint-report-rate-{k}" /></label>{/each}
                {#if JSON.stringify(rates) !== JSON.stringify(DEFAULT_RATES)}<button type="button" class="btn" onclick={() => jointStudies.setRates({ ...DEFAULT_RATES })}>{t('jointReport.rate.reset')}</button>{/if}
              </div>
            {/if}
          </details>
        {/if}
        <details open>
          <summary>{t('jointReport.ui.output')}</summary>
          <label class="row"><input type="checkbox" bind:checked={o.mono} data-testid="joint-report-mono" /> {t('jointReport.ui.mono')}</label>
          <label class="col">{t('memo.ui.language')}
            <select bind:value={lang} data-testid="joint-report-language">{#each OFFERED_LOCALES as l (l)}<option value={l}>{l}</option>{/each}</select>
          </label>
        </details>
        <div class="actions">
          <ReportFormats prefix="joint-report" disabled={busy || ids.length === 0} run={(f) => (f === 'pdf' ? print() : asFile(f))} />
          <button type="button" class="btn" onclick={piecesFile} disabled={busy || ids.length === 0} data-testid="joint-report-dxf">{t('jointReport.ui.dxf')}</button>
        </div>
      </aside>
      <section class="preview">
        <iframe title={t('memo.ui.preview')} data-testid="joint-report-preview" srcdoc={html}></iframe>
      </section>
    </div>
  </div>
</div>

<style>
  .jr-overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--st-surface) 75%, transparent); }
  .jr-dialog { background: var(--st-surface-2); color: var(--st-text); border: 1px solid var(--st-surface-3); border-radius: 10px; width: min(1240px, 96vw); height: min(900px, 94vh); display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 0.75rem; padding: 0.6rem 1rem; border-bottom: 1px solid var(--st-surface-3); }
  header h2 { margin: 0; font-size: 1rem; }
  .muted { color: var(--st-text-3); font-size: 0.72rem; }
  .warn { color: var(--st-warn); font-size: 0.72rem; margin: 0.3rem 0; }
  .close { margin-left: auto; background: none; border: none; color: var(--st-text-3); font-size: 1.4rem; cursor: pointer; }
  .close:hover { color: var(--st-text); }
  .jr-body { flex: 1; display: grid; grid-template-columns: 18rem 1fr; min-height: 0; }
  aside { border-right: 1px solid var(--st-surface-3); padding: 0.6rem 0.75rem; overflow: auto; display: flex; flex-direction: column; gap: 0.4rem; }
  details { border-bottom: 1px solid var(--st-hair); padding-bottom: 0.4rem; }
  summary { font-size: 0.7rem; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; cursor: pointer; padding: 0.2rem 0; }
  .row { display: flex; align-items: center; gap: 0.35rem; font-size: 0.75rem; padding: 0.12rem 0; }
  .row small { color: var(--st-text-3); }
  .col { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.72rem; color: var(--st-text-2); margin-top: 0.3rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.2rem 0.7rem; font-size: 0.75rem; padding: 0.15rem 0; }
  .chips label { display: inline-flex; align-items: center; gap: 0.25rem; }
  .list { list-style: none; margin: 0.3rem 0; padding: 0; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.74rem; }
  .list small { font-family: var(--st-mono); color: var(--st-text-3); }
  .list small[data-state='ok'] { color: var(--st-ok); } .list small[data-state='bad'] { color: var(--st-danger); }
  .shot { display: flex; gap: 0.25rem; } .shot input { flex: 1; }
  .x { border: 0; background: none; color: var(--st-text-3); cursor: pointer; }
  .rates { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 0.5rem; margin-top: 0.3rem; }
  .rates label { display: flex; flex-direction: column; font-size: 0.68rem; color: var(--st-text-2); gap: 0.1rem; }
  .rates input { width: 100%; }
  select, input, textarea { font: inherit; font-size: 0.74rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 0.15rem 0.3rem; }
  textarea { resize: vertical; }
  .btn { font-size: 0.74rem; padding: 0.3rem 0.6rem; background: var(--st-surface-3); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; align-self: flex-start; }
  .btn:hover { border-color: var(--st-accent); }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .actions { margin-top: auto; display: flex; flex-direction: column; gap: 0.35rem; padding-top: 0.4rem; }
  .preview { display: flex; flex-direction: column; padding: 0.6rem; min-height: 0; }
  iframe { flex: 1; width: 100%; border: 1px solid var(--st-surface-3); border-radius: 4px; background: var(--st-surface); }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
