<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { ask } from '../../../lib/store/ask.svelte';
  import { siteData } from '../../../lib/store/site.svelte';
  import { recordProgress, today } from '../../../lib/building/works/records';
  import { addDays, currentSchedule, dropPhase, putPhase } from '../../../lib/building/works/schedule';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import WhoField from './WhoField.svelte';

  let { id, onsaved, onclosed }: { id?: string; onsaved: (id: string) => void; onclosed: () => void } = $props();
  const plan = $derived(currentSchedule()), row = $derived(plan?.rows.find((r) => r.phase.id === id));
  const was = untrack(() => siteData().phases.find((p) => p.id === id)), ends = untrack(() => plan?.rows.map((r) => r.end).sort().at(-1));
  let name = $state(was?.name ?? ''), start = $state(was?.start ?? ends ?? today()), days = $state(was?.days ?? 10), follow = $state(true), on = $state(today());
  const date = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const end = $derived(/^\d{4}-\d{2}-\d{2}$/.test(start) && days >= 1 ? addDays(start, Math.round(days)) : null);
  function save(e: SubmitEvent) {
    e.preventDefault();
    const r = putPhase({ ...(was ? { id: was.id } : {}), name, start, days: Math.round(days) }, follow);
    if ('problem' in r) uiStore.toast(t(`works.plan.refused.${r.problem}`), 'error'); else { uiStore.toast(t('works.plan.saved'), 'success'); onsaved(r.id); }
  }
  function mark(state: 'started' | 'done') {
    const r = recordProgress({ elements: [], date: on, state, phaseId: id! }, worksUi.who);
    if ('problem' in r) uiStore.toast(t(`works.refused.${r.problem}`), 'error'); else { worksUi.remember(); uiStore.toast(t('works.plan.saved'), 'success'); }
  }
  async function drop() { if (await ask(t('works.plan.dropAsk'))) { dropPhase(id!); onclosed(); } }
  function see() { worksUi.many = true; worksUi.pick(row!.uids); worksUi.view = 'space'; onclosed(); }
</script>

<form onsubmit={save} data-testid="phase-form">
  <label>{t('works.name')}<input bind:value={name} required data-testid="phase-name" /></label>
  <div class="two"><label>{t('works.plan.start')}<input type="date" bind:value={start} required data-testid="phase-start" /></label><label>{t('works.days')}<input type="number" min="1" max="3650" bind:value={days} required data-testid="phase-days" /></label></div>
  {#if end}<p class="sub">{tp('works.plan.endsOn', { d: date(end) })}</p>{/if}
  {#if was}<label class="ck"><input type="checkbox" bind:checked={follow} />{t('works.plan.follow')}</label>{/if}
  <button class="go" data-testid="phase-save">{t('works.save')}</button>
</form>
{#if row}
  <dl><dt>{t('works.plan.done')}</dt><dd>{(row.done * 100).toFixed(0)} %{row.uids.length ? `, ${tp('works.plan.builtOf', { a: row.built, b: row.uids.length })}` : ''}</dd>{#if row.started}<dt>{t('works.plan.started')}</dt><dd>{date(row.started)}</dd>{/if}{#if row.finished}<dt>{t('works.plan.finished')}</dt><dd>{date(row.finished)}</dd>{:else if row.expected > row.end}<dt>{t('works.plan.expected')}</dt><dd>{date(row.expected)}</dd>{/if}{#if row.agreed}<dt>{t('works.plan.agreed')}</dt><dd>{date(row.agreed.start)} → {date(row.agreed.end)}</dd>{/if}</dl>
  {#if row.uids.length}<button onclick={see} data-testid="phase-see">{tp('works.plan.see', { n: row.uids.length })}</button>
  {:else}
    <p class="lb">{t('works.plan.byHand')}</p><p class="sub">{t('works.plan.byHandTip')}</p>
    <label>{t('works.date')}<input type="date" bind:value={on} max={today()} /></label><WhoField />
    <div class="two"><button onclick={() => mark('started')}>{t('works.markStarted')}</button><button class="go" onclick={() => mark('done')} data-testid="phase-done">{t('works.markDone')}</button></div>
  {/if}
  <button class="link" onclick={drop}>{t('works.plan.drop')}</button>
{/if}
