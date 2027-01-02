<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { saveFile } from '../../../lib/export/save-file';
  import { dateSaid, today } from '../../../lib/building/works/records';
  import { addDays, currentSchedule } from '../../../lib/building/works/schedule';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import { fileOf } from '../../../lib/building/walk/files';
  import { givenTo, openWalk, walkData } from '../../../lib/building/walk/marks';
  import { marksToSend } from '../../../lib/building/walk/report-data';
  import { makeReport, reportProblem, type ReportDraft } from '../../../lib/building/walk/report';
  import type { Report } from '../../../lib/building/walk/types';
  import WhoField from '../works/WhoField.svelte';

  let { walkId = '', ready }: { walkId?: string; ready: boolean } = $props();
  const d = $derived(walkData()), closed = $derived(d.walks.filter((w) => w.closedAt)), made = $derived([...(d.reports ?? [])].reverse()), open = $derived(openWalk(d));
  let kind = $state<'marks' | 'progress'>('marks'), which = $state(''), to = $state(''), until = $state(today()), from = $state(''), note = $state(''), withMarks = $state(true), busy = $state('');
  $effect(() => { which = walkId; });
  const lastTo = $derived(made.find((r) => r.kind === 'progress')?.until);
  $effect(() => { from = lastTo ? addDays(lastTo, 1) : currentSchedule()?.start ?? addDays(today(), -30); });
  const draft = $derived<ReportDraft>(kind === 'marks' ? { kind, note, ...(which ? { walkId: which } : {}), ...(to ? { to } : {}) } : { kind, note, from, until, withMarks });
  const people = $derived([...new Set(marksToSend(d, which ? { walkId: which } : {}).map(givenTo).filter(Boolean))].sort());
  $effect(() => { if (to && !people.includes(to)) to = ''; });
  const count = $derived(kind === 'marks' ? marksToSend(d, { ...(which ? { walkId: which } : {}), ...(to ? { to } : {}) }).length : 0);
  const said = (p: string) => t(p === 'by' || p === 'date' ? `works.refused.${p}` : p === 'notKept' ? 'works.plansRefused.notKept' : 'works.report.empty');

  async function make(e: SubmitEvent) {
    e.preventDefault();
    const wrong = reportProblem(draft, worksUi.who);
    if (wrong) { uiStore.toast(said(wrong), 'error'); return; }
    busy = '…'; worksUi.remember();
    try {
      const r = await makeReport(draft, worksUi.who, (n, of) => { busy = `${n} / ${of}`; });
      if ('problem' in r) { uiStore.toast(said(r.problem), 'error'); return; }
      note = '';
      uiStore.toast(r.missing ? tp('works.report.missing', { n: r.missing }) : tp('works.report.done', { n: r.report.number }), r.missing ? 'info' : 'success');
      await hand(r.report, false);
    } catch { uiStore.toast(t('works.report.failed'), 'error'); } finally { busy = ''; }
  }
  const shares = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] });
  async function hand(r: Report, share: boolean) {
    const b = await fileOf(r.file).catch(() => null);
    if (!b) { uiStore.toast(t('works.plans.elsewhere'), 'error'); return; }
    if (share) { try { await navigator.share({ files: [new File([b], r.name, { type: 'application/pdf' })], title: r.name.replace(/\.pdf$/, '') }); } catch (e) { if ((e as Error).name !== 'AbortError') saveFile(r.name, () => b); } return; }
    saveFile(r.name, () => b);
  }
</script>

<form onsubmit={make} data-testid="report-form">
  {#if ready}<div class="kinds" role="radiogroup" aria-label={t('works.panel.report')}>{#each ['marks', 'progress'] as const as k (k)}<button type="button" role="radio" aria-checked={kind === k} class:on={kind === k} onclick={() => (kind = k)} data-testid="report-{k}">{t(k === 'marks' ? 'works.report.forBuilder' : 'works.report.forClient')}</button>{/each}</div>{/if}
  {#if kind === 'marks'}
    <label>{t('works.report.which')}<select bind:value={which} data-testid="report-walk"><option value="">{t('works.report.pending')}</option>{#each [...closed].reverse() as w (w.id)}<option value={w.id}>{tp('works.walk.n', { n: w.number })} · {dateSaid(w.at, i18n.locale)}</option>{/each}</select></label>
    {#if people.length}<label>{t('works.mark.to')}<select bind:value={to} data-testid="report-to"><option value="">{t('works.mark.anyone')}</option>{#each people as p (p)}<option value={p}>{p}</option>{/each}</select></label>{/if}
    <p class="sub" data-testid="report-count">{count ? tp('works.walk.marks', { n: count }) : t('works.report.empty')}</p>
    {#if open}<p class="sub">{t('works.report.openWalk')}</p>{/if}
  {:else}
    <div class="two"><label>{t('works.measure.from')}<input type="date" bind:value={from} max={until} data-testid="report-from" /></label><label>{t('works.measure.to')}<input type="date" bind:value={until} max={today()} data-testid="report-until" /></label></div>
    <label class="ck"><input type="checkbox" bind:checked={withMarks} />{t('works.report.withMarks')}</label>
  {/if}
  <label>{t('works.report.intro')}<textarea rows="3" bind:value={note} data-testid="report-note"></textarea></label>
  <WhoField />
  <button class="go" disabled={!!busy || (kind === 'marks' && !count)} data-testid="report-make">{busy || t('works.report.make')}</button>
</form>
{#if made.length}
  <p class="lb">{t('works.report.made')}</p>
  {#each made as r (r.id)}<div class="card" data-testid="report-row"><b>{r.number}. {t(`works.report.${r.kind}`)}</b><p class="sub">{[r.to, dateSaid(r.at, i18n.locale), r.by].filter(Boolean).join(' · ')}</p><div class="row"><button onclick={() => hand(r, false)}>PDF</button>{#if shares}<button onclick={() => hand(r, true)}>{t('works.report.share')}</button>{/if}</div></div>{/each}
{/if}

<style>
  .kinds { display: flex; gap: 6px; } .kinds button { flex: 1; } .on { background: var(--st-selected-bg) !important; color: var(--st-accent) !important; border-color: var(--st-accent) !important; font-weight: 600; }
  b { font-size: 0.84rem; } .row { display: flex; gap: 8px; }
</style>
