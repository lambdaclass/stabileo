<script lang="ts">
  /** How a seam is welded: a fillet of the leg given, on one side or both, or a full penetration weld. */
  import { t } from '../../../lib/i18n';
  import type { WeldSpec } from '../../../lib/joint-study/connections';
  import Segmented from './Segmented.svelte';

  let { label, value, onchange, testid }: { label: string; value: WeldSpec; onchange: (next: WeldSpec) => void; testid: string } = $props();
  const leg = (e: Event) => { const v = Number((e.currentTarget as HTMLInputElement).value); if (v > 0) onchange({ ...value, leg: v }); };
</script>

<div class="wf" data-testid={testid}>
  <span class="wf-label">{label}</span>
  <Segmented value={value.type} options={[{ value: 'fillet', label: t('jointStudy.weld.fillet') }, { value: 'butt', label: t('jointStudy.weld.butt') }]} onchange={(type) => onchange({ ...value, type: type as WeldSpec['type'] })} testid="{testid}-type" />
  {#if value.type === 'fillet'}
    <label class="wf-num" title={t('jointStudy.weld.leg.hint')}>{t('jointStudy.weld.leg')}
      <input type="number" min="3" max="25" step="1" value={value.leg} onchange={leg} data-testid="{testid}-leg" /><small>mm</small>
    </label>
    <Segmented value={value.sides} options={[{ value: 'both', label: t('jointStudy.weld.bothSides') }, { value: 'one', label: t('jointStudy.weld.oneSide') }]} onchange={(sides) => onchange({ ...value, sides: sides as WeldSpec['sides'] })} testid="{testid}-sides" />
  {/if}
</div>

<style>
  .wf { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .wf-label { flex: 0 0 100%; color: var(--st-text-2); font-size: 0.7rem; }
  .wf-num { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.72rem; }
  .wf-num input { width: 3.6rem; }
  small { color: var(--st-text-3); }
  input { font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); font-variant-numeric: tabular-nums; }
  input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
