<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { sayStress, sayVolume, volumeFigure } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { today, works } from '../../../lib/building/works/records';
  import { concreteToBuild, inForce, isPour, statusOf, summaryOf } from '../../../lib/building/works/state';
  import { ruleFor, ruleName, whyNot } from '../../../lib/building/works/project-rule';
  import { lotOf } from '../../../lib/building/works/strength';
  import { currentSchedule } from '../../../lib/building/works/schedule';
  import { isQuiet, pourWatch } from '../../../lib/building/works/watch';
  import { isLate, isPending, lookAgain, walkData } from '../../../lib/building/walk/marks';
  import MarkRow from '../walk/MarkRow.svelte';
  import { worksUi, type Panel } from '../../../lib/building/works/ui.svelte';

  let { go }: { go: (p: Panel) => void } = $props();
  const b = $derived(currentBuilding()), d = $derived(works()), s = $derived(summaryOf(d, b, today()));
  const live = $derived(inForce(d.records, d.withdrawn).filter(isPour));
  const plan = $derived(currentSchedule());
  const odd = $derived(live.flatMap((p) => { const w = pourWatch(p, d); return isQuiet(w) ? [] : [{ p, why: [...(w.volume ? [t(`works.watch.short.${w.volume.sense}`)] : []), ...(w.noSteel.length ? [t('works.watch.short.noSteel')] : []), ...(w.lateSteel.length ? [t('works.watch.short.lateSteel')] : [])].join(', ') }]; }));
  const rule = $derived(ruleFor(d));
  const lots = $derived(lotOf(live, inForce(d.tests, []), rule).filter((l) => l.state !== 'none'));
  const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: 'short' });
  const share = $derived(s.concrete > 0 ? s.poured / s.concrete : 0);
  const pct = (v: number) => (v > 0 && v < 0.1 ? (v * 100).toFixed(1) : String(Math.floor(v * 100 + 1e-9)));
  const byLevel = $derived(b.levels.map((l) => {
    const es = b.elements.filter((e) => e.levelId === l.id && concreteToBuild(e)), all = es.reduce((n, e) => n + e.volume, 0), done = es.filter((e) => statusOf(e.uid, d, b, today()).pours.length).reduce((n, e) => n + e.volume, 0);
    return { l, all, done };
  }).filter((x) => x.all > 0).reverse());
  const walk = $derived(walkData()), marks = $derived(walk.marks.filter(isPending).sort((x, y) => Number(isLate(y)) - Number(isLate(x)) || Number(!!lookAgain(y, walk, b)) - Number(!!lookAgain(x, walk, b)) || y.number - x.number));
  const show = (uid: string) => { const e = b.byUid.get(uid); if (!e) return; worksUi.pick([uid]); go({ kind: 'element', uid }); };
</script>

