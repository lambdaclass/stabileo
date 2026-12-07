<script lang="ts">
  /** The forces each member brings to the joint in one combination, as the analysis applies them. */
  import { t } from '../../../lib/i18n';
  import { partLabel } from '../../../lib/connection/fe/labels';
  import type { FeJointInput } from '../../../lib/connection/fe/types';

  let { input, caseId = null }: { input: FeJointInput; caseId?: string | null } = $props();
  const shown = $derived(input.cases.find((c) => c.id === caseId) ?? input.cases[0] ?? null);
  const fmt = (x: number) => (Math.abs(x) < 5e-3 ? '0' : Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(2));
</script>

{#if shown}
  <table class="jl" data-testid="joint-fe-loads">
    <caption>{t('jointFe.loads')}</caption>
    <thead><tr><th></th><th class="num">N</th><th class="num">Vy</th><th class="num">Vz</th><th class="num">Mx</th><th class="num">My</th><th class="num">Mz</th></tr></thead>
    <tbody>
      {#each shown.forces as f (f.member)}
        <tr><td>{partLabel(f.member, t)}</td>{#each f.forces as v, i (i)}<td class="num">{fmt(v)}</td>{/each}</tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  .jl { border-collapse: collapse; width: 100%; margin-top: 6px; font-size: 0.72rem; font-variant-numeric: tabular-nums; }
  .jl caption { text-align: left; color: var(--st-text-2); padding-bottom: 2px; }
  .jl th, .jl td { padding: 1px 4px; border-top: 1px solid var(--st-hair); text-align: left; font-weight: 400; }
  .jl .num { text-align: right; }
</style>
