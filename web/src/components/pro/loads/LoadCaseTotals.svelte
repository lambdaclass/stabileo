<script lang="ts">
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { fmtQ, unitQ } from '../../../lib/store/display-units.svelte';
  import { appliedResultant } from '../../../lib/engine/statics-check';
  import { InvalidSelfWeightScope } from '../../../lib/engine/self-weight';
  import { withCaseEffects } from '../../../lib/engine/case-effects';
  import { userRot, userVec } from '../../../lib/axes/display';

  let { caseIds }: { caseIds: readonly number[] } = $props();

  const cases = $derived(modelStore.model.loadCases);
  const totals = $derived.by(() => {
    const types = new Map(cases.map((c) => [c.id, c.type]));
    const opts = { includeSelfWeight: uiStore.includeSelfWeight, leftHand: uiStore.axisConvention3D === 'leftHand' };
    const project = (ids: readonly number[]) => withCaseEffects(modelStore.model as never, cases, opts, new Set(ids));
    let shared: ReturnType<typeof project> | undefined;
    if (caseIds.length > 1) {
      try {
        shared = project(caseIds);
      } catch (error) {
        if (!(error instanceof InvalidSelfWeightScope)) throw error;
      }
    }
    return caseIds.map((id) => {
      try {
        return { id, total: appliedResultant(shared ?? project([id]), id, { ...opts, caseTypes: types }) };
      } catch (error) {
        if (!(error instanceof InvalidSelfWeightScope)) throw error;
        return { id, error: error.message };
      }
    });
  });
  const name = (id: number) => { const c = cases.find((x) => x.id === id); return c ? caseNameShown(c) : '—'; };
  const F = (v: number) => `${fmtQ(v, 'force')} ${unitQ('force')}`;
  const M = (v: number) => `${fmtQ(v, 'moment')} ${unitQ('moment')}`;
</script>

<section class="lt-totals" data-testid="lt-totals">
  <h4 class="lt-title">{t('loadTables.totals')}</h4>
  {#each totals as r (r.id)}
    <div class="lt-total-row" data-testid="lt-total-{r.id}">
      <span class="lt-total-case">{name(r.id)}</span>
      {#if r.total}
        {#each userVec(r.total.applied.fx, r.total.applied.fy, r.total.applied.fz) as c, i (i)}<span>ΣF{'xyz'[i]} {F(c)}</span>{/each}
        {#each userRot(r.total.applied.mx, r.total.applied.my, r.total.applied.mz) as c, i (i)}<span>ΣM{'xyz'[i]} {M(c)}</span>{/each}
        {#if r.total.selfWeightIncluded}<span class="lt-note">{t('loadTables.withSelfWeight')}</span>{/if}
        {#if r.total.uncovered.length}<span class="lt-warn">{tp('loadTables.uncovered', { list: r.total.uncovered.join(', ') })}</span>{/if}
      {:else}
        <span class="lt-warn" role="alert">{r.error}</span>
      {/if}
    </div>
  {/each}
</section>

<style>
  .lt-totals { display: flex; flex-direction: column; gap: 2px; }
  .lt-title { margin: 0 0 2px; font-size: 0.68rem; font-weight: 600; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; }
  .lt-total-row { display: flex; flex-wrap: wrap; gap: 4px 10px; font-family: var(--st-mono); font-size: 0.66rem; color: var(--st-text-2); }
  .lt-total-case { font-family: var(--st-sans); font-weight: 600; color: var(--st-text); min-width: 6rem; }
  .lt-note { font-family: var(--st-sans); color: var(--st-text-3); }
  .lt-warn { font-family: var(--st-sans); color: var(--st-warn); }
</style>
