<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { ask } from '../../../lib/store/ask.svelte';
  import { today, works } from '../../../lib/building/works/records';
  import { currentSchedule, proposePhases } from '../../../lib/building/works/schedule';
  import { daysBetween } from '../../../lib/building/works/strength';
  import { worksUi, type Panel } from '../../../lib/building/works/ui.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import ScheduleCurve from './ScheduleCurve.svelte';

  let { go, save }: { go: (p: Panel) => void; save: (format: 'pdf' | 'xlsx') => void } = $props();
  const d = $derived(works()), plan = $derived(currentSchedule()), now = $derived(today());
  let start = $state(today()), days = $state(10), again = $state(false);
  const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: 'short', ...(iso.slice(0, 4) === now.slice(0, 4) ? {} : { year: '2-digit' }) });
  const pct = (v: number) => `${Math.floor(v * 100 + 1e-9)} %`;
  const first = $derived(plan?.curve[0]?.date ?? now), span = $derived(Math.max(1, daysBetween(first, plan?.curve.at(-1)?.date ?? now)));
  const at = (iso: string) => (daysBetween(first, iso) / span) * 100;
  const slip = $derived(plan ? daysBetween(plan.end, plan.expected) : 0), off = $derived(plan?.agreedEnd ? daysBetween(plan.agreedEnd, plan.end) : 0);

  async function propose(e: SubmitEvent) {
    e.preventDefault();
    if (plan && !(await ask(t('works.plan.replaceAsk')))) return;
    const n = proposePhases(start, Math.max(1, Math.round(days)), tp as never).length; again = false;
    uiStore.toast(n ? tp('works.plan.proposed', { n }) : t('works.plan.nothing'), n ? 'success' : 'info');
  }
  function loose() { worksUi.many = true; worksUi.pick(plan!.loose); worksUi.view = 'space'; go({ kind: 'assign' }); }
</script>

