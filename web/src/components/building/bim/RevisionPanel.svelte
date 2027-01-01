<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { issuedSheets } from '../../../lib/building/revisions/issued.svelte';
  import { goneSheets, inForceSheets, issueRevision, withdrawIssue, type IssueProblem, type LiveSheet } from '../../../lib/building/revisions/issue';
  import { nextCode } from '../../../lib/building/revisions/next-code';
  import type { SheetChoice } from '../../../lib/building/sheets';
  import { dateSaid, today } from '../../../lib/building/works/records';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import WhoField from '../works/WhoField.svelte';

  let { live, choice }: { live: LiveSheet[]; choice: SheetChoice } = $props();
  const ui = bimUi.sheets;
  const issues = $derived(issuedSheets().issues);
  const seen = $derived(issues.find((i) => i.id === ui.seen));
  const force = $derived(inForceSheets());
  const drawn = $derived(live.filter((l) => l.drawn.drawings.length));
  const gone = $derived(goneSheets(live, tp));
  let open = $state(false), code = $state(''), date = $state(today()), reason = $state(''), swapped = $state<string[]>([]), problem = $state<IssueProblem | null>(null), why = $state(''), voiding = $state(false);
  const goes = (l: LiveSheet) => (l.state !== 'same') !== swapped.includes(l.sheet.number);
  const numbers = $derived(drawn.filter(goes).map((l) => l.sheet.number));
  const holds = (id: string) => [...force.values()].filter((x) => x.issue.id === id).length;

  function start(): void { open = true; code = nextCode(); date = today(); reason = ''; swapped = []; problem = null; ui.seen = ''; }
  function issue(e: SubmitEvent): void {
    e.preventDefault();
    const r = issueRevision({ code, date, reason, numbers }, worksUi.who, choice, tp);
    if ('problem' in r) { problem = r.problem; return; }
    open = false; ui.seen = r.id; ui.at = 0; ui.against = '';
  }
  function withdraw(): void { problem = withdrawIssue(ui.seen, why, worksUi.who); if (!problem) { voiding = false; why = ''; } }
  function see(id: string): void { ui.seen = id; ui.at = 0; open = false; voiding = false; problem = null; if (ui.against === id) ui.against = ''; }
</script>

<section data-testid="revisions">
  <p class="lb">{t('bim.rev.title')}</p>
  {#if issues.length}
    <div class="all">
      <button class:on={!ui.seen} onclick={() => see('')} data-testid="rev-today">{t('bim.rev.today')}</button>
      {#each [...issues].reverse() as i (i.id)}<button class:on={ui.seen === i.id} class:off={!!i.withdrawn || !holds(i.id)} onclick={() => see(i.id)} title={i.reason} data-testid="rev-{i.code}">{i.code}</button>{/each}
    </div>
  {:else if !open}<p class="sub">{t('bim.rev.none')}</p>{/if}
  {#if seen}
    <p class="sub" data-testid="rev-what">{seen.code} · {dateSaid(seen.date, i18n.locale)} · {seen.reason}<br />{[seen.by, seen.role].filter(Boolean).join(', ')}</p>
    {#if seen.withdrawn}<p class="warn">{t('bim.rev.withdrawn')}: {seen.withdrawn.reason} ({seen.withdrawn.by})</p>{/if}
  {/if}
  {#if issues.some((i) => i.id !== ui.seen)}
    <label>{t('bim.rev.compare')}<select bind:value={ui.against} data-testid="rev-against"><option value="">{t('bim.rev.noCompare')}</option>{#each issues as i (i.id)}{#if i.id !== ui.seen}<option value={i.id}>{i.code} · {dateSaid(i.date, i18n.locale)}</option>{/if}{/each}</select></label>
  {/if}
  {#if open}
    <form onsubmit={issue} data-testid="rev-form">
      <div class="two"><label>{t('bim.rev.code')}<input bind:value={code} maxlength="6" data-testid="rev-code" /></label><label>{t('bim.rev.date')}<input type="date" bind:value={date} data-testid="rev-date" /></label></div>
      <label>{t('bim.rev.reason')}<input bind:value={reason} placeholder={t('bim.rev.reasonHint')} maxlength="80" data-testid="rev-reason" /></label>
      <WhoField />
      <p class="lb">{t('bim.rev.which')}</p>
      {#each drawn as l (l.sheet.number)}<label class="ck"><input type="checkbox" checked={goes(l)} onchange={() => (swapped = swapped.includes(l.sheet.number) ? swapped.filter((n) => n !== l.sheet.number) : [...swapped, l.sheet.number])} data-testid="rev-sheet" /><span>{l.sheet.number} · {l.sheet.title} <em>{t(`bim.rev.state.${l.state}`)}</em></span></label>{/each}
      {#if drawn.length && drawn.every((l) => l.state === 'same')}<p class="sub">{t('bim.rev.allSame')}</p>{/if}
      {#if gone.length}<p class="sub">{tp('bim.rev.retires', { n: gone.join(', ') })}</p>{/if}
      {#if problem}<p class="warn" role="alert">{t(`bim.rev.problem.${problem}`)}</p>{/if}
      <div class="two"><button class="main" data-testid="rev-issue">{t('bim.rev.issue')}</button><button type="button" onclick={() => (open = false)}>{t('bim.picture.cancel')}</button></div>
    </form>
  {:else if voiding}
    <label>{t('bim.rev.withdrawWhy')}<input bind:value={why} maxlength="120" data-testid="rev-why" /></label>
    <WhoField />
    {#if problem}<p class="warn" role="alert">{t(`bim.rev.problem.${problem}`)}</p>{/if}
    <div class="two"><button onclick={withdraw} data-testid="rev-withdraw-sure">{t('bim.rev.withdraw')}</button><button onclick={() => (voiding = false)}>{t('bim.picture.cancel')}</button></div>
  {:else if seen}{#if !seen.withdrawn}<button onclick={() => { voiding = true; problem = null; }} data-testid="rev-withdraw">{t('bim.rev.withdraw')}</button>{/if}
  {:else if drawn.length || gone.length}<button onclick={start} data-testid="rev-start">{t('bim.rev.issue')}</button>{/if}
</section>

<style>
  .all { display: flex; flex-wrap: wrap; gap: 5px; } .on { background: var(--st-selected-bg) !important; color: var(--st-accent) !important; font-weight: 600; } .off { opacity: 0.6; text-decoration: line-through; }
  form { display: flex; flex-direction: column; gap: 9px; } .ck { align-items: start !important; } em { font-style: normal; color: var(--st-text-2); }
</style>
