<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Specifications › Analysis: the project's rules for how it is solved, written on the model
   * (`analysis`). How combinations with one-way behaviour are formed, linear or P-Delta per
   * combination, whether members deform in shear, and the torsional stiffness concrete beams keep
   * once cracked, and the elements per member the modes are sought on. Self-weight is a load of a case, and is set
   * with the cases. Every change is one undo step and retires the results on hand.
   */
  import { t } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import EigenDivisionsPicker from '../../advanced/EigenDivisionsPicker.svelte';
  import { eigenDivisionsOf, EIGEN_DIVISIONS_RECOMMENDED } from '../../../lib/engine/analysis-settings';
  import { caseNameShown } from '../../../lib/axes/case-names';

  const method = $derived(modelStore.analysis?.combinationMethod ?? 'solveEach');
  const perCombination = $derived(modelStore.analysis?.perCombination ?? 'linear');
  const reference = $derived(modelStore.analysis?.referenceCases ?? []);
  const setReference = (id: number, on: boolean) => {
    const next = on ? [...reference, id] : reference.filter((c) => c !== id);
    modelStore.setAnalysis({ referenceCases: next.length ? next : undefined });
  };
  const shear = $derived(modelStore.analysis?.shearDeformation !== 'none');
  const beamTorsion = $derived(modelStore.analysis?.beamTorsion ?? 1);
  const eigenDivisions = $derived(eigenDivisionsOf(modelStore.analysis));
  const oneWay = $derived([...modelStore.elements.values()].some((e) => e.behaviour === 'tensionOnly' || e.behaviour === 'compressionOnly' || e.behaviour === 'cable')
    || [...modelStore.supports.values()].some((s) => s.uplift));
</script>

<div class="pk" data-testid="spec-analysis">
  <section class="pk-card">
    <h4 class="pk-heading">{t('analysisRules.combinations')}{#if !oneWay}<InfoTip text={t('analysisRules.methodLinear')} />{/if}</h4>
    <label class="pk-check">
      <input type="radio" name="combo-method" checked={method === 'solveEach'} onchange={() => modelStore.setAnalysis({ combinationMethod: undefined })} data-testid="combo-solve-each" />
      {t('analysisRules.solveEach')}
    </label>
    <label class="pk-check">
      <input type="radio" name="combo-method" checked={method === 'superpose'} onchange={() => modelStore.setAnalysis({ combinationMethod: 'superpose' })} data-testid="combo-superpose" />
      {t('analysisRules.superpose')}
    </label>
    <label class="pk-check">
      {t('analysisRules.perCombination')}
      <select value={perCombination} onchange={(e) => modelStore.setAnalysis({ perCombination: e.currentTarget.value === 'pdelta' ? 'pdelta' : undefined })} data-testid="per-combination">
        <option value="linear">{t('analysisRules.linear')}</option>
        <option value="pdelta">{t('analysisRules.pdelta')}</option>
      </select>
    </label>
    {#if perCombination === 'pdelta' && oneWay}<p class="pk-warn">{t('analysisRules.pdeltaOneWay')}</p>{/if}
    {#if perCombination === 'pdelta' || reference.length}
      <h4 class="pk-heading">{t('analysisRules.referenceCases')}<InfoTip text={t('analysisRules.referenceCasesHint')} /></h4>
      <div data-testid="reference-cases">
        {#each modelStore.model.loadCases as c (c.id)}
          <label class="pk-check"><input type="checkbox" checked={reference.includes(c.id)} onchange={(e) => setReference(c.id, e.currentTarget.checked)} /> {caseNameShown(c)}</label>
        {/each}
      </div>
    {/if}
  </section>
  <section class="pk-card">
    <h4 class="pk-heading">{t('spec.analysis.shear')}<InfoTip text={t('spec.analysis.shearHint')} /></h4>
    <label class="pk-check">
      <input type="checkbox" checked={shear} onchange={(e) => modelStore.setAnalysis({ shearDeformation: e.currentTarget.checked ? undefined : 'none' })} data-testid="spec-shear" />
      {t('spec.analysis.shearOn')}
    </label>
  </section>
  <section class="pk-card">
    <h4 class="pk-heading">{t('spec.analysis.beamTorsion')}<InfoTip text={t('spec.analysis.beamTorsionHint')} /></h4>
    <label class="pk-check">
      {t('spec.analysis.beamTorsionFactor')}
      <input type="number" min="0.01" max="1" step="0.05" value={beamTorsion} data-testid="spec-beam-torsion"
             onchange={(e) => { const v = Number(e.currentTarget.value); modelStore.setAnalysis({ beamTorsion: Number.isFinite(v) && v > 0 && v < 1 ? v : undefined }); }} />
    </label>
  </section>
  <section class="pk-card" data-testid="spec-eigen-divisions">
    <h4 class="pk-heading">{t('eigenDivisions.label')}</h4>
    <EigenDivisionsPicker value={eigenDivisions} usedBy
      onchange={(n) => { if (n !== eigenDivisions) modelStore.setAnalysis({ eigenDivisions: n === EIGEN_DIVISIONS_RECOMMENDED ? undefined : n }); }} />
  </section>
</div>


