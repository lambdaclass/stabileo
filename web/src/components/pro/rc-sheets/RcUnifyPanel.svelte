<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  import { t, tp } from '../../../lib/i18n';
  import type { Fmt } from '../../../lib/rc-sheets/format';
  import { sharedTypes, typeParts } from '../../../lib/rc-sheets/unify-text';
  import { MAX_UNIFY_EXTRA } from '../../../lib/rc-sheets/unify';
  import { currentSheetRows } from '../../../lib/store/rc-sheets-view.svelte';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import { applyUnify, dropUnify, planUnify, sheetsUnify } from '../../../lib/store/rc-sheets-unify.svelte';

  let { rows, fmt, onclose }: { rows: SheetRows; fmt: Fmt; onclose: () => void } = $props();
  const NAMES = 12;
  let nothing = $state(false);
  const plan = $derived(sheetsUnify.plan && sheetsUnify.plan.rows === rows ? sheetsUnify.plan : null);
  const run = $derived(sheetsUnify.progress);
  const shared = $derived(plan ? sharedTypes(plan.types) : []);
  const delta = $derived(plan && plan.before.kg > 0 ? (plan.after.kg / plan.before.kg - 1) * 100 : 0);
  const signed = (x: number) => `${x >= 0.05 ? '+' : ''}${fmt(x, 1)}`;

  async function look() { nothing = false; nothing = (await planUnify(rows)) === 'nothing'; }
  function apply() { if (applyUnify()) onclose(); }
  function close() { dropUnify(); onclose(); }
  function setExtra(e: Event & { currentTarget: HTMLInputElement }) {
    sheetsUnify.setExtra(e.currentTarget.valueAsNumber / 100);
    e.currentTarget.value = String(Math.round(sheetsUnify.extra * 100));
    dropUnify();
    nothing = false;
  }
  $effect(() => dropUnify);
</script>

<section class="ru" data-testid="rc-unify">
  <div class="ru-h">
    <strong>{t('rcSheets.unify.title')}</strong>
    <label>{t('rcSheets.unify.extra')} <input type="number" min="0" max={MAX_UNIFY_EXTRA * 100} step="5" value={Math.round(sheetsUnify.extra * 100)} onchange={setExtra} disabled={!!run} data-testid="rc-unify-extra" /> %</label>
    <InfoTip text={t('rcSheets.unify.lede')} />
    {#if run}
      <progress max={Math.max(1, run.total)} value={run.done}></progress>
      <span class="dim" role="status" data-testid="rc-unify-progress">{tp('rcSheets.unify.reading', { done: run.done, total: run.total, round: run.round })}</span>
    {/if}
    <span class="grow"></span>
    {#if run}
      <button type="button" class="ru-btn" onclick={dropUnify} data-testid="rc-unify-stop">{t('rcSheets.plans.cancel')}</button>
    {:else if plan}
      <button type="button" class="ru-btn primary" onclick={apply} disabled={!currentSheetRows(rows)} data-testid="rc-unify-apply">{t('rcSheets.adoptAllShort')}</button>
    {:else}
      <button type="button" class="ru-btn primary" onclick={look} disabled={!currentSheetRows(rows)} data-testid="rc-unify-plan">{t('rcSheets.unify.plan')}</button>
    {/if}
    <button type="button" class="ru-btn" onclick={close} data-testid="rc-unify-close">{t('rcSheets.close')}</button>
  </div>
  {#if nothing && !run}<p class="dim" role="status" data-testid="rc-unify-nothing">{t('rcSheets.unify.nothing')}</p>{/if}
  {#if plan}
    <dl class="ru-sum" data-testid="rc-unify-summary">
      <div><dt>{t('rcSheets.unify.kinds')}</dt><dd>{plan.before.kinds} → {plan.after.kinds}</dd></div>
      <div><dt>{t('rcSheets.unify.marks')}</dt><dd>{plan.before.marks} → {plan.after.marks}</dd></div>
      <div><dt>{t('rcSheets.unify.steel')}</dt><dd>{fmt(plan.before.kg, 0)} → {fmt(plan.after.kg, 0)} kg ({signed(delta)} %)</dd></div>
    </dl>
    {#if plan.givenBack}<p class="dim" data-testid="rc-unify-kept">{tp('rcSheets.unify.givenBack', { n: plan.givenBack })}</p>{/if}
    <details>
      <summary>{t('rcSheets.unify.types')}</summary>
      <ul class="ru-types">
        {#each shared as x, i (i)}
          <li data-testid="rc-unify-type" data-family={x.family}>
            <span class="ru-names">{x.names.slice(0, NAMES).join(', ')}{x.names.length > NAMES ? ` +${x.names.length - NAMES}` : ''}{#if x.levels.length}<small>{x.levels.join(', ')}</small>{/if}</span>
            <span class="ru-parts">{#each typeParts(x, fmt) as p (p.label)}<span><small>{p.label.startsWith('rcSheets.') ? t(p.label) : p.label}</small> {p.text}</span>{/each}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</section>

<style>
  .ru { border: 1px solid var(--st-hair-strong); border-radius: 6px; padding: 6px 10px; margin-bottom: 8px; display: flex; flex-direction: column; gap: 6px; font-size: 0.74rem; }
  .ru-h { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
  .ru-h input { width: 4em; font: inherit; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .grow { flex: 1; }
  progress { width: 120px; height: 6px; accent-color: var(--st-accent); }
  .dim { margin: 0; color: var(--st-text-3); font-size: 0.72rem; }
  .ru-btn { font: inherit; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 10px; cursor: pointer; white-space: nowrap; }
  .ru-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ru-btn:disabled { opacity: 0.5; cursor: default; }
  .ru-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .ru-sum { display: flex; flex-wrap: wrap; gap: 4px 24px; margin: 0; }
  .ru-sum dt { color: var(--st-text-3); font-size: 0.68rem; }
  .ru-sum dd { margin: 0; font-variant-numeric: tabular-nums; font-weight: 600; }
  summary { cursor: pointer; color: var(--st-text-2); }
  .ru-types { list-style: none; margin: 4px 0 0; padding: 0; }
  .ru-types li { display: grid; grid-template-columns: minmax(8em, 1fr) minmax(0, 3fr); gap: 2px 12px; padding: 4px 0; border-bottom: 1px solid var(--st-hair); }
  .ru-names { font-weight: 600; overflow-wrap: anywhere; }
  .ru-parts { display: flex; flex-wrap: wrap; gap: 2px 14px; }
  small { color: var(--st-text-3); font-weight: 400; font-size: 0.68rem; }
  .ru-names small { margin-left: 4px; }
  @media (max-width: 767px) {
    .ru-types li { grid-template-columns: 1fr; }
    .ru-btn { min-height: 40px; }
  }
</style>
