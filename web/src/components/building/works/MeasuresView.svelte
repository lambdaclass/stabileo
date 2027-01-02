<script lang="ts">
  import { cardTable } from '../../../lib/ui/card-table';
  import { untrack } from 'svelte';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { today, works } from '../../../lib/building/works/records';
  import { linesOf, periodTo, recordMeasure, withoutBars } from '../../../lib/building/works/measure';
  import { itemName, measured, measureUnit } from '../../../lib/building/works/listings';
  import { inForce, isMeasure } from '../../../lib/building/works/state';
  import type { Measure, MeasureLine } from '../../../lib/building/works/types';
  import { steelCurrent, takeSteel } from '../../../lib/building/works/steel';
  import { worksUi, type Panel } from '../../../lib/building/works/ui.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import WhoField from './WhoField.svelte';

  let { go, save }: { go: (p: Panel) => void; save: (m: Measure, format: 'pdf' | 'xlsx') => void } = $props();
  const d = $derived(works()), b = $derived(currentBuilding());
  const list = $derived(inForce(d.records, d.withdrawn).filter(isMeasure).sort((x, y) => y.to.localeCompare(x.to)));
  const open = $derived(list.find((m) => m.id === worksUi.measure));
  let to = $state(today()), note = $state(''), held = $state<Record<string, string>>({});
  const valid = $derived(/^\d{4}-\d{2}-\d{2}$/.test(to)), p = $derived(valid ? periodTo(to, d, b) : null);
  // The bars come from PRO's sheets by themselves whenever the project is solved and designed.
  $effect(() => { void b; untrack(takeSteel); });
  const bare = $derived(p ? withoutBars(p.built.filter((x) => !isHeld(x.element.uid, x.hold)).map((x) => x.element)) : []);
  const reasonOf = (uid: string, hold: string | null) => held[uid] ?? (hold ? t(`works.measure.hold.${hold}`) : '');
  const isHeld = (uid: string, hold: string | null) => (uid in held ? held[uid] !== '' : !!hold);
  const lines = $derived(p ? linesOf(p.built.filter((x) => !isHeld(x.element.uid, x.hold)).map((x) => x.element), p.before, b, undefined, p.owed) : []);
  const byReason = (held: ReadonlyArray<{ mark: string; reason: string }>) => [...held.reduce((m, h) => m.set(h.reason, [...(m.get(h.reason) ?? []), h.mark]), new Map<string, string[]>())];
  const date = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  function sign() {
    const r = recordMeasure({ to, note, held: new Map(p!.built.filter((x) => isHeld(x.element.uid, x.hold)).map((x) => [x.element.uid, reasonOf(x.element.uid, x.hold)])) }, worksUi.who);
    if ('problem' in r) { uiStore.toast(t(`works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); worksUi.measure = r.id; held = {}; note = '';
  }
</script>

{#snippet sheet(ls: readonly MeasureLine[])}
  <div class="wrap"><table class="st-cards" use:cardTable data-testid="measure-sheet"><thead><tr><th>{t('works.measure.item')}</th><th>{t('bim.type')}</th><th>{t('works.measure.unit')}</th><th class="n">{t('works.measure.total')}</th><th class="n">{t('works.measure.before')}</th><th class="n">{t('works.measure.now')}</th><th class="n">{t('works.measure.sum')}</th><th class="n">%</th></tr></thead>
    <tbody>{#each ls as l (l.key)}<tr class:quiet={l.now < 1e-9}>{#each itemName(l, tp) as x, i (i)}<td class:nm={i === 0}>{x}</td>{/each}<td>{measureUnit(l.unit)}</td><td class="n">{measured(l.total, l.unit)}</td><td class="n">{measured(l.before, l.unit)}</td><td class="n"><b>{measured(l.now, l.unit)}</b></td><td class="n">{measured(l.before + l.now, l.unit)}</td><td class="n">{l.total > 1e-9 ? (((l.before + l.now) / l.total) * 100).toFixed(1) : '—'}</td></tr>{/each}</tbody></table></div>
{/snippet}

<div class="view" data-testid="works-measures">
  <nav><button class="line" class:on={!open} onclick={() => (worksUi.measure = '')} data-testid="measure-new"><span>{t('works.measure.new')}</span></button>{#each list as m (m.id)}<button class="line" class:on={open?.id === m.id} onclick={() => (worksUi.measure = m.id)} data-testid="measure-row"><span>{tp('works.recordN.measure', { n: m.number })}<small>{date(m.from)} → {date(m.to)}</small></span></button>{/each}</nav>
  {#if open}
    <section>
      <div class="head"><h3>{tp('works.measure.title', { n: open.number, a: date(open.from), b: date(open.to) })}</h3><div class="btns"><button onclick={() => save(open, 'pdf')} data-testid="measure-pdf">PDF</button><button onclick={() => save(open, 'xlsx')} data-testid="measure-xlsx">XLSX</button><button onclick={() => go({ kind: 'record', id: open.id })}>{t('works.detail')}</button></div></div>
      <p class="sub">{tp('works.recordedBy', { who: open.role ? `${open.by}, ${open.role}` : open.by })}</p>
      {@render sheet(open.lines)}
      {#each byReason(open.held) as [reason, marks] (reason)}<p class="sub">{t('works.measure.held')}: <b>{marks.join(', ')}</b>. {reason}</p>{/each}
    </section>
  {:else}
    <section class="wf2">
      <div class="head"><h3>{t('works.measure.new')}</h3><InfoTip text={t('works.measure.tip')} /></div>
      <label class="to">{t('works.measure.to')}<input type="date" bind:value={to} max={today()} data-testid="measure-to" /></label>
      {#if p}
        <p class="sub">{p.to < p.from ? t('works.refused.period') : tp('works.measure.range', { a: date(p.from), b: date(p.to) })}</p>
        {#if p.built.length}
          <p class="lb">{tp('works.measure.built', { n: p.built.length })}</p>
          <ul>{#each p.built as x (x.element.uid)}{@const out = isHeld(x.element.uid, x.hold)}<li class:out><label class="ck"><input type="checkbox" checked={!out} onchange={(e) => { held[x.element.uid] = e.currentTarget.checked ? '' : t('works.measure.hold.other'); }} data-testid="measure-{x.element.mark}" />{t(`bim.kind.${x.element.kind}`)} {x.element.mark}</label><span class="sub">{date(x.on)}</span>{#if out}<input value={reasonOf(x.element.uid, x.hold)} oninput={(e) => { held[x.element.uid] = e.currentTarget.value || ' '; }} aria-label={t('works.reason')} />{/if}</li>{/each}</ul>
        {:else}<p class="sub">{t('works.measure.none')}</p>{/if}
        {@render sheet(lines)}
        {#if p.owed.length}<p class="sub" data-testid="measure-owed">{tp('works.measure.owed', { n: p.owed.length })}</p>{/if}
        {#if !d.steel && (bare.length || list.length)}<p class="warn" data-testid="measure-bare">{t('works.measure.noSteel')}</p>
        {:else if bare.length}<p class="warn" data-testid="measure-bare">{tp('works.measure.bare', { list: bare.slice(0, 12).map((e) => e.mark).join(', ') + (bare.length > 12 ? '…' : '') })}</p>
        {:else if d.steel && !steelCurrent()}<p class="warn">{t('works.measure.oldSteel')}</p>{/if}
        <label>{t('works.note')}<textarea rows="2" bind:value={note}></textarea></label>
        <WhoField />
        <button class="go" onclick={sign} disabled={p.to < p.from} data-testid="measure-save">{t('works.measure.save')}</button>
      {/if}
    </section>
  {/if}
</div>

<style>
  .view { flex: 1; overflow: auto; padding: 16px; display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 14px; align-content: start; align-items: start; } nav { display: grid; gap: 6px; } nav .on { border-color: var(--st-accent); }
  section { background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; } h3 { margin: 0; font-family: var(--st-display); font-size: 0.95rem; } .head { display: flex; justify-content: flex-start !important; flex-wrap: wrap; align-items: center; gap: 8px; } .btns { margin-left: auto; display: flex; gap: 6px; } .to { max-width: 200px; }
  ul { list-style: none; margin: 0; padding: 0; max-height: 300px; overflow: auto; border: 1px solid var(--st-hair); border-radius: var(--st-radius); } li { display: grid; grid-template-columns: 1fr auto minmax(0, 1.4fr); align-items: center; gap: 10px; padding: 5px 10px; border-bottom: 1px solid var(--st-hair); } li.out .ck { color: var(--st-text-2); }
  .wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 0.79rem; } th { text-align: left; font-weight: 500; color: var(--st-text-2); } th, td { padding: 6px 9px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; } .n { text-align: right; font-variant-numeric: tabular-nums; } .quiet { color: var(--st-text-2); }
  @media (max-width: 767px) { .n { text-align: left; } .view { grid-template-columns: 1fr; padding: 10px; } li { grid-template-columns: 1fr auto; } li > input { grid-column: 1 / -1; } .btns { margin-left: 0; } }
</style>
