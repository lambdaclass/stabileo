<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { figure, saySize, sayStress, sayVolume } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { reply, today, withdraw, works } from '../../../lib/building/works/records';
  import { inForce, isDay, isIssue, isMeasure, isOpen, isPour, isRebar, recordState, type RecordItem } from '../../../lib/building/works/state';
  import { ruleFor } from '../../../lib/building/works/project-rule';
  import { sampleStatus, testResult } from '../../../lib/building/works/strength';
  import { REBAR_ITEMS } from '../../../lib/building/works/types';
  import { checkedLate, pourWatch } from '../../../lib/building/works/watch';
  import { worksUi, type Panel } from '../../../lib/building/works/ui.svelte';
  import WhoField from './WhoField.svelte';

  let { id, go }: { id: string; go: (p: Panel) => void } = $props();
  const b = $derived(currentBuilding()), d = $derived(works()), r = $derived(d.records.find((x) => x.id === id)), rule = $derived(ruleFor(d));
  const live = $derived(inForce(d.records, d.withdrawn).some((x) => x.id === id));
  const gone = $derived(d.withdrawn.find((w) => w.recordId === id));
  const newer = $derived(d.records.find((x) => x.replaces === id));
  const tests = $derived(inForce(d.tests, []));
  const date = (iso: string) => new Date(iso.length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const rec = $derived(r && isPour(r) ? recordState(r, d) : null);
  const watch = $derived(r && isPour(r) && live ? pourWatch(r, d) : null), late = $derived(r && isRebar(r) && live ? checkedLate(r, d) : []);
  let text = $state(''), reason = $state(''), undoing = $state(false);
  function answer(closes: boolean) { const p = reply(id, text, worksUi.who, closes); if (p) { uiStore.toast(t(`works.refused.${p}`), 'error'); return; } text = ''; worksUi.remember(); }
  function take() { const p = withdraw(id, reason, worksUi.who); if (p) uiStore.toast(t(`works.refused.${p}`), 'error'); else { undoing = false; reason = ''; } }
  function fix() { if (!r) return; worksUi.pick(r.elements.map((e) => e.uid).filter((u) => b.byUid.has(u))); go({ kind: r.kind === 'day' ? 'day' : 'pour', replaces: id }); }
</script>

{#if r}
  {#if gone}<p class="warn">{tp('works.withdrawn', { who: gone.by, d: date(gone.at), why: gone.reason })}</p>{:else if newer}<button class="line" onclick={() => go({ kind: 'record', id: newer.id })}>{t('works.replacedBy')}</button>{/if}
  <p class="sub">{date('date' in r ? r.date : r.at)} · {tp('works.recordedBy', { who: `${r.by}${r.role ? `, ${r.role}` : ''}` })}</p>
  <div class="els">{#each r.elements as e (e.uid)}<button onclick={() => { if (b.byUid.has(e.uid)) { worksUi.pick([e.uid]); go({ kind: 'element', uid: e.uid }); } }} disabled={!b.byUid.has(e.uid)}>{t(`bim.kind.${e.kind}`)} {e.mark}</button>{/each}</div>

  {#if watch}<div class="watch" data-testid="pour-watch">
    {#if watch.volume}<p class="warn">{tp(`works.watch.${watch.volume.sense}`, { p: Math.round(watch.volume.ratio * 100), a: sayVolume(r.kind === 'pour' ? r.deliveries.reduce((s, x) => s + x.volume, 0) : 0), b: sayVolume(r.elements.reduce((s, e) => s + e.volume, 0)) })}</p>{/if}
    {#if watch.noSteel.length}<p class="warn">{tp('works.watch.noSteel', { list: watch.noSteel.join(', ') })}</p>{/if}
    {#if watch.lateSteel.length}<p class="warn">{tp('works.watch.lateSteel', { list: watch.lateSteel.join(', ') })}</p>{/if}
  </div>{/if}
  {#if late.length}<p class="warn" data-testid="rebar-watch">{tp('works.watch.late', { list: late.join(', ') })}</p>{/if}
  {#if isPour(r)}
    <dl><dt>{t('works.strength')}</dt><dd>{sayStress(r.fc)}, {tp('works.atDays', { n: r.age })}</dd>{#if r.supplier}<dt>{t('works.supplier')}</dt><dd>{r.supplier}</dd>{/if}{#if r.sector}<dt>{t('works.sector')}</dt><dd>{r.sector}</dd>{/if}{#if r.weather}<dt>{t('works.weather')}</dt><dd>{r.weather}</dd>{/if}</dl>
    <p class="lb">{t('works.deliveries')}</p>
    {#each r.deliveries as x (x.id)}<p class="tick"><b>{x.ticket}</b> · {sayVolume(x.volume)}{x.time ? ` · ${x.time}` : ''}{x.slump !== undefined ? ` · ${t('works.slump')} ${saySize(x.slump)}` : ''}{x.temperature !== undefined ? ` · ${x.temperature} °C` : ''}{x.waterAdded ? ` · ${t('works.water')} ${x.waterAdded} l` : ''}</p>{/each}
    <p class="lb">{t('works.samples')}</p>
    {#each r.samples as s (s.id)}
      {@const st = sampleStatus(r, s.id, tests, rule, today())}
      <div class="card small" data-testid="sample-{s.mark}">
        <div class="head"><strong>{s.mark}</strong><em class={st.state}>{t(`works.sample.${st.state}`)}{!st.result ? ` · ${date(st.dueDate)}` : ''}</em></div>
        {#if s.elements?.length}<p class="sub">{s.elements.map((u) => r.elements.find((e) => e.uid === u)?.mark).join(', ')}</p>{/if}
        {#each tests.filter((x) => x.sampleId === s.id).sort((x, y) => x.date.localeCompare(y.date)) as x (x.id)}{@const q = testResult(x, r.date, rule)}<p>{tp('works.ageNow', { n: q.ageDays })}: <b>{sayStress(q.mean)}</b> <span class="sub">({x.specimens.map((v) => figure(v.strength, 'stress', 1)).join(' · ')}{q.state !== 'valid' ? `, ${t(`works.test.${q.state}`)}` : ''})</span></p>{/each}
        {#if live}<button onclick={() => go({ kind: 'test', sampleId: s.id })} data-testid="add-test-{s.mark}">{t('works.addTest')}</button>{/if}
      </div>
    {/each}
    {#if !r.samples.length}<p class="sub">{t('works.noSamples')}</p>{/if}
    {#if rec}<p class="lb">{t('works.recordTitle')}</p><ul>{#each Object.keys(rec) as RecordItem[] as k (k)}<li class:yes={rec[k]}>{rec[k] ? '✓' : '·'} {t(`works.item.${k}`)}</li>{/each}</ul>{#if rule.country === 'AR'}<p class="sub">{t('works.recordSource')}</p>{/if}{/if}
  {:else if isRebar(r)}
    <p class="res {r.result}">{t(`works.result.${r.result}`)}</p>
    <ul>{#each REBAR_ITEMS.filter((k) => r.items[k]) as k (k)}<li class:yes={r.items[k]!.result === 'ok'} class:no={r.items[k]!.result === 'bad'}>{r.items[k]!.result === 'ok' ? '✓' : r.items[k]!.result === 'bad' ? '✗' : '–'} {t(`works.rebar.${k}`)}{r.items[k]!.note ? `: ${r.items[k]!.note}` : ''}</li>{/each}</ul>
  {:else if isDay(r)}
    {#if r.weather || r.lostHours}<p class="sub">{[r.weather, r.lostHours ? `${t('works.day.lost')}: ${r.lostHours} h` : ''].filter(Boolean).join(' · ')}</p>{/if}
    {#if r.crew.length}<dl>{#each r.crew as c (c.trade)}<dt>{c.trade}</dt><dd>{c.count}</dd>{/each}<dt><b>{t('works.day.people')}</b></dt><dd><b>{r.crew.reduce((s, c) => s + c.count, 0)}</b></dd></dl>{/if}
    {#each [['work', r.work], ['equipment', r.equipment], ['incidents', r.incidents]] as [k, v] (k)}{#if v}<p class="lb">{t(`works.day.${k}`)}</p><p class="body">{v}</p>{/if}{/each}
  {:else if isMeasure(r)}
    <p>{date(r.from)} → {date(r.to)}</p>
    <button onclick={() => { worksUi.measure = r.id; worksUi.view = 'measures'; worksUi.panel = null; }}>{t('works.measure.open')}</button>
  {:else if isIssue(r)}
    <h4>{r.title}</h4>{#if r.text}<p class="body">{r.text}</p>{/if}
    <dl>{#if r.to}<dt>{t('works.to')}</dt><dd>{r.to}</dd>{/if}{#if r.due}<dt>{t('works.due')}</dt><dd>{date(r.due)}</dd>{/if}<dt>{t('works.state')}</dt><dd data-testid="issue-state">{t(isOpen(d, r) ? 'works.open' : 'works.closed')}</dd></dl>
    {#each d.replies[r.id] ?? [] as x (x.id)}<div class="card small"><p class="sub">{x.by} · {date(x.at)}{x.closes ? ` · ${t('works.closed')}` : ''}</p>{#if x.text}<p class="body">{x.text}</p>{/if}</div>{/each}
    {#if live && isOpen(d, r)}<label>{t('works.reply')}<textarea rows="3" bind:value={text} data-testid="reply-text"></textarea></label><WhoField /><div class="two"><button onclick={() => answer(false)} disabled={!text.trim()}>{t('works.answer')}</button><button class="go" onclick={() => answer(true)} data-testid="reply-close">{t('works.answerClose')}</button></div>{/if}
  {/if}
  {#if r.note}<p class="body">{r.note}</p>{/if}
  {#if live}
    <div class="foot">{#if isPour(r) || isDay(r)}<button class="link" onclick={fix}>{t('works.correct')}</button>{/if}<button class="link" onclick={() => (undoing = !undoing)}>{t('works.withdraw')}</button></div>
    {#if undoing}<label>{t('works.reason')}<input bind:value={reason} /></label><WhoField /><button class="no" onclick={take} disabled={!reason.trim()}>{t('works.withdraw')}</button>{/if}
  {/if}
{/if}

<style>
  .watch { display: grid; gap: 6px; } .watch:empty { display: none; }
  .els { display: flex; flex-wrap: wrap; gap: 5px; } .els button { border-radius: 99px; } h4 { margin: 0; font-size: 0.95rem; } .body { margin: 0; white-space: pre-wrap; font-size: 0.82rem; line-height: 1.5; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 0.79rem; color: var(--st-text-2); } .yes { color: var(--st-text); } .no:not(button) { color: var(--st-danger); }
  .tick { margin: 0; padding: 9px 11px; font-size: 0.79rem; line-height: 1.5; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .small { font-size: 0.79rem; } .small p { margin: 0; } .foot { display: flex; gap: 14px; border-top: 1px solid var(--st-hair); padding-top: 9px; }
  .res { margin: 0; padding: 8px 11px; border-left: 3px solid var(--st-ok); background: var(--st-surface-3); font-weight: 600; font-size: 0.83rem; } .res.rejected { border-color: var(--st-danger); }
  em { font-style: normal; font-size: 0.74rem; }
</style>
