<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { refusal } from '../../../lib/building/walk/say';
  import type { Panel } from '../../../lib/building/works/ui.svelte';
  import { closeWalk, editWalk, isBlank, marksOf, walkData } from '../../../lib/building/walk/marks';
  import MarkRow from './MarkRow.svelte';

  let { id, go }: { id: string; go: (p: Panel | null) => void } = $props();
  const d = $derived(walkData()), w = $derived(d.walks.find((x) => x.id === id)), marks = $derived(marksOf(id, d)), b = $derived(currentBuilding());
  const blank = $derived(marks.filter(isBlank).length);
  const edit = (patch: Parameters<typeof editWalk>[1]) => { const r = editWalk(id, patch); if (r) uiStore.toast(refusal(r), 'error'); };
  function close() {
    const r = closeWalk(id);
    if ('problem' in r) { uiStore.toast(refusal(r.problem), 'error'); return; }
    uiStore.toast(tp('works.walk.closed', { n: r.kept }), 'success');
    if (!walkData().walks.some((x) => x.id === id)) go(null);
  }
</script>

{#if w}
  <p class="sub">{w.by}{w.role ? `, ${w.role}` : ''} · {new Date(w.at).toLocaleString(i18n.locale, { dateStyle: 'short', timeStyle: 'short' })}{w.closedAt ? ` – ${new Date(w.closedAt).toLocaleTimeString(i18n.locale, { timeStyle: 'short' })}` : ''}</p>
  {#if w.closedAt}
    <dl>{#if w.present}<dt>{t('works.walk.present')}</dt><dd>{w.present}</dd>{/if}{#if w.weather}<dt>{t('works.weather')}</dt><dd>{w.weather}</dd>{/if}{#if w.note}<dt>{t('works.note')}</dt><dd>{w.note}</dd>{/if}</dl>
  {:else}
    <label>{t('works.walk.present')}<input value={w.present ?? ''} onchange={(e) => edit({ present: e.currentTarget.value.trim() })} data-testid="walk-present" /></label>
    <label>{t('works.weather')}<input value={w.weather ?? ''} onchange={(e) => edit({ weather: e.currentTarget.value.trim() })} /></label>
    <label>{t('works.note')}<textarea rows="2" value={w.note ?? ''} onchange={(e) => edit({ note: e.currentTarget.value.trim() })}></textarea></label>
  {/if}
  <p class="lb">{tp('works.walk.marks', { n: marks.length })}</p>
  {#each marks as m (m.id)}<MarkRow {m} {d} {b} onopen={() => go({ kind: 'mark', id: m.id })} />{/each}
  {#if w.closedAt}<button class="go" onclick={() => go({ kind: 'report', walkId: w.id })} data-testid="walk-report">{t('works.report.make')}</button>{:else}
    {#if blank}<p class="sub">{tp('works.walk.blank', { n: blank })}</p>{/if}
    <p class="sub">{t('works.walk.closeTip')}</p>
    <button class="go" onclick={close} data-testid="walk-close">{t('works.walk.close')}</button>
  {/if}
{/if}
