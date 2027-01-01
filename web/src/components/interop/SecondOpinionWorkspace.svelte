<script lang="ts">
  /**
   * The second opinion, full screen: the model that came from SAP2000 or ETABS solved in Stabileo
   * and set beside the results that program gave for it, family by family, with every difference
   * listed and how the model was built here, which is where a difference is first looked for.
   */
  import { t, tp, i18n } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import { fullScreenWorkspace } from '../../lib/store/fullscreen-workspace.svelte';
  import { caseNames } from '../../lib/axes/case-names';
  import { downloadText } from '../../lib/store/file';
  import { secondOpinion, linkedProgram } from '../../lib/interop/second-opinion/state.svelte';
  import { linkFor } from '../../lib/interop/second-opinion/run';
  import { targetOf } from '../../lib/interop/second-opinion/select';
  import { opinionCsv } from '../../lib/interop/second-opinion/report';
  import { formatValue } from '../../lib/interop/second-opinion/format';
  import type { Difference, Family } from '../../lib/interop/second-opinion/compare';
  import SecondOpinionTables from './SecondOpinionTables.svelte';

  let { onclose }: { onclose: () => void } = $props();
  let input = $state<HTMLInputElement | null>(null);

  const linked = $derived(linkedProgram());
  const programName = $derived(linked ? t(`secondOpinion.program.${linked.program}`) : '');
  const op = $derived(secondOpinion.opinion);
  const counts = $derived(secondOpinion.counts);
  const busy = $derived(secondOpinion.phase !== 'idle');
  const built = $derived.by(() => {
    void modelStore.modelVersion;
    const ms = modelStore.model.massSource;
    const names = caseNames();
    return {
      diaphragms: modelStore.constraints.filter((c) => c.type === 'diaphragm').length,
      mass: ms?.kind === 'custom' && ms.factors.length ? ms.factors.map((f) => `${names.get(f.caseId) ?? f.caseId} × ${f.factor}`).join(', ') : '',
      shear: [...modelStore.sections.values()].filter((s) => s.shearAreas).length,
      shells: modelStore.model.quads.size + modelStore.model.plates.size,
    };
  });
  const percent = (rel: number) => `${(rel * 100).toLocaleString(i18n.locale, { maximumFractionDigits: rel < 0.1 ? 2 : 1 })} %`;
  const number = $derived({ format: (v: number) => formatValue(v, i18n.locale) });

  async function pick() {
    const f = input?.files?.[0];
    if (!f || !linked) return;
    await secondOpinion.load(f.name, new Uint8Array(await f.arrayBuffer()), linked.program);
    if (input) input.value = '';
    if (secondOpinion.results && !secondOpinion.error) await secondOpinion.compare();
  }

  function select(d: Difference) {
    const link = linked ? linkFor(linked.program, linked.document) : null;
    const target = link ? targetOf(d, link) : null;
    if (!target) return;
    if ('nodes' in target) target.nodes.forEach((id, k) => uiStore.selectNode(id, k > 0));
    else uiStore.selectElements(target.elements);
    onclose();
  }

  function download() {
    if (!op) return;
    const h = (k: string) => t(`secondOpinion.col.${k}`);
    const csv = opinionCsv(op, {
      family: (f: Family) => t(`secondOpinion.family.${f}`),
      verdict: (v) => (v ? t(`secondOpinion.verdict.${v}`) : ''),
      headers: {
        family: h('family'), compared: h('compared'), worst: h('worst'), verdict: h('verdict'), case: h('case'), item: h('item'), component: h('component'),
        theirs: programName, ours: h('ours'), difference: h('difference'), mode: h('mode'), story: h('story'), direction: h('direction'),
      },
      sections: { summary: t('secondOpinion.summary'), differences: t('secondOpinion.tab.differences'), modes: t('secondOpinion.tab.modes'), drifts: t('secondOpinion.tab.drifts') },
    });
    downloadText(csv, `${t('secondOpinion.title')} - ${modelStore.model.name || programName}.csv`, 'text/csv');
  }

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  $effect(() => fullScreenWorkspace.enter(onclose));
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<div class="sow st-pro-surface" use:portal role="dialog" aria-modal="true" aria-label={t('secondOpinion.title')} data-testid="second-opinion-workspace">
  <header class="sow-head">
    <strong>{t('secondOpinion.title')}</strong>
    {#if linked}<span class="sow-dim" data-testid="so-model">{tp('secondOpinion.modelFrom', { program: programName, document: linked.document })}</span>{/if}
    {#if secondOpinion.file}<span class="sow-dim" data-testid="so-file">{tp('secondOpinion.resultsFrom', { file: secondOpinion.file })}</span>{/if}
    <span class="sow-sep"></span>
    {#if linked}
      <input bind:this={input} type="file" accept=".txt,.s2k,.$2k,.xlsx,.xls" hidden onchange={pick} data-testid="so-file-input" />
      <button type="button" class="sow-btn" onclick={() => input?.click()} disabled={busy} data-testid="so-load">{tp('secondOpinion.load', { program: programName })}</button>
      {#if secondOpinion.results}
        <button type="button" class="sow-btn" class:primary={!op || secondOpinion.stale} onclick={() => secondOpinion.compare()} disabled={busy} data-testid="so-compare">{t(op ? 'secondOpinion.compareAgain' : 'secondOpinion.compare')}</button>
      {/if}
      {#if op}<button type="button" class="sow-btn" onclick={download} data-testid="so-download">{t('secondOpinion.download')}</button>{/if}
    {/if}
    <button type="button" class="sow-btn sow-close" onclick={onclose} aria-label={t('secondOpinion.close')} data-testid="so-close">✕</button>
  </header>

  <div class="sow-body">
    {#if !linked}
      <p class="sow-empty" data-testid="so-no-model">{t('secondOpinion.needModel')}</p>
    {:else}
      {#if !secondOpinion.results}
        <p class="sow-intro" data-testid="so-intro">{tp('secondOpinion.intro', { program: programName })}</p>
        <p class="sow-note">{t('secondOpinion.exportHelp')}</p>
        <p class="sow-note">{t('secondOpinion.liveHelp')}</p>
      {/if}
      {#if secondOpinion.phase === 'reading'}<p class="sow-note" role="status">{t('secondOpinion.reading')}</p>{/if}
      {#if secondOpinion.phase === 'comparing'}<p class="sow-note" role="status" data-testid="so-comparing">{t('secondOpinion.comparing')}</p>{/if}
      {#if secondOpinion.error}
        <p class="sow-error" role="alert" data-testid="so-error">{t(`secondOpinion.error.${secondOpinion.error.reason}`)}{secondOpinion.error.detail ? ` ${secondOpinion.error.detail}` : ''}</p>
      {/if}
      {#if counts}
        <p class="sow-note" data-testid="so-counts">{tp('secondOpinion.counts', counts)}</p>
        {#if secondOpinion.results?.unitsAssumed}<p class="sow-warn">{t('secondOpinion.unitsAssumed')}</p>{/if}
        {#if secondOpinion.results?.skipped.length}<p class="sow-note">{tp('secondOpinion.skipped', { n: secondOpinion.results.skipped.reduce((s, x) => s + x.count, 0) })}</p>{/if}
      {/if}
      {#if op}
        {#if secondOpinion.stale}<p class="sow-warn" data-testid="so-stale">{t('secondOpinion.stale')}</p>{/if}
        <section class="sow-cards" aria-label={t('secondOpinion.summary')} data-testid="so-summary">
          {#each op.families as f (f.family)}
            <div class={`sow-card ${f.verdict ? `v-${f.verdict}` : 'v-none'}`} data-testid={`so-card-${f.family}`}>
              <span class="sow-card-h">{t(`secondOpinion.family.${f.family}`)}</span>
              {#if f.worst}
                <strong class="sow-card-v">{percent(f.worst.rel)}</strong>
                <span class="sow-card-s">{t(`secondOpinion.verdict.${f.verdict}`)} · {tp('secondOpinion.compared', { n: f.compared })}</span>
                <span class="sow-card-w">{[f.worst.case, f.worst.item, f.worst.component].filter(Boolean).join(' · ')}: {number.format(f.worst.theirs)} / {number.format(f.worst.ours)}</span>
              {:else}
                <span class="sow-card-s">{t('secondOpinion.notGiven')}</span>
              {/if}
            </div>
          {/each}
        </section>
        {#if op.unmatched.cases.length || op.unmatched.nodes || op.unmatched.members}
          <p class="sow-warn" data-testid="so-unmatched">{tp('secondOpinion.unmatched', { cases: op.unmatched.cases.length, nodes: op.unmatched.nodes, members: op.unmatched.members })}{op.unmatched.cases.length ? ` (${op.unmatched.cases.slice(0, 6).join(', ')})` : ''}</p>
        {/if}
        <section class="sow-built" data-testid="so-built">
          <span class="sow-card-h">{t('secondOpinion.builtTitle')}</span>
          <ul>
            <li>{tp('secondOpinion.built.diaphragms', { n: built.diaphragms })}</li>
            <li>{built.mass ? tp('secondOpinion.built.mass', { list: built.mass }) : t('secondOpinion.built.massSelf')}</li>
            <li>{tp('secondOpinion.built.shear', { n: built.shear })}</li>
            <li>{tp('secondOpinion.built.shells', { n: built.shells })}</li>
          </ul>
          <span class="sow-note">{t('secondOpinion.builtHint')}</span>
        </section>
        <SecondOpinionTables opinion={op} onselect={select} />
      {/if}
    {/if}
  </div>
</div>

<style>
  .sow { position: fixed; inset: 0; z-index: 1000; background: var(--st-surface); color: var(--st-text); display: flex; flex-direction: column; }
  .sow-head { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 8px 54px 8px 12px; border-bottom: 1px solid var(--st-hair); }
  .sow-sep { flex: 1; }
  .sow-dim { font-size: 0.72rem; color: var(--st-text-3); }
  .sow-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
  .sow-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .sow-btn:disabled { opacity: 0.5; cursor: default; }
  .sow-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .sow-close { position: absolute; top: 8px; right: 12px; min-width: 30px; }
  .sow-body { flex: 1; min-height: 0; overflow: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .sow-intro { margin: 0; font-size: 0.86rem; max-width: 72ch; }
  .sow-note, .sow-empty { margin: 0; font-size: 0.76rem; color: var(--st-text-3); max-width: 90ch; }
  .sow-warn { margin: 0; font-size: 0.76rem; color: var(--st-amber-text); }
  .sow-error { margin: 0; font-size: 0.76rem; color: var(--st-red-text); }
  .sow-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
  .sow-card { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 6px; border: 1px solid var(--st-hair); background: var(--st-surface-2); }
  .sow-card-h { font-size: 0.72rem; color: var(--st-text-2); font-weight: 600; }
  .sow-card-v { font-size: 1.15rem; font-variant-numeric: tabular-nums; }
  .sow-card-s { font-size: 0.72rem; color: var(--st-text-2); }
  .sow-card-w { font-size: 0.7rem; color: var(--st-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .v-agree .sow-card-v { color: var(--st-green-text); }
  .v-close .sow-card-v { color: var(--st-amber-text); }
  .v-differ .sow-card-v { color: var(--st-red-text); }
  .sow-built { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 6px; background: var(--st-surface-2); }
  .sow-built ul { margin: 0; padding-left: 18px; font-size: 0.76rem; }
</style>
