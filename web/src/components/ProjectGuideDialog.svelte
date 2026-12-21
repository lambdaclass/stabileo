<script lang="ts">
  import { aiKeys } from '../lib/ai/keys.svelte';
  import { analyzeProjectBrief } from '../lib/project-guide/brief';
  import { defaultGuideData, type ProjectGuideData } from '../lib/project-guide/types';
  import { guideReportNotes, snapshotFromGuide, validateGuideData } from '../lib/project-guide/model';
  import { gt } from '../lib/project-guide/copy';
  import { modelStore } from '../lib/store';
  import { fitRequest } from '../lib/store/fit-request.svelte';
  import { solveNow } from '../lib/actions/solve';
  import { showDiagram } from '../lib/store/view-mode';
  import { exportRequest } from '../lib/store/export-request.svelte';
  import { calcReportSeed } from '../lib/store/calc-report-seed.svelte';
  import { errorText } from '../lib/utils/error-text';
  import AiKeySettings from './AiKeySettings.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let dialog: HTMLDialogElement;
  let data = $state<ProjectGuideData>(defaultGuideData());
  let step = $state(0);
  let busy = $state(false);
  let error = $state('');
  let showKeySettings = $state(false);
  let solveError = $state<string | null>(null);
  let solved = $state(false);
  const steps = ['brief', 'project', 'structure', 'loads', 'review', 'delivery'] as const;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  async function analyze() {
    if (!aiKeys.active) { showKeySettings = true; return; }
    if (data.brief.trim().length < 20) { error = gt('briefHint'); return; }
    busy = true; error = '';
    try {
      data = await analyzeProjectBrief(aiKeys.active, data.brief);
      step = 1;
    } catch (e) { error = errorText(e, gt('error')); }
    finally { busy = false; }
  }

  function next() {
    error = '';
    if (step === 1 && !data.location.trim()) { error = gt('required'); return; }
    step = Math.min(4, step + 1);
  }

  async function createAndSolve() {
    const missing = validateGuideData(data);
    if (missing.length) { error = `${gt('validation')} ${missing.join(', ')}`; return; }
    busy = true; error = ''; solveError = null; solved = false;
    try {
      modelStore.restore(snapshotFromGuide(data));
      fitRequest.afterLoad();
      const outcome = await solveNow();
      if (!outcome.ok) { solveError = outcome.error; }
      else solved = true;
      step = 5;
    } catch (e) {
      solveError = errorText(e, gt('error'));
      step = 5;
    } finally { busy = false; }
  }

  function openExport(kind: 'report' | 'data' | 'drawings') {
    if (kind === 'report') {
      calcReportSeed.set({ projectName: data.projectName, notes: guideReportNotes(data) });
    }
    open = false;
    window.dispatchEvent(new CustomEvent('stabileo-open-panel', { detail: 'project' }));
    exportRequest.ask(kind);
  }

  function viewResults() {
    open = false;
    showDiagram('deformed');
  }

  function reset() {
    data = defaultGuideData();
    step = 0; error = ''; solveError = null; solved = false;
  }

  async function readBrief(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 200000) { error = 'El archivo supera 200 kB.'; return; }
    data.brief = await file.text();
    input.value = '';
  }
</script>

