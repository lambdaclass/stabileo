<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { sayStress } from '../../../lib/building/format';
  import { recordTest, today, works } from '../../../lib/building/works/records';
  import { inForce, isPour } from '../../../lib/building/works/state';
  import { ruleFor, verdictOf, whyNot } from '../../../lib/building/works/project-rule';
  import { daysBetween, testResult } from '../../../lib/building/works/strength';
  import type { Pour, SpecimenSize } from '../../../lib/building/works/types';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import UnitInput from '../../UnitInput.svelte';
  import WhoField from './WhoField.svelte';

  let { sampleId, onsaved }: { sampleId: string; onsaved: (pourId: string) => void } = $props();
  const d = $derived(works());
  const pour = $derived(inForce(d.records, d.withdrawn).find((r): r is Pour => isPour(r) && r.samples.some((s) => s.id === sampleId)));
  const sample = $derived(pour?.samples.find((s) => s.id === sampleId));
  const rule = $derived(ruleFor(d));
  let date = $state(today()), size = $state<SpecimenSize>('150x300'), report = $state('');
  let marks = $state<Array<{ mark: string; strength: number }>>([{ mark: '1', strength: NaN }, { mark: '2', strength: NaN }]);
  $effect(() => { const n = rule.least[size]; while (marks.length < n) marks.push({ mark: String(marks.length + 1), strength: NaN }); });
  const filled = $derived(marks.filter((m) => m.strength > 0));
  const r = $derived(pour && filled.length ? testResult({ id: '', sampleId, date, size, specimens: filled, at: '', by: '' }, pour.date, rule) : null);
  const verdict = $derived.by(() => {
    if (!r || !pour) return null;
    const k = verdictOf(r, pour, rule);
    return { k, tone: { size: 'warn', few: 'warn', spread: 'warn', early: 'info', unjudged: 'info', low: 'bad', ok: 'good' }[k] };
  });
  function save(e: SubmitEvent) {
    e.preventDefault();
    const x = recordTest({ sampleId, date, size, specimens: filled.map((m) => ({ ...m })), report }, worksUi.who);
    if ('problem' in x) { uiStore.toast(t(x.problem === 'order' ? 'works.refused.beforePour' : `works.refused.${x.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(pour!.id);
  }
</script>

{#if pour && sample}
  <form onsubmit={save} data-testid="test-form">
    <p class="sub">{t('works.sample')} {sample.mark} · {tp('works.pourN', { n: pour.number })} · {tp('works.specified', { f: sayStress(pour.fc), n: pour.age })}</p>
    <div class="two">
      <label>{t('works.brokenOn')}<input type="date" bind:value={date} min={pour.date} max={today()} required data-testid="test-date" /></label>
      <label>{t('works.size')}<select bind:value={size} data-testid="test-size"><option value="150x300">{t('works.size.150x300')}</option><option value="100x200">{t('works.size.100x200')}</option></select></label>
    </div>
    <p class="sub">{tp('works.ageNow', { n: daysBetween(pour.date, date) })}</p>
    <p class="lb">{t('works.specimens')}</p>
    {#each marks as m, i (i)}<div class="two"><label>{t('bim.mark')}<input bind:value={m.mark} /></label><label>{t('works.measured')}<span><UnitInput value={m.strength} qty="stress" live onchange={(v) => (m.strength = v)} onempty={() => (m.strength = NaN)} testid="test-strength-{i}" /></span></label></div>{/each}
    <button type="button" onclick={() => marks.push({ mark: String(marks.length + 1), strength: NaN })}>{t('works.addSpecimen')}</button>
    {#if r && verdict}<p class="res {verdict.tone}" role="status" data-testid="test-result"><b>{sayStress(r.mean)}</b> {verdict.k === 'unjudged' ? whyNot(rule, pour.fc, tp) : t(`works.test.${verdict.k}`)}</p>{/if}
    {#if size === '100x200' && rule.small !== 1}<p class="sub">{t('works.smallCylinder')}</p>{/if}
    <label>{t('works.report')}<input bind:value={report} /></label>
    <WhoField />
    <button class="go" disabled={!filled.length} data-testid="test-save">{t('works.saveTest')}</button>
  </form>
{/if}

<style>
  .res { margin: 0; padding: 9px 11px; border-radius: var(--st-radius); font-size: 0.82rem; background: var(--st-surface-3); border-left: 3px solid var(--st-text-3); } .res b { font-size: 1rem; margin-right: 6px; }
  .good { border-color: var(--st-ok); } .bad { border-color: var(--st-danger); } .warn { border-color: var(--st-warn); } .info { border-color: var(--st-info); }
</style>
