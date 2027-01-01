<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { sayLength } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { plannedRebar } from '../../../lib/building/works/rebar-plan';
  import { recordRebar, today, works } from '../../../lib/building/works/records';
  import { REBAR_ITEMS, type ItemResult, type RebarItem } from '../../../lib/building/works/types';
  import { pouredBefore } from '../../../lib/building/works/watch';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import ElementChips from './ElementChips.svelte';
  import WhoField from './WhoField.svelte';

  let { onsaved }: { onsaved: (id: string) => void } = $props();
  const b = $derived(currentBuilding());
  const chosen = $derived([...worksUi.selected].map((u) => b.byUid.get(u)).filter((e): e is NonNullable<typeof e> => !!e));
  const plans = $derived(chosen.slice(0, 12).flatMap((e) => (e.piece ? [{ mark: e.mark, ...plannedRebar(e.piece) }] : [])));
  let date = $state(today()), note = $state('');
  let items = $state<Partial<Record<RebarItem, { result: ItemResult; note?: string }>>>({});
  const late = $derived(pouredBefore([...worksUi.selected], date, works()));
  const bad = $derived(REBAR_ITEMS.filter((k) => items[k]?.result === 'bad'));
  const left = $derived(REBAR_ITEMS.filter((k) => !items[k]));

  function save(result: 'released' | 'rejected') {
    if (result === 'released' && left.length) { uiStore.toast(tp('works.leftToCheck', { n: left.length }), 'error'); return; }
    const r = recordRebar({ elements: [...worksUi.selected], date, items: $state.snapshot(items), result, note }, worksUi.who);
    if ('problem' in r) { uiStore.toast(t(r.problem === 'order' ? 'works.refused.faulty' : `works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(r.id);
  }
</script>

<form onsubmit={(e) => e.preventDefault()} data-testid="rebar-form">
  <p class="lb">{t('works.elements')}</p>
  <ElementChips />
  <p class="lb">{t('works.designed')}</p>
  {#each plans as p (p.mark)}
    <details class="card" open={plans.length === 1}><summary>{p.mark}</summary>
      {#if p.outdated}<p class="warn">{t('works.rebarOutdated')}</p>{/if}
      {#each p.text as x, i (i)}<p class="mono">{x}</p>{/each}
      {#if p.bars.length}<table><thead><tr><th>{t('bim.mark')}</th><th>Ø</th><th>{t('bim.count')}</th><th>{t('bim.length')}</th></tr></thead><tbody>{#each p.bars as q (q.mark)}<tr><td>{q.mark}</td><td>{q.diameterMm}</td><td>{q.quantity}</td><td>{sayLength(q.length)}</td></tr>{/each}</tbody></table>{/if}
      {#if !p.bars.length && !p.text.length}<p class="sub">{t('works.noRebar')}</p>{/if}
    </details>
  {/each}
  <div class="two"><label>{t('works.date')}<input type="date" bind:value={date} max={today()} required /></label></div>
  {#if late.length}<p class="warn" role="status" data-testid="rebar-late">{tp('works.watch.late', { list: late.join(', ') })}</p>{/if}
  <p class="lb">{t('works.checklist')}</p>
  <ul>
    {#each REBAR_ITEMS as k (k)}
      <li class:bad={items[k]?.result === 'bad'}>
        <span>{t(`works.rebar.${k}`)}</span>
        <div class="tri" role="radiogroup" aria-label={t(`works.rebar.${k}`)}>{#each ['ok', 'bad', 'na'] as const as r (r)}<button type="button" role="radio" aria-checked={items[k]?.result === r} class={r} onclick={() => (items[k] = { ...items[k], result: r })} data-testid="rebar-{k}-{r}">{t(`works.item3.${r}`)}</button>{/each}</div>
        {#if items[k]?.result === 'bad'}<input placeholder={t('works.whatIsWrong')} value={items[k]?.note ?? ''} oninput={(e) => (items[k] = { result: 'bad', note: e.currentTarget.value })} />{/if}
      </li>
    {/each}
  </ul>
  <button type="button" class="link" onclick={() => { for (const k of left) items[k] = { result: 'ok' }; }} data-testid="rebar-all-ok">{t('works.restOk')}</button>
  <label>{t('works.note')}<textarea rows="2" bind:value={note}></textarea></label>
  <WhoField />
  <div class="two"><button type="button" class="go" disabled={!chosen.length || bad.length > 0} onclick={() => save('released')} data-testid="rebar-release">{t('works.release')}</button><button type="button" class="no" disabled={!chosen.length} onclick={() => save('rejected')} data-testid="rebar-reject">{t('works.reject')}</button></div>
</form>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  li { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 6px 10px; padding: 6px 0; border-bottom: 1px solid var(--st-hair); font-size: 0.8rem; } li input { grid-column: 1 / -1; }
  .tri { display: flex; } .tri button { min-width: 48px; border-radius: 0; } .tri button + button { border-left: none; }
  .ok[aria-checked='true'] { background: var(--st-ok); color: var(--st-bg); border-color: var(--st-ok); } .bad[aria-checked='true'] { background: var(--st-danger); color: var(--st-bg); border-color: var(--st-danger); } .na[aria-checked='true'] { background: var(--st-text-3); color: var(--st-bg); }
  .mono { font-family: var(--st-mono); font-size: 0.74rem; margin: 6px 0 0; word-break: break-word; } summary { cursor: pointer; font-weight: 600; font-size: 0.8rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.76rem; margin-top: 6px; } th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--st-hair); }
</style>
