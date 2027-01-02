<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { sayStress } from '../../../lib/building/format';
  import { projectCountry, ruleName, whyNot } from '../../../lib/building/works/project-rule';
  import { setCriterion, works } from '../../../lib/building/works/records';
  import { hasSecond, ruleOf } from '../../../lib/building/works/rules';
  import type { ControlMode } from '../../../lib/building/works/types';
  import { regionName } from '../../../lib/utils/region-name';
  import UnitInput from '../../UnitInput.svelte';
  let { onsaved }: { onsaved: () => void } = $props();
  let c = $state($state.snapshot(works().criterion));
  const country = $derived(projectCountry()), rule = $derived(ruleOf(c, country)), l = $derived(rule.limits(30));
  const modes = $derived<ControlMode[]>(hasSecond(country) ? ['mode1', 'mode2', 'own'] : ['mode1', 'own']);
  const now = $derived(modes.includes(c.mode) ? c.mode : 'mode1');
  const named = (m: ControlMode) => { const x = { criterion: { ...c, mode: m } }; return ruleName(x, ruleOf(x.criterion, country), tp); };
  const told = (m: ControlMode) => (m === 'own' || country === 'AR' ? t(`works.modeTip.${m}`) : m === 'mode2' ? t('works.rule.class2Tip') : whyNot(ruleOf({ mode: m }, country), 30, tp));
</script>
<form onsubmit={(e) => { e.preventDefault(); setCriterion({ ...$state.snapshot(c), mode: now }); onsaved(); }} data-testid="criterion-form">
  <p class="sub" data-testid="criterion-country">{tp('works.rule.country', { c: regionName(country, i18n.locale) })}</p>
  {#each modes as m (m)}<label class="opt"><input type="radio" name="mode" value={m} checked={now === m} onchange={() => (c = { ...c, mode: m })} data-testid="criterion-{m}" /><span><b>{named(m)}</b>{#if told(m)}<small>{told(m)}</small>{/if}</span></label>{/each}
  {#if now === 'own'}<div class="two"><label>{t('works.ownMean')}<span><UnitInput value={c.ownMean ?? 0} qty="stress" onchange={(v) => (c.ownMean = v)} /></span></label><label>{t('works.ownEach')}<span><UnitInput value={c.ownEach ?? 0} qty="stress" onchange={(v) => (c.ownEach = v)} /></span></label></div>{/if}
  {#if l}<p class="sub" data-testid="criterion-example">{tp('works.criterionExample', { f: sayStress(30), mean: sayStress(l.mean), each: sayStress(l.each) })}</p>{/if}
  <p class="sub">{t('works.criterionNote')}</p>
  <button class="go">{t('works.save')}</button>
</form>
<style>
  .opt { display: flex !important; flex-direction: row !important; align-items: flex-start; gap: 9px; cursor: pointer; } .opt input { margin-top: 3px; } .opt span { display: grid !important; justify-items: start; gap: 2px; color: var(--st-text); } small { color: var(--st-text-2); font-size: 0.75rem; line-height: 1.4; }
</style>
