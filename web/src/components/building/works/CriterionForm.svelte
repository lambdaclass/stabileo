<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { fmtAt, unitQ } from '../../../lib/store/display-units.svelte';
  import { setCriterion, works } from '../../../lib/building/works/records';
  import { limitsFor } from '../../../lib/building/works/strength';
  import type { ControlMode } from '../../../lib/building/works/types';
  import UnitInput from '../../UnitInput.svelte';
  let { onsaved }: { onsaved: () => void } = $props();
  let c = $state($state.snapshot(works().criterion));
  const l = $derived(limitsFor(30, c)), say = (v: number) => `${fmtAt(v, 'stress', 1)} ${unitQ('stress')}`;
</script>
<form onsubmit={(e) => { e.preventDefault(); setCriterion($state.snapshot(c)); onsaved(); }} data-testid="criterion-form">
  {#each ['mode1', 'mode2', 'own'] as const as m (m)}<label class="opt"><input type="radio" name="mode" value={m} checked={c.mode === m} onchange={() => (c = { ...c, mode: m as ControlMode })} /><span><b>{t(`works.mode.${m}`)}</b><small>{t(`works.modeTip.${m}`)}</small></span></label>{/each}
  {#if c.mode === 'own'}<div class="two"><label>{t('works.ownMean')}<span><UnitInput value={c.ownMean ?? 0} qty="stress" onchange={(v) => (c.ownMean = v)} /></span></label><label>{t('works.ownEach')}<span><UnitInput value={c.ownEach ?? 0} qty="stress" onchange={(v) => (c.ownEach = v)} /></span></label></div>{/if}
  <p class="sub">{tp('works.criterionExample', { f: say(30), mean: say(l.mean), each: say(l.each) })}</p>
  <p class="sub">{t('works.criterionNote')}</p>
  <button class="go">{t('works.save')}</button>
</form>
<style>
  .opt { display: flex !important; flex-direction: row !important; align-items: flex-start; gap: 9px; cursor: pointer; } .opt input { margin-top: 3px; } .opt span { display: grid; gap: 2px; color: var(--st-text); } small { color: var(--st-text-2); font-size: 0.75rem; line-height: 1.4; }
</style>