{#snippet proposal()}
  <form class="propose" onsubmit={propose} data-testid="propose-form">
    <label>{t('works.plan.start')}<input type="date" bind:value={start} required /></label>
    <label>{t('works.plan.daysEach')}<input type="number" min="1" max="365" bind:value={days} required /></label>
    <button class="go" data-testid="propose-phases">{t('works.plan.propose')}</button>
  </form>
{/snippet}

<div class="sched" data-testid="works-schedule">
  {#if !plan}
    <section class="wide first"><h3>{t('works.plan.startTitle')}</h3><p class="sub">{t('works.plan.startText')}</p>{@render proposal()}<button class="link" onclick={() => go({ kind: 'phase' })}>{t('works.plan.addByHand')}</button></section>
  {:else}
    <div class="tiles">
      <div><span>{t('works.plan.donePhases')}</span><b data-testid="plan-done">{pct(plan.done)}</b><small>{tp('works.plan.against', { p: pct(plan.planned) })}</small></div>
      <div><span>{t('works.plan.end')}</span><b>{date(plan.end)}</b><small>{d.baseline ? (off ? tp(off > 0 ? 'works.plan.afterAgreed' : 'works.plan.beforeAgreed', { n: Math.abs(off) }) : t('works.plan.asAgreed')) : t('works.plan.noAgreed')}</small></div>
      <div class:bad={slip > 0}><span>{t('works.plan.expected')} <InfoTip text={t('works.plan.expectedTip')} /></span><b data-testid="plan-expected">{date(plan.expected)}</b><small>{slip > 0 ? tp('works.plan.lateBy', { n: slip }) : t('works.plan.onTime')}</small></div>
    </div>
    {#if plan.loose.length}<button class="line notice" onclick={loose} data-testid="plan-loose"><span>{tp('works.plan.loose', { n: plan.loose.length })}</span><em>{t('works.plan.assign')}</em></button>{/if}
    <section class="wide"><div class="head"><h3>{t('works.plan.curve')}</h3><InfoTip text={t('works.plan.curveTip')} /></div><ScheduleCurve {plan} {now} {date} /></section>
    <section class="wide">
      <div class="head"><h3>{t('works.plan.phases')}</h3><div class="btns"><button onclick={() => go({ kind: 'phase' })} data-testid="add-phase">{t('works.plan.add')}</button><button onclick={() => go({ kind: 'agree' })} data-testid="agree-plan">{t('works.plan.agree')}</button><button onclick={() => (again = !again)}>{t('works.plan.again')}</button><button onclick={() => save('pdf')} data-testid="schedule-pdf">PDF</button><button onclick={() => save('xlsx')}>XLSX</button></div></div>
      {#if again}{@render proposal()}{/if}
      {#if d.baseline}<p class="sub">{tp('works.plan.agreedOn', { d: date(d.baseline.at), who: d.baseline.by })}</p>{/if}
      {#each plan.rows as r (r.phase.id)}
        <button class="phase" onclick={() => go({ kind: 'phase', id: r.phase.id })} data-testid="phase-row" data-state={r.state}>
          <span class="name">{r.phase.name}<small class={r.state}>{r.state === 'late' ? tp('works.plan.lateBy', { n: r.lateDays }) : t(`works.plan.state.${r.state}`)}{r.slip > 0 && r.state !== 'done' ? ` · ${tp('works.plan.slipsBy', { n: r.slip })}` : ''}</small></span>
          <span class="track" title="{date(r.phase.start)} → {date(r.end)}{r.agreed ? ` · ${t('works.plan.agreedEnd')}: ${date(r.agreed.end)}` : ''}">
            {#if now >= first}<i class="now" style:left="{at(now)}%"></i>{/if}
            <i class="bar" style:left="{at(r.phase.start)}%" style:width="{(r.phase.days / span) * 100}%"><i style:width="{r.done * 100}%"></i></i>
            {#if r.agreed}<i class="agreed" style:left="{at(r.agreed.start)}%" style:width="{at(r.agreed.end) - at(r.agreed.start)}%"></i>{/if}
          </span>
          <span class="n">{pct(r.done)}</span>
        </button>
      {/each}
      <p class="keys"><span><i class="bar"></i>{t('works.plan.planned')}</span><span><i class="bar full"></i>{t('works.plan.done')}</span>{#if d.baseline}<span><i class="agreed"></i>{t('works.plan.agreed')}</span>{/if}<span><i class="now"></i>{t('works.plan.today')}</span></p>
    </section>
  {/if}
</div>

<style>
  .sched { flex: 1; overflow: auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  section { background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 9px; min-width: 0; } .first { max-width: 620px; }
  h3 { margin: 0; font-family: var(--st-display); font-size: 0.95rem; font-weight: 600; } .head { display: flex; justify-content: flex-start !important; flex-wrap: wrap; align-items: center; gap: 8px; } .btns { margin-left: auto; display: flex; flex-wrap: wrap; gap: 6px; }
  .propose { display: flex; flex-direction: row !important; flex-wrap: wrap; align-items: end; gap: 10px; } .propose label { width: 170px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; } .tiles div { background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); padding: 12px 16px; display: grid; gap: 3px; } .tiles span, .tiles small { font-size: 0.77rem; color: var(--st-text-2); } .tiles b { font-size: 1.5rem; font-weight: 600; } .tiles .bad small { color: var(--st-danger); }
  .notice { border-color: var(--st-warn) !important; }
  .phase { display: grid !important; grid-template-columns: minmax(130px, 230px) 1fr 46px; align-items: center; gap: 12px; width: 100%; text-align: left; border: none !important; border-radius: 0 !important; border-top: 1px solid var(--st-hair) !important; background: none !important; padding: 7px 0 !important; } .phase:hover { background: var(--st-surface-2) !important; }
  .name { min-width: 0; font-size: 0.8rem; } .name small { display: block; font-size: 0.72rem; color: var(--st-text-2); } small.late { color: var(--st-danger); } small.done { color: var(--st-ok); } .n { text-align: right; font-size: 0.78rem; font-variant-numeric: tabular-nums; }
  .track { position: relative; height: 24px; } .track > i { position: absolute; } .track .bar { top: 4px; }
  .bar { height: 12px; min-width: 3px; border-radius: 4px; background: color-mix(in srgb, var(--st-text) 20%, var(--st-surface)); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--st-info); } .bar.full { background: var(--st-info); }
  .agreed { height: 3px; border-radius: 2px; background: var(--st-text-2); } .track .agreed { top: 19px; } .track .now { top: 0; bottom: 0; } .now { width: 0; border-left: 1.5px dashed var(--st-text-2); }
  .keys { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 0.74rem; color: var(--st-text-2); } .keys span { display: flex; align-items: center; gap: 7px; } .keys i { display: block; width: 18px; } .keys .now { width: 0; height: 13px; }
  @media (max-width: 767px) { .sched { padding: 10px; } .phase { grid-template-columns: 1fr 44px; gap: 2px 10px; } .track { grid-column: 1 / -1; grid-row: 2; } .btns { margin-left: 0; } .tiles { grid-template-columns: 1fr 1fr; } .tiles div:first-child { grid-column: 1 / -1; } }
</style>