<div class="board" data-testid="works-board">
  <section class="wide">
    <h3>{t('works.board.progress')}</h3>
    <p class="big" data-testid="works-progress">{pct(share)} %<small>{tp('works.ofConcrete', { a: volumeFigure(s.poured), b: sayVolume(s.concrete) })}</small></p>
    {#each byLevel as x (x.l.id)}<div class="lv"><span>{x.l.name}</span><div class="bar"><i style:width="{(x.done / x.all) * 100}%"></i></div><span class="n">{pct(x.done / x.all)} %</span></div>{/each}
    {#if !byLevel.length}<p class="sub">{t('works.noConcrete')}</p>{/if}
    {#if plan}<button class="line" onclick={() => (worksUi.view = 'schedule')} data-testid="board-plan"><span>{t('works.plan.donePhases')}<small>{t('works.board.planTip')}</small></span><em class:late={plan.done < plan.planned - 0.005}>{tp('works.board.planVs', { a: pct(plan.done), b: pct(plan.planned) })}</em></button>{/if}
  </section>

  {#if s.changed.length}
    <section class="alert"><h3>{t('works.board.changed')}</h3><p class="sub">{t('works.board.changedTip')}</p>{#each s.changed.slice(0, 30) as c (c.uid)}<button class="line" onclick={() => show(c.uid)} disabled={c.change === 'removed'} data-testid="changed-row"><span>{t(`bim.kind.${c.kind}`)} {c.mark}</span><em>{t(`works.change.${c.change}`)}</em></button>{/each}</section>
  {/if}

  {#if odd.length}
    <section class="alert"><h3>{t('works.board.review')}</h3>{#each odd.slice(0, 20) as x (x.p.id)}<button class="line" onclick={() => go({ kind: 'record', id: x.p.id })} data-testid="review-row"><span>{tp('works.pourN', { n: x.p.number })}<small>{x.why}</small></span><em>{date(x.p.date)}</em></button>{/each}</section>
  {/if}

  <section>
    <h3>{t('works.board.toBreak')}</h3>
    {#each s.toBreak.slice(0, 12) as x (x.sampleId)}<button class="line" onclick={() => go({ kind: 'test', sampleId: x.sampleId })} data-testid="to-break-row"><span>{x.mark}<small>{tp('works.pourN', { n: x.pour.number })}</small></span><em class={x.status.state}>{t(`works.sample.${x.status.state}`)} · {date(x.status.dueDate)}</em></button>{/each}
    {#if !s.toBreak.length}<p class="sub">{t('works.nothingToBreak')}</p>{/if}
  </section>

  {#if walk.marks.length}<section><div class="head"><h3>{t('works.view.marks')}</h3><button class="link" onclick={() => (worksUi.view = 'marks')} data-testid="board-marks">{t('works.markFilter.all')}</button></div>{#each marks.slice(0, 6) as m (m.id)}<MarkRow {m} d={walk} {b} onopen={() => go({ kind: 'mark', id: m.id })} />{/each}{#if !marks.length}<p class="sub">{t('works.mark.allDone')}</p>{/if}</section>{/if}

  <section>
    <h3>{t('works.board.issues')}</h3>
    {#each s.openIssues.slice(0, 12) as i (i.id)}<button class="line" onclick={() => go({ kind: 'record', id: i.id })} data-testid="issue-row"><span>{tp(`works.recordN.${i.kind}`, { n: i.number })}<small>{i.title}</small></span><em class:late={!!i.due && i.due < today()}>{i.due ? date(i.due) : t('works.open')}</em></button>{/each}
    {#if !s.openIssues.length}<p class="sub">{t('works.noOpen')}</p>{/if}
  </section>

  <section class="wide">
    <div class="head"><h3>{t('works.series')}</h3><button onclick={() => go({ kind: 'criterion' })} data-testid="open-criterion">{ruleName(d, rule, tp)}</button></div>
    {#each lots as l (`${l.fc}-${l.age}`)}
      <div class="lot" data-testid="lot-{l.fc}">
        <p><b>{sayStress(l.fc)}</b>, {tp('works.atDays', { n: l.age })} <span class="v {l.state}">{t(`works.lot.${l.state}`)}</span></p>
        <p class="sub">{l.limits ? tp('works.limits', { mean: sayStress(l.limits.mean), each: sayStress(l.limits.each) }) : whyNot(rule, l.fc, tp)}{#if !l.enough}{' '}{tp('works.fewSamples', { n: rule.perLot })}{/if}</p>
        {#if l.points.length}<div class="wrap"><table><thead><tr><th>{t('works.sample')}</th><th>{t('works.date')}</th><th class="n">{t('works.result')}</th><th class="n">{t('works.runningMean')}</th></tr></thead><tbody>{#each l.points as x (x.sampleId)}<tr onclick={() => go({ kind: 'record', id: x.pourId })}><td>{x.mark}</td><td>{date(x.date)}</td><td class="n" class:bad={x.lowEach}>{sayStress(x.value)}{x.lowEach ? ' ✗' : ''}</td><td class="n" class:bad={x.lowMean}>{x.runningMean === null ? '—' : `${sayStress(x.runningMean)}${x.lowMean ? ' ✗' : ''}`}</td></tr>{/each}</tbody></table></div>{/if}
      </div>
    {/each}
    {#if !lots.length}<p class="sub">{t('works.noResults')}</p>{/if}
  </section>
</div>

<style>
  .board { flex: 1; overflow: auto; padding: 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 12px; align-content: start; align-items: start; }
  section { background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 7px; min-width: 0; } .wide { grid-column: span 2; } .alert { border-color: var(--st-warn); }
  h3 { margin: 0; font-family: var(--st-display); font-size: 0.95rem; font-weight: 600; } .head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .big { margin: 0; font-family: var(--st-display); font-size: 2.1rem; font-weight: 600; } .big small { font-family: var(--st-sans); font-size: 0.8rem; font-weight: 400; color: var(--st-text-2); margin-left: 10px; }
  .lv { display: grid; grid-template-columns: 110px 1fr 46px; align-items: center; gap: 10px; font-size: 0.78rem; } .bar { height: 9px; border-radius: 5px; background: var(--st-surface-3); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--st-ok); } .n { text-align: right; font-variant-numeric: tabular-nums; }
  small { display: block; color: var(--st-text-2); font-size: 0.72rem; } .big small { display: inline; } .late { color: var(--st-danger); }
  .lot { border-top: 1px solid var(--st-hair); padding-top: 9px; } .lot p { margin: 0 0 5px; font-size: 0.82rem; } .v { margin-left: 8px; padding: 2px 9px; border-radius: 99px; font-size: 0.72rem; background: var(--st-surface-3); } .v.meets { background: color-mix(in srgb, var(--st-ok) 20%, transparent); color: var(--st-ok); } .v.fails { background: var(--st-danger-bg); color: var(--st-danger); }
  .wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 0.78rem; } th { text-align: left; color: var(--st-text-2); font-weight: 500; } th.n { text-align: right; } th, td { padding: 5px 8px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; } tbody tr { cursor: pointer; } tbody tr:hover { background: var(--st-surface-2); } .bad { color: var(--st-danger); font-weight: 600; }
  @media (max-width: 767px) { .board { grid-template-columns: 1fr; padding: 10px; } .wide { grid-column: auto; } .lv { grid-template-columns: 84px 1fr 44px; } }
</style>
