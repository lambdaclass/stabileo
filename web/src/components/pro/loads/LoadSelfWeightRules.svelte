<script lang="ts">
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { decimalOrKeep } from '../../../lib/utils/numeric-input';
  import { plainNumber } from '../../../lib/utils/units';
  import { GRAVITY_SELF_WEIGHT, editSelfWeightRule, type GlobalAxis, type SelfWeightLoad } from '../../../lib/engine/analysis-settings';
  import { along, modelAxisOf } from '../../../lib/axes/display';

  let { inScope }: { inScope: (caseId: number) => boolean } = $props();

  const cases = $derived(modelStore.model.loadCases);
  const all = $derived(modelStore.analysis?.selfWeight ?? []);
  const shown = $derived(all.map((w, i) => ({ w, i })).filter(({ w }) => inScope(w.caseId)));
  const standalone = $derived(modelStore.analysis?.standaloneSelfWeight === 'gravity');

  /** A case or direction that makes a row the same as another merges the two (`editSelfWeightRule`). */
  function change(i: number, patch: Partial<SelfWeightLoad>) {
    const { rules, merged } = editSelfWeightRule(all, i, patch);
    modelStore.setAnalysis({ selfWeight: rules });
    if (merged) uiStore.toast(t('selfWeight.merged'), 'info');
  }
  const sign = (w: SelfWeightLoad) => along((['X', 'Y', 'Z'] as const).indexOf(w.direction) as 0 | 1 | 2).sign;
  const shownDir = (w: SelfWeightLoad) => along((['X', 'Y', 'Z'] as const).indexOf(w.direction) as 0 | 1 | 2).name;
  function direction(i: number, w: SelfWeightLoad, user: GlobalAxis) {
    const m = modelAxisOf(user);
    change(i, { direction: (['X', 'Y', 'Z'] as const)[m.index], factor: m.sign * sign(w) * w.factor });
  }
  function factor(el: HTMLInputElement, i: number, w: SelfWeightLoad) {
    const sg = sign(w), prev = sg * w.factor;
    const v = decimalOrKeep(el.value, prev);
    el.value = plainNumber(v, 6);
    if (v !== prev && v !== 0) change(i, { factor: sg * v });
    else el.value = plainNumber(prev, 6);
  }
  const reach = (w: SelfWeightLoad) => (w.groupId !== undefined
    ? tp('loadTables.swGroup', { name: modelStore.model.groups.get(w.groupId)?.name ?? String(w.groupId) })
    : w.elements ? tp('selfWeight.scopeList', { n: w.elements.length }) : t('selfWeight.scopeAll'));
</script>

{#if shown.length || standalone}
  <section class="sw">
    <h4 class="sw-title">{t('selfWeight.title')}</h4>
    <table class="sw-table" data-testid="lt-sw"><thead><tr><th>{t('loadTables.case')}</th><th>{t('selfWeight.direction')}</th><th>{t('selfWeight.factor')}</th><th>{t('selfWeight.scope')}</th><th></th></tr></thead><tbody>
      {#if standalone}
        {@const gravity = { caseId: 0, ...GRAVITY_SELF_WEIGHT }}
        <tr data-testid="sw-standalone">
          <td>{t('selfWeight.standalone')}</td><td>{shownDir(gravity)}</td><td class="num">{plainNumber(sign(gravity) * gravity.factor, 6)}</td><td>{t('selfWeight.scopeAll')}</td>
          <td><button class="del" onclick={() => { modelStore.setAnalysis({ standaloneSelfWeight: undefined }); uiStore.includeSelfWeight = false; }} aria-label={t('selfWeight.remove')} title={t('selfWeight.remove')}>×</button></td>
        </tr>
      {/if}
      {#each shown as { w, i } (i)}
        <tr data-testid="sw-row">
          <td><select class="inp" value={String(w.caseId)} onchange={(e) => change(i, { caseId: Number(e.currentTarget.value) })} data-testid="sw-case">
            {#each cases as c (c.id)}<option value={String(c.id)}>{caseNameShown(c)}</option>{/each}
          </select></td>
          <td><select class="inp" value={shownDir(w)} onchange={(e) => direction(i, w, e.currentTarget.value as GlobalAxis)} data-testid="sw-dir">
            <option value="X">X</option><option value="Y">Y</option><option value="Z">Z</option>
          </select></td>
          <td class="num"><input class="inp num" value={plainNumber(sign(w) * w.factor, 6)} onchange={(e) => factor(e.currentTarget, i, w)} data-testid="sw-factor" /></td>
          <td>{reach(w)}</td>
          <td><button class="del" onclick={() => modelStore.setAnalysis({ selfWeight: all.filter((_, k) => k !== i) })} aria-label={t('selfWeight.remove')} title={t('selfWeight.remove')} data-testid="sw-remove">×</button></td>
        </tr>
      {/each}
    </tbody></table>
  </section>
{/if}

<style>
  .sw { display: flex; flex-direction: column; gap: 4px; }
  .sw-title { margin: 0; font-size: 0.68rem; font-weight: 600; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; }
  .sw-table { width: 100%; border-collapse: collapse; font-size: 0.76rem; }
  .sw-table th { padding: 4px 5px; text-align: left; font-size: 0.64rem; font-weight: 600; color: var(--st-text-3); text-transform: uppercase; border-bottom: 1px solid var(--st-hair); }
  .sw-table td { padding: 2px 5px; border-bottom: 1px solid var(--st-surface-2); color: var(--st-text-2); }
  .num { text-align: right; font-family: var(--st-mono); }
  .inp { background: transparent; border: 1px solid transparent; border-radius: 3px; color: var(--st-text); font: inherit; font-size: 0.72rem; padding: 2px 4px; }
  .inp:hover { border-color: var(--st-hair-strong); }
  input.inp { width: 60px; }
  .del { background: none; border: none; color: var(--st-text-3); font-size: 1rem; cursor: pointer; padding: 0; }
  .del:hover { color: var(--st-danger); }
</style>
