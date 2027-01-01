<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { untrack } from 'svelte';
  import { uiStore } from '../../../lib/store';
  import { recordDay, today, works } from '../../../lib/building/works/records';
  import { gist } from '../../../lib/building/works/listings';
  import { inForce, isDay } from '../../../lib/building/works/state';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import WhoField from './WhoField.svelte';

  let { replaces, onsaved }: { replaces?: string; onsaved: (id: string) => void } = $props();
  const d = $derived(works()), live = $derived(inForce(d.records, d.withdrawn));
  const was = untrack(() => d.records.find((r) => r.id === replaces && isDay(r))), old = was && isDay(was) ? was : undefined;
  const before = untrack(() => live.filter(isDay).sort((a, b) => b.date.localeCompare(a.date))[0]);
  let date = $state(old?.date ?? today()), weather = $state(old?.weather ?? ''), work = $state(old?.work ?? ''), equipment = $state(old?.equipment ?? ''), incidents = $state(old?.incidents ?? ''), lost = $state<number | null>(old?.lostHours ?? null);
  let crew = $state<Array<{ trade: string; count: number | null }>>((old ?? before)?.crew.map((c) => ({ ...c })) ?? [{ trade: '', count: null }]);
  const words = { tr: tp, date: (x: string) => x, today: today() };
  const same = $derived(live.filter((r) => !isDay(r) && ('date' in r ? r.date : r.at.slice(0, 10)) === date));
  const trades = $derived([...new Set(live.filter(isDay).flatMap((r) => r.crew.map((c) => c.trade)))]);
  const people = $derived(crew.reduce((s, c) => s + (c.count ?? 0), 0));
  function save(e: SubmitEvent) {
    e.preventDefault();
    const r = recordDay({ date, weather, work, equipment, incidents, crew: crew.map((c) => ({ trade: c.trade, count: c.count ?? 0 })), ...(lost ? { lostHours: lost } : {}) }, worksUi.who, replaces);
    if ('problem' in r) { uiStore.toast(t(`works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(r.id);
  }
</script>

<form onsubmit={save} data-testid="day-form">
  <div class="two"><label>{t('works.date')}<input type="date" bind:value={date} max={today()} required data-testid="day-date" /></label><label>{t('works.weather')}<input bind:value={weather} placeholder={t('works.weatherHint')} /></label></div>
  <p class="lb">{t('works.day.crew')}{people ? ` · ${tp('works.day.peopleN', { n: people })}` : ''}</p>
  {#each crew as c, i (i)}<div class="crew"><input bind:value={c.trade} list="works-trades" placeholder={t('works.day.trade')} aria-label={t('works.day.trade')} data-testid="day-trade-{i}" /><input type="number" min="0" step="1" bind:value={c.count} aria-label={t('works.day.people')} placeholder="0" data-testid="day-count-{i}" /><button type="button" onclick={() => crew.splice(i, 1)} aria-label={t('bim.delete')}>×</button></div>{/each}
  <datalist id="works-trades">{#each trades as x (x)}<option value={x}></option>{/each}</datalist>
  <button type="button" onclick={() => crew.push({ trade: '', count: null })}>{t('works.day.addTrade')}</button>
  <label>{t('works.day.work')}<textarea rows="3" bind:value={work} data-testid="day-work"></textarea></label>
  {#if same.length}<div class="card"><p class="sub">{t('works.day.same')}</p>{#each same as r (r.id)}<p class="rec"><b>{tp(`works.recordN.${r.kind}`, { n: r.number })}</b> {gist(r, d, words)}</p>{/each}</div>{/if}
  <label>{t('works.day.equipment')}<input bind:value={equipment} /></label>
  <label>{t('works.day.incidents')}<textarea rows="2" bind:value={incidents}></textarea></label>
  <label>{t('works.day.lost')} (h)<input type="number" min="0" max="24" step="0.5" bind:value={lost} /></label>
  <WhoField />
  <button class="go" data-testid="day-save">{t(replaces ? 'works.saveFix' : 'works.day.save')}</button>
</form>

<style>.crew { display: grid; grid-template-columns: 1fr 84px 40px; gap: 7px; } .rec { margin: 0; font-size: 0.78rem; line-height: 1.45; }</style>
