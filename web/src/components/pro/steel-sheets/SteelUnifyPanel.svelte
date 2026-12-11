<script lang="ts">
  /** The unified plan read for the whole structure, in a line: how many profiles before and after and the steel it costs, the sets folded below. */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import Tip from './Tip.svelte';

  let { oncriteria, onclose }: { oncriteria?: () => void; onclose: () => void } = $props();
  const run = $derived(steelSheets.unify);
  const plan = $derived(run?.plan ?? null);
  const grade = (id: number) => modelStore.materials.get(id)?.name ?? '';
  const delta = $derived(plan ? plan.totals.unifiedKg - plan.totals.currentKg : 0);
  const over = $derived(plan && plan.totals.optimumKg > 0 ? num((plan.totals.unifiedKg / plan.totals.optimumKg - 1) * 100, 1) : '0');
  const stuck = $derived(plan ? plan.sets.reduce((s, x) => s + x.stuck.length, 0) : 0);
  const kg = (x: number) => num(x, 0);
  async function apply() { await steelSheets.applyUnify(); onclose(); }
  function discard() { steelSheets.discardUnify(); onclose(); }
</script>

<section class="sup" data-testid="steel-unify">
  <div class="sup-h">
    <strong>{t('steelSheet.unify.title')}</strong>
    <Tip text={t('steelSheet.unify.lede')} />
    {#if run?.progress}
      <span class="dim" role="status" data-testid="steel-unify-progress">{tp('steelSheet.unify.reading', { done: run.progress.done, total: run.progress.total })}</span>
    {:else if plan}
      <span class="sum" data-testid="steel-unify-summary">{tp('steelSheet.unify.result', { before: plan.totals.profilesBefore, after: plan.totals.profilesAfter, kg: kg(plan.totals.unifiedKg), delta: `${delta >= 0 ? '+' : ''}${kg(delta)}` })}</span>
      <Tip text={tp('steelSheet.unify.summary', { current: kg(plan.totals.currentKg), unified: kg(plan.totals.unifiedKg), optimum: kg(plan.totals.optimumKg), over, before: plan.totals.profilesBefore, after: plan.totals.profilesAfter })} />
    {:else}
      <button type="button" class="btn" onclick={() => steelSheets.planUnify()} disabled={steelSheets.busy || steelSheets.outOfDate} data-testid="steel-unify-plan">{t('steelSheet.unify.plan')}</button>
    {/if}
    <span class="grow"></span>
    {#if oncriteria}<button type="button" class="btn" onclick={oncriteria} data-testid="steel-unify-criteria">{t('steelSheet.unify.criteria')}</button>{/if}
    {#if plan}
      <button type="button" class="btn primary" onclick={apply} disabled={steelSheets.busy || !plan.sets.some((s) => s.bins.length)} data-testid="steel-unify-apply">{t('steelSheet.unify.apply')}</button>
    {/if}
    <button type="button" class="btn" onclick={discard} data-testid="steel-unify-discard">{plan ? t('steelSheet.unify.discard') : t('steelSheet.close')}</button>
  </div>
  {#if plan}
    {#if stuck}<p class="warn" data-testid="steel-unify-stuck">{tp('steelSheet.unify.stuck', { n: stuck })}</p>{/if}
    <details class="sup-more">
      <summary>{t('steelSheet.unify.sets')}</summary>
      <table class="sup-t" data-testid="steel-unify-table">
        <thead><tr><th>{t('steelSheet.unify.col.set')}</th><th>{t('steelSheet.col.profile')}</th><th class="n">{t('steelSheet.unify.col.pieces')}</th><th class="n">{t('steelSheet.unify.col.length')}</th><th class="n">{t('steelSheet.unify.col.kg')}</th></tr></thead>
        <tbody>
          {#each plan.sets as set (set.key)}
            {#each set.bins as b, i (b.profile.name)}
              <tr data-testid="steel-unify-bin" data-kind={set.kind} data-profile={b.profile.name}>
                {#if i === 0}<td rowspan={set.bins.length}>{t(`steelSheet.fn.${set.kind}`)}<span class="dim"> · {set.family} · {grade(set.materialId)}{set.level ? ` · ${set.level}` : ''}</span></td>{/if}
                <td class="pf">{b.profile.name}</td><td class="n">{b.pieces.length}</td><td class="n">{num(b.length, 1)}</td><td class="n">{kg(b.kg)}</td>
              </tr>
            {/each}
            {#if set.bins.length === 0 && set.stuck.length}
              <tr data-testid="steel-unify-bin" data-kind={set.kind}><td>{t(`steelSheet.fn.${set.kind}`)}<span class="dim"> · {set.family}</span></td><td class="bad" colspan="4">{tp('steelSheet.unify.stuck', { n: set.stuck.length })}</td></tr>
            {/if}
          {/each}
        </tbody>
      </table>
      {#if plan.kept.length}<p class="dim">{tp('steelSheet.unify.kept', { n: plan.kept.length })}</p>{/if}
    </details>
  {/if}
</section>

<style>
  .sup { border: 1px solid var(--st-hair-strong); border-radius: 6px; padding: 6px 10px; display: flex; flex-direction: column; gap: 6px; font-size: 0.74rem; }
  .sup-h { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
  .grow { flex: 1; }
  .dim { color: var(--st-text-3); font-size: 0.72rem; }
  .sum { color: var(--st-text); font-variant-numeric: tabular-nums; }
  .btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 10px; cursor: pointer; white-space: nowrap; }
  .btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .sup-more summary { cursor: pointer; color: var(--st-text-2); }
  .sup-t { border-collapse: collapse; width: 100%; max-width: 760px; margin-top: 4px; }
  .sup-t th, .sup-t td { text-align: left; padding: 3px 8px; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .sup-t th { font-weight: 600; color: var(--st-text-3); font-size: 0.68rem; }
  .sup-t .n { text-align: right; font-variant-numeric: tabular-nums; }
  .pf { font-weight: 600; }
  .bad, .warn { color: var(--st-amber-text); margin: 0; }
</style>
