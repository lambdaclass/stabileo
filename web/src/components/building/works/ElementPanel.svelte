<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { sayStress, sayVolume, volumeFigure } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { settleChange, today, works } from '../../../lib/building/works/records';
  import { concreteToBuild, inForce, isPour, statusOf } from '../../../lib/building/works/state';
  import { openWithStrength } from '../../../lib/building/works/recalculate';
  import { STATE_COLOUR, worksUi, type Panel } from '../../../lib/building/works/ui.svelte';
  import { isPending, walkData } from '../../../lib/building/walk/marks';
  import MarkRow from '../walk/MarkRow.svelte';
  import { buildingMode } from '../../../lib/building/mode.svelte';

  let { uid, go }: { uid: string; go: (p: Panel) => void } = $props();
  const b = $derived(currentBuilding()), d = $derived(works()), e = $derived(b.byUid.get(uid));
  const s = $derived(statusOf(uid, d, b, today()));
  const last = $derived([...inForce(d.records, d.withdrawn)].reverse().find((r) => r.elements.some((x) => x.uid === uid) && (isPour(r) || r.kind === 'progress' || r.kind === 'rebar')));
  const walk = $derived(walkData()), marks = $derived(walk.marks.filter((m) => isPending(m) && m.elements.some((x) => x.uid === uid)));
  const was = $derived(last?.elements.find((x) => x.uid === uid));
  const date = (iso: string) => new Date(iso.length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const history = $derived([...s.rebar, ...s.pours, ...s.progress, ...s.issues].sort((x, y) => y.at.localeCompare(x.at)));
  const low = $derived(s.samples.filter((x) => x.status.state === 'low' && x.status.result));
  const concrete = $derived(!!e && concreteToBuild(e));
  function tryStrength() {
    const v = Math.min(...low.map((x) => x.status.result!.mean)), uids = b.elements.filter((x) => statusOf(x.uid, d, b, today()).samples.some((q) => low.some((l) => l.sampleId === q.sampleId))).map((x) => x.uid), rounded = Math.round(v * 10) / 10;
    const r = openWithStrength(uids, rounded, tp('works.copyName', { n: modelStore.model.name || t('tabBar.newStructure'), f: sayStress(rounded) }), tp('works.measuredMaterial', { f: sayStress(rounded) }));
    if (!r) { uiStore.toast(t('works.refused.unknownConcrete'), 'error'); return; }
    uiStore.toast(tp('works.copyOpened', { f: sayStress(rounded), n: uids.length }), 'success');
    buildingMode.leave('pro');
  }
  function settle() { const r = settleChange(uid, worksUi.who); if (r) uiStore.toast(t(`works.refused.${r}`), 'error'); }
</script>

{#if e}
  <div class="state"><i style:background={STATE_COLOUR[s.state]}></i><strong data-testid="element-state">{t(`works.state.${s.state}`)}</strong>{#if s.openIssues}<span class="tag">{tp('works.openN', { n: s.openIssues })}</span>{/if}</div>
  <p class="sub">{b.levels.find((l) => l.id === e.levelId)?.name}{e.typeName ? ` · ${e.typeName}` : ''}{e.material ? ` · ${e.material}` : ''} · {sayVolume(e.volume)}</p>
  {#if s.blocked}<p class="warn" role="status">{t('works.blocked')}</p>{/if}
  {#if marks.length}<p class="lb">{t('works.view.marks')}</p>{#each marks as m (m.id)}<MarkRow {m} d={walk} {b} onopen={() => go({ kind: 'mark', id: m.id })} />{/each}{/if}
  {#if s.changed === 'changed'}
    <div class="change" role="status" data-testid="element-changed"><p><b>{t('works.changedTitle')}</b> {tp('works.changedText', { d: last ? date(('date' in last ? last.date : last.at)) : '' })}</p>{#if was && Math.abs(was.volume - e.volume) > 5e-4}<p class="sub">{tp('works.changedVolume', { a: volumeFigure(was.volume), b: sayVolume(e.volume) })}</p>{/if}<div class="row"><button onclick={() => go({ kind: 'issue' })}>{t('works.askDesigner')}</button><button onclick={settle} data-testid="settle-change">{t('works.settle')}</button></div></div>
  {/if}
  {#if low.length}
    <div class="change low"><p><b>{t('works.lowTitle')}</b> {low.map((x) => `${x.mark}: ${sayStress(x.status.result!.mean)}`).join(', ')}.</p><p class="sub">{t('works.lowText')}</p><button class="go" onclick={tryStrength} data-testid="try-strength">{t('works.tryStrength')}</button></div>
  {/if}
  <div class="acts">
    {#if concrete}<button onclick={() => go({ kind: 'rebar' })} data-testid="act-rebar">{t('works.act.rebar')}</button><button class:go={!s.pours.length} onclick={() => go({ kind: 'pour' })} data-testid="act-pour">{t('works.act.pour')}</button>{:else}<button class="go" onclick={() => go({ kind: 'progress' })} data-testid="act-progress">{t('works.act.progress')}</button>{/if}
    <button onclick={() => go({ kind: 'issue' })} data-testid="act-issue">{t('works.act.issue')}</button>
  </div>
  {#if s.samples.length}
    <p class="lb">{t('works.samples')}</p>
    {#each s.samples as x (x.sampleId)}<button class="line" onclick={() => go(x.status.result && x.status.state !== 'void' ? { kind: 'record', id: x.pour.id } : { kind: 'test', sampleId: x.sampleId })}><span>{x.mark}</span><span>{x.status.result ? sayStress(x.status.result.mean) : x.status.early ? tp('works.earlyAt', { f: sayStress(x.status.early.mean), n: x.status.early.ageDays }) : date(x.status.dueDate)}</span><em class={x.status.state}>{t(`works.sample.${x.status.state}`)}</em></button>{/each}
  {/if}
  <p class="lb">{t('works.history')}</p>
  {#each history as r (r.id)}<button class="line" onclick={() => go({ kind: 'record', id: r.id })}><span>{tp(`works.recordN.${r.kind}`, { n: r.number })}</span><span>{r.kind === 'rebar' ? t(`works.result.${r.result}`) : r.kind === 'progress' ? t(`works.state.${r.state}`) : r.kind === 'pour' ? sayStress(r.fc) : r.title}</span><em>{date('date' in r ? r.date : r.at)}</em></button>{/each}
  {#if !history.length}<p class="sub">{t('works.noHistory')}</p>{/if}
{/if}

<style>
  .state { display: flex; align-items: center; gap: 9px; font-size: 0.95rem; } .state i { width: 15px; height: 15px; border-radius: 4px; border: 1px solid var(--st-hair-strong); }
  .tag { margin-left: auto; font-size: 0.72rem; padding: 2px 8px; border-radius: 99px; background: var(--st-warn-bg); color: var(--st-warn); }
  .change { padding: 10px 12px; border: 1px solid var(--st-warn); border-radius: var(--st-radius); display: grid; gap: 7px; font-size: 0.8rem; } .change p { margin: 0; } .low { border-color: var(--st-danger); }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; } .acts button:last-child:nth-child(odd) { grid-column: 1 / -1; }
</style>