<dialog bind:this={dialog} class="guide-dialog" aria-labelledby="guide-title" onclose={() => (open = false)}>
  <div class="guide-header">
    <div><span class="guide-kicker">CALCONEST / PROJECT</span><h2 id="guide-title">{gt('title')}</h2><p>{gt('subtitle')}</p></div>
    <button class="guide-close" aria-label={gt('close')} onclick={() => (open = false)}>×</button>
  </div>
  <div class="guide-layout">
    <aside class="guide-steps" aria-label={gt('title')}>
      {#each steps as name, index (name)}
        <button class:active={step === index} class:done={step > index} disabled={index > step} onclick={() => { if (index < step) step = index; }}>
          <span>{step > index ? '✓' : String(index + 1).padStart(2, '0')}</span>{gt(name)}
        </button>
      {/each}
    </aside>
    <div class="guide-content">
      {#if error}<div class="guide-error" role="alert">{error}</div>{/if}
      {#if step === 0}
        <section class="guide-section">
          <span class="guide-step-label">{gt('stepOf', { n: 1 })}</span><h3>{gt('brief')}</h3>
          <p>{gt('briefHint')}</p>
          <textarea class="guide-brief" bind:value={data.brief} placeholder={gt('briefPlaceholder')} rows="10" data-testid="guide-brief"></textarea>
          <label class="guide-file">Leer archivo .txt o .md<input type="file" accept=".txt,.md,text/plain,text/markdown" onchange={readBrief} /></label>
          {#if !aiKeys.active}
            <div class="guide-note">{gt('aiRequired')} <button class="guide-inline" onclick={() => (showKeySettings = !showKeySettings)}>IA</button></div>
            {#if showKeySettings}<AiKeySettings />{/if}
          {/if}
          <div class="guide-actions">
            <button class="guide-secondary" onclick={() => (step = 1)}>{gt('manual')}</button>
            <button class="guide-primary" onclick={analyze} disabled={busy || data.brief.trim().length < 20} data-testid="guide-analyze">{busy ? gt('analyzing') : gt('analyze')}</button>
          </div>
        </section>
      {:else if step === 1}
        <section class="guide-section"><span class="guide-step-label">{gt('stepOf', { n: 2 })}</span><h3>{gt('project')}</h3>
          <div class="guide-grid two">
            <label>{gt('projectName')}<input bind:value={data.projectName} required /></label>
            <label>{gt('client')}<input bind:value={data.client} /></label>
            <label class="wide">{gt('location')}<input bind:value={data.location} required placeholder="Madrid, España" data-testid="guide-location" /></label>
            <label>{gt('code')}<select bind:value={data.code}><option value="eurocode">CTE / Eurocódigo</option><option value="cirsoc">CIRSOC</option><option value="asce">ASCE / AISC</option></select></label>
            <label>{gt('materialGrade')}<select bind:value={data.materialGrade}><option value="A36">Acero A36</option><option value="S275">Acero S275JR</option></select></label>
          </div>
          <div class="guide-actions"><button class="guide-secondary" onclick={() => (step = 0)}>{gt('back')}</button><button class="guide-primary" onclick={next}>{gt('next')}</button></div>
        </section>
      {:else if step === 2}
        <section class="guide-section"><span class="guide-step-label">{gt('stepOf', { n: 3 })}</span><h3>{gt('structure')}</h3>
          <div class="guide-grid two">
            <label class="wide">{gt('structureType')}<select bind:value={data.structureType}><option value="beam">{gt('beam')}</option><option value="portal">{gt('portal')}</option><option value="truss">{gt('truss')}</option><option value="multiStory">{gt('multiStory')}</option></select></label>
            <label>{gt('beamSection')}<select bind:value={data.beamSection}>{#each ['IPE 200', 'IPE 300', 'IPE 400', 'IPE 500', 'IPE 600', 'HEB 200', 'HEB 300', 'HEB 400', 'HEA 200', 'HEA 300', 'UPN 200', 'L 80x80x8'] as section (section)}<option>{section}</option>{/each}</select></label>
            {#if data.structureType !== 'beam' && data.structureType !== 'truss'}<label>{gt('columnSection')}<select bind:value={data.columnSection}>{#each ['IPE 200', 'IPE 300', 'IPE 400', 'IPE 500', 'IPE 600', 'HEB 200', 'HEB 300', 'HEB 400', 'HEA 200', 'HEA 300', 'UPN 200', 'L 80x80x8'] as section (section)}<option>{section}</option>{/each}</select></label>{/if}
            {#if data.structureType !== 'multiStory'}<label>{gt('span')}<input type="number" min="0.5" max="150" step="0.5" bind:value={data.span} /></label>{/if}
            {#if data.structureType === 'portal' || data.structureType === 'truss'}<label>{gt('height')}<input type="number" min="1" max="40" step="0.5" bind:value={data.height} /></label>{/if}
            {#if data.structureType === 'truss'}<label>{gt('panels')}<input type="number" min="2" max="30" step="1" bind:value={data.panels} /></label><label>{gt('pattern')}<select bind:value={data.pattern}><option value="pratt">Pratt</option><option value="warren">Warren</option><option value="howe">Howe</option></select></label>{/if}
            {#if data.structureType === 'multiStory'}
              <label>{gt('bays')}<input type="number" min="1" max="10" step="1" bind:value={data.bays} /></label>
              <label>{gt('floors')}<input type="number" min="1" max="15" step="1" bind:value={data.floors} /></label>
              <label>{gt('bayWidth')}<input type="number" min="1" max="30" step="0.5" bind:value={data.bayWidth} /></label>
              <label>{gt('floorHeight')}<input type="number" min="2" max="15" step="0.1" bind:value={data.floorHeight} /></label>
            {/if}
          </div>
          <div class="guide-actions"><button class="guide-secondary" onclick={() => (step = 1)}>{gt('back')}</button><button class="guide-primary" onclick={next}>{gt('next')}</button></div>
        </section>
      {:else if step === 3}
        <section class="guide-section"><span class="guide-step-label">{gt('stepOf', { n: 4 })}</span><h3>{gt('loads')}</h3>
          <p>{gt('loadHint')}</p>
          <div class="guide-grid two">
            <label>{gt('deadLoad')}<input type="number" min="0" step="0.5" bind:value={data.deadLoad} /></label>
            <label>{gt('liveLoad')}<input type="number" min="0" step="0.5" bind:value={data.liveLoad} /></label>
            <label>{gt('snowLoad')}<input type="number" min="0" step="0.25" bind:value={data.snowLoad} /></label>
            {#if data.structureType !== 'beam' && data.structureType !== 'truss'}
              <label>{gt('windLoad')}<input type="number" min="0" step="1" bind:value={data.windLoad} /></label>
              <label>{gt('seismicLoad')}<input type="number" min="0" step="1" bind:value={data.seismicLoad} /></label>
            {/if}
          </div>
          <div class="guide-note">{gt('combinations')}</div>
          <div class="guide-actions"><button class="guide-secondary" onclick={() => (step = 2)}>{gt('back')}</button><button class="guide-primary" onclick={next}>{gt('next')}</button></div>
        </section>
      {:else if step === 4}
        <section class="guide-section"><span class="guide-step-label">{gt('stepOf', { n: 5 })}</span><h3>{gt('review')}</h3>
          <p>{gt('reviewHint')}</p>
          <div class="guide-summary"><strong>{data.projectName}</strong><span>{data.location} · {data.structureType} · {data.materialGrade}</span><span>{data.summary}</span></div>
          <div class="guide-grid two review-lists">
            <div><h4>{gt('assumptions')}</h4>{#if data.assumptions.length}<ul>{#each data.assumptions as item (item)}<li>{item}</li>{/each}</ul>{:else}<p>{gt('noQuestions')}</p>{/if}</div>
            <div><h4>{gt('questions')}</h4>{#if data.questions.length}<ul>{#each data.questions as item (item)}<li>{item}</li>{/each}</ul>{:else}<p>{gt('noQuestions')}</p>{/if}</div>
          </div>
          <label class="guide-review-check"><input type="checkbox" bind:checked={data.reviewed} />{gt('reviewed')}</label>
          <div class="guide-note">{gt('pendingCode')}</div>
          <div class="guide-actions"><button class="guide-secondary" onclick={() => (step = 3)}>{gt('back')}</button><button class="guide-primary" onclick={createAndSolve} disabled={busy || !data.reviewed} data-testid="guide-create">{busy ? gt('calculating') : gt('create')}</button></div>
        </section>
      {:else}
        <section class="guide-section"><span class="guide-step-label">{gt('stepOf', { n: 6 })}</span><h3>{solved ? gt('calculated') : gt('calculateError')}</h3>
          {#if solveError}<div class="guide-error">{solveError}</div>{/if}
          <div class="guide-summary stats"><div><span>{gt('nodes')}</span><strong>{modelStore.nodes.size}</strong></div><div><span>{gt('elements')}</span><strong>{modelStore.elements.size}</strong></div><div><span>{gt('cases')}</span><strong>{modelStore.loadCases.length}</strong></div><div><span>{gt('combinationsLabel')}</span><strong>{modelStore.combinations.length}</strong></div></div>
          <div class="guide-note">{gt('pendingCode')}</div>
          <div class="guide-delivery-grid">
            <button onclick={() => openExport('report')} data-testid="guide-report"><strong>{gt('report')}</strong><span>{gt('reportHint')}</span></button>
            <button onclick={() => openExport('drawings')}><strong>{gt('drawings')}</strong><span>SVG · PNG · JPG</span></button>
            <button onclick={() => openExport('data')}><strong>{gt('results')}</strong><span>XLSX · CSV</span></button>
            <button onclick={viewResults}><strong>{gt('viewResults')}</strong><span>{gt('calculated')}</span></button>
          </div>
          <details class="guide-original"><summary>{gt('previousBrief')}</summary><pre>{data.brief}</pre></details>
          <div class="guide-actions"><button class="guide-secondary" onclick={() => (step = 1)}>{gt('editData')}</button><button class="guide-secondary" onclick={reset}>{gt('newProject')}</button><button class="guide-primary" onclick={() => (open = false)}>{gt('close')}</button></div>
        </section>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .guide-dialog { position: fixed; inset: 50% auto auto 50%; transform: translate(-50%, -50%); margin: 0; width: min(1080px, calc(100% - 28px)); max-width: 1080px; height: min(820px, calc(100% - 28px)); max-height: 820px; padding: 0; border: 1px solid var(--st-hair-strong); border-radius: 12px; background: var(--st-surface); color: var(--st-text); overflow: hidden; box-shadow: 0 30px 90px rgba(0,0,0,.45); }
  .guide-dialog::backdrop { background: rgba(7,15,24,.72); backdrop-filter: blur(5px); }
  .guide-header { display: flex; justify-content: space-between; align-items: flex-start; height: 102px; padding: 20px 25px 16px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface-2); }
  .guide-header h2 { margin: 2px 0 3px; font: 600 1.45rem var(--st-display); letter-spacing: -.03em; }
  .guide-header p { margin: 0; color: var(--st-text-2); font-size: .8rem; }
  .guide-kicker { color: var(--st-accent); font: 600 .58rem var(--st-mono); letter-spacing: .12em; }
  .guide-close { border: 0; background: none; color: var(--st-text-2); font-size: 1.6rem; cursor: pointer; }
  .guide-layout { display: grid; grid-template-columns: 205px 1fr; height: calc(100% - 102px); }
  .guide-steps { display: flex; flex-direction: column; padding: 20px 12px; border-right: 1px solid var(--st-hair); background: var(--st-surface-2); }
  .guide-steps button { display: flex; align-items: center; gap: 10px; padding: 12px 10px; border: 0; border-left: 2px solid transparent; background: none; color: var(--st-text-3); font: 500 .73rem var(--st-display); text-align: left; cursor: pointer; }
  .guide-steps button span { display: grid; place-items: center; width: 25px; height: 25px; border: 1px solid var(--st-hair-strong); border-radius: 50%; font: .58rem var(--st-mono); }
  .guide-steps button.active { color: var(--st-text); border-left-color: var(--st-accent); background: var(--st-surface-3); }
  .guide-steps button.active span { border-color: var(--st-accent); color: var(--st-accent); }
  .guide-steps button.done { color: var(--st-text-2); cursor: pointer; }
  .guide-steps button.done span { color: var(--st-accent); border-color: var(--st-accent); }
  .guide-steps button:disabled { cursor: default; }
  .guide-content { overflow-y: auto; padding: 25px 30px; }
  .guide-section h3 { margin: 4px 0 15px; font: 600 1.55rem var(--st-display); letter-spacing: -.025em; }
  .guide-section p { color: var(--st-text-2); font-size: .82rem; line-height: 1.55; }
  .guide-step-label { color: var(--st-text-3); font: .58rem var(--st-mono); letter-spacing: .1em; text-transform: uppercase; }
  .guide-brief { width: 100%; min-height: 230px; resize: vertical; }
  .guide-brief, .guide-grid input, .guide-grid select { box-sizing: border-box; padding: 10px 11px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); color: var(--st-text); font: inherit; font-size: .82rem; }
  .guide-brief:focus, .guide-grid input:focus, .guide-grid select:focus { outline: 1px solid var(--st-accent); border-color: var(--st-accent); }
  .guide-file { display: flex; align-items: center; gap: 10px; margin-top: 10px; color: var(--st-text-3); font-size: .7rem; }
  .guide-file input { max-width: 220px; font-size: .66rem; }
  .guide-grid { display: grid; gap: 17px 20px; margin-top: 20px; }
  .guide-grid.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .guide-grid label { display: flex; flex-direction: column; gap: 6px; color: var(--st-text-2); font-size: .7rem; }
  .guide-grid label.wide { grid-column: 1 / -1; }
  .guide-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 28px; }
  .guide-primary, .guide-secondary { min-height: 42px; padding: 0 18px; border-radius: 6px; font: 600 .76rem var(--st-display); cursor: pointer; }
  .guide-primary { border: 1px solid var(--st-accent); background: var(--st-accent); color: var(--st-accent-contrast); }
  .guide-secondary { border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); }
  .guide-primary:disabled { opacity: .45; cursor: not-allowed; }
  .guide-note { margin-top: 18px; padding: 12px 14px; border-left: 2px solid var(--st-accent); background: var(--st-surface-2); color: var(--st-text-2); font-size: .75rem; line-height: 1.5; }
  .guide-inline { padding: 0 5px; color: var(--st-accent); text-decoration: underline; }
  .guide-error { margin-bottom: 16px; padding: 12px 14px; border: 1px solid var(--st-danger); background: color-mix(in srgb, var(--st-danger) 8%, transparent); color: var(--st-danger); font-size: .76rem; }
  .guide-summary { display: flex; flex-direction: column; gap: 5px; padding: 18px; border: 1px solid var(--st-hair); border-radius: 7px; background: var(--st-surface-2); }
  .guide-summary strong { font: 600 1.1rem var(--st-display); }
  .guide-summary span { color: var(--st-text-2); font-size: .78rem; }
  .review-lists { margin-top: 20px; }
  .review-lists h4 { margin: 0 0 8px; font: 600 .82rem var(--st-display); }
  .review-lists ul { margin: 0; padding-left: 18px; color: var(--st-text-2); font-size: .75rem; }
  .review-lists li { margin-bottom: 6px; }
  .guide-review-check { display: flex; align-items: flex-start; gap: 10px; margin-top: 22px; padding: 15px; border: 1px solid var(--st-accent); border-radius: 7px; font-size: .78rem; cursor: pointer; }
  .guide-review-check input { margin-top: 3px; accent-color: var(--st-accent); }
  .guide-summary.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .guide-summary.stats div { display: flex; flex-direction: column; gap: 3px; }
  .guide-summary.stats strong { font-size: 1.6rem; }
  .guide-delivery-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-top: 22px; }
  .guide-delivery-grid button { display: flex; flex-direction: column; gap: 7px; min-height: 100px; padding: 17px; border: 1px solid var(--st-hair-strong); border-radius: 7px; background: var(--st-surface-2); color: var(--st-text); text-align: left; cursor: pointer; }
  .guide-delivery-grid button:hover { border-color: var(--st-accent); background: var(--st-surface-3); }
  .guide-delivery-grid strong { font: 600 .9rem var(--st-display); }
  .guide-delivery-grid span { color: var(--st-text-3); font-size: .7rem; line-height: 1.45; }
  .guide-original { margin-top: 20px; color: var(--st-text-3); font-size: .74rem; }
  .guide-original pre { max-height: 220px; overflow: auto; white-space: pre-wrap; color: var(--st-text-2); }
  @media (max-width: 760px) {
    .guide-dialog { inset: 0; transform: none; width: 100%; height: 100%; max-width: none; max-height: none; border-radius: 0; }
    .guide-header { height: 90px; padding: 16px 18px; }
    .guide-layout { grid-template-columns: 1fr; height: calc(100% - 90px); }
    .guide-steps { flex-direction: row; overflow-x: auto; padding: 7px; border-right: 0; border-bottom: 1px solid var(--st-hair); }
    .guide-steps button { flex: 1 0 auto; padding: 8px; font-size: .64rem; }
    .guide-steps button span { width: 21px; height: 21px; }
    .guide-content { padding: 20px 18px; }
    .guide-grid.two, .guide-delivery-grid { grid-template-columns: 1fr; }
    .guide-summary.stats { grid-template-columns: repeat(2, 1fr); }
  }
</style>
