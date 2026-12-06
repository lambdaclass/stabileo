<script lang="ts">
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { steelSheets, unifyCriteria } from '../../../lib/store/steel-sheets.svelte';

  const criteria = $derived.by(() => { void modelStore.designData; return unifyCriteria(); });
  const run = $derived(steelSheets.unify);
  const plan = $derived(run?.plan ?? null);
  const grade = (id: number) => modelStore.materials.get(id)?.name ?? '';
  const over = $derived(plan && plan.totals.optimumKg > 0 ? num((plan.totals.unifiedKg / plan.totals.optimumKg - 1) * 100, 1) : '0');
  const stuck = $derived(plan ? plan.sets.reduce((s, x) => s + x.stuck.length, 0) : 0);
  const kg = (x: number) => Math.round(x).toLocaleString();
</script>

<section class="sup" data-testid="steel-unify">
  <header class="sup-h">
    <strong>{t('steelSheet.unify.title')}</strong>
    <span class="dim">{t('steelSheet.unify.lede')}</span>
  </header>
  <div class="sup-ctl">
    <label>{t('steelSheet.unify.maxPerSet')}
      <select value={criteria.maxPerSet} onchange={(e) => steelSheets.setUnifyCriteria({ maxPerSet: Number(e.currentTarget.value) })} data-testid="steel-unify-max">
        {#each [1, 2, 3, 4] as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
    <label>{t('steelSheet.unify.extra')}
      <input type="number" min="0" max="100" step="1" value={Math.round(criteria.extra * 100)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 0 && v <= 100) steelSheets.setUnifyCriteria({ extra: v / 100 }); }} data-testid="steel-unify-extra" />
    </label>
    <label class="chk"><input type="checkbox" checked={criteria.byLevel} onchange={(e) => steelSheets.setUnifyCriteria({ byLevel: e.currentTarget.checked })} data-testid="steel-unify-bylevel" /> {t('steelSheet.unify.byLevel')}</label>
    <label class="chk"><input type="checkbox" checked={criteria.chordsTogether} onchange={(e) => steelSheets.setUnifyCriteria({ chordsTogether: e.currentTarget.checked })} data-testid="steel-unify-chords" /> {t('steelSheet.unify.chordsTogether')}</label>
    <label class="chk"><input type="checkbox" checked={criteria.webTogether} onchange={(e) => steelSheets.setUnifyCriteria({ webTogether: e.currentTarget.checked })} data-testid="steel-unify-web" /> {t('steelSheet.unify.webTogether')}</label>
    <button type="button" class="btn primary" onclick={() => steelSheets.planUnify()} disabled={steelSheets.busy || steelSheets.outOfDate || !!run?.progress} data-testid="steel-unify-plan">{t('steelSheet.unify.plan')}</button>
  </div>

  {#if run?.progress}
    <p class="dim" role="status" data-testid="steel-unify-progress">{tp('steelSheet.unify.reading', run.progress)}</p>
  {:else if plan}
    <p class="sum" data-testid="steel-unify-summary">{tp('steelSheet.unify.summary', { current: kg(plan.totals.currentKg), unified: kg(plan.totals.unifiedKg), optimum: kg(plan.totals.optimumKg), over, before: plan.totals.profilesBefore, after: plan.totals.profilesAfter })}</p>
    <table class="sup-t" data-testid="steel-unify-table">
      <thead><tr><th>{t('steelSheet.unify.col.set')}</th><th>{t('steelSheet.col.profile')}</th><th class="n">{t('steelSheet.unify.col.pieces')}</th><th class="n">{t('steelSheet.unify.col.length')}</th><th class="n">{t('steelSheet.unify.col.kg')}</th></tr></thead>
      <tbody>
        {#each plan.sets as set (set.key)}
          {#each set.bins as b, i (b.profile.name)}
            <tr data-testid="steel-unify-bin" data-kind={set.kind} data-profile={b.profile.name}>
              {#if i === 0}<td rowspan={set.bins.length}>{t(`steelSheet.fn.${set.kind}`)}<span class="dim"> · {set.family} · {grade(set.materialId)}{set.level ? ` · ${set.level}` : ''}</span></td>{/if}
              <td class="pf">{b.profile.name}</td>
              <td class="n">{b.pieces.length}</td>
              <td class="n">{num(b.length, 1)}</td>
              <td class="n">{kg(b.kg)}</td>
            </tr>
          {/each}
          {#if set.bins.length === 0 && set.stuck.length}
            <tr data-testid="steel-unify-bin" data-kind={set.kind}><td>{t(`steelSheet.fn.${set.kind}`)}<span class="dim"> · {set.family}</span></td><td class="bad" colspan="4">{tp('steelSheet.unify.stuck', { n: set.stuck.length })}</td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
    {#if stuck}<p class="warn" data-testid="steel-unify-stuck">{tp('steelSheet.unify.stuck', { n: stuck })}</p>{/if}
    {#if plan.kept.length}<p class="dim">{tp('steelSheet.unify.kept', { n: plan.kept.length })}</p>{/if}
    <div class="sup-act">
      <button type="button" class="btn primary" title={t('steelSheet.unify.applyTitle')} onclick={() => steelSheets.applyUnify()} disabled={steelSheets.busy || !plan.sets.some((s) => s.bins.length)} data-testid="steel-unify-apply">{t('steelSheet.unify.apply')}</button>
      <button type="button" class="btn" onclick={() => steelSheets.discardUnify()} data-testid="steel-unify-discard">{t('steelSheet.unify.discard')}</button>
    </div>
  {/if}
</section>

<style>
  .sup { border: 1px solid var(--st-hair-strong); border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 8px; font-size: 0.74rem; }
  .sup-h { display: flex; flex-direction: column; gap: 2px; }
  .dim { color: var(--st-text-3); font-size: 0.72rem; }
  .sup-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
  .sup-ctl label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); white-space: nowrap; }
  .sup-ctl input[type='number'] { width: 56px; font: inherit; font-size: 0.72rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .sup-ctl select { font: inherit; font-size: 0.72rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
  .btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .btn:focus-visible, .sup-ctl select:focus-visible, .sup-ctl input:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .sum { margin: 0; color: var(--st-text-2); }
  .sup-t { border-collapse: collapse; width: 100%; max-width: 760px; }
  .sup-t th, .sup-t td { text-align: left; padding: 3px 8px; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .sup-t th { font-weight: 600; color: var(--st-text-3); font-size: 0.68rem; }
  .sup-t .n { text-align: right; font-variant-numeric: tabular-nums; }
  .pf { font-weight: 600; }
  .bad, .warn { color: var(--st-amber-text); margin: 0; }
  .sup-act { display: flex; gap: 8px; }
</style>
