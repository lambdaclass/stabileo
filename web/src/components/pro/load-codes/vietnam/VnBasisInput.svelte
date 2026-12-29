<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { CONSEQUENCE_CLASSES, FINISHES_FACTORS, OWN_WEIGHT_FACTORS, basisOf, VN_ADAPTER, type ConsequenceClass, type VnBasisInput } from '../../../../lib/codes/vietnam/inputs';
  import { gammaN } from '../../../../lib/codes/vietnam/tcvn-combinations';

  let { value, onchange }: CodeInputProps<VnBasisInput> = $props();
  const b = $derived(basisOf({ codeInputs: { [VN_ADAPTER.basis]: value ?? {} } }));
  const set = (patch: Partial<VnBasisInput>) => onchange({ ...value, ...patch });
</script>

<div class="al-sub" data-testid="vn-basis-input">
  <span class="al-sub-title">{t('loads.cl.basis.title')}<InfoTip text={t('loads.vn.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.basis.consequence')}</span>
      <select value={b.consequence} onchange={(e) => set({ consequence: e.currentTarget.value as ConsequenceClass })} data-testid="vn-basis-class">
        {#each CONSEQUENCE_CLASSES as c (c)}<option value={c}>{c} · {t(`loads.vn.basis.class.${c}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.basis.own')}</span>
      <select value={String(b.ownWeightFactor)} onchange={(e) => set({ ownWeightFactor: Number(e.currentTarget.value) })} data-testid="vn-basis-own">
        {#each OWN_WEIGHT_FACTORS as f (f)}<option value={String(f)}>{f} · {t(f === 1.05 ? 'loads.vn.basis.metal' : 'loads.vn.basis.concrete')}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.basis.finishes')}<InfoTip text={t('loads.vn.basis.finishesHint')} /></span>
      <select value={String(b.finishesFactor)} onchange={(e) => set({ finishesFactor: Number(e.currentTarget.value) })} data-testid="vn-basis-finishes">
        {#each FINISHES_FACTORS as f (f)}<option value={String(f)}>{f} · {t(f === 1.3 ? 'loads.vn.basis.onSite' : f === 1.2 ? 'loads.vn.basis.factory' : f === 1.1 ? 'loads.vn.basis.concrete' : 'loads.vn.basis.metal')}</option>{/each}
      </select></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={b.exceptional} onchange={(e) => set({ exceptional: e.currentTarget.checked })} data-testid="vn-basis-exceptional" />{t('loads.vn.basis.exceptional')}</label>
  <p class="pk-hint" data-testid="vn-basis-gamma">{tp('loads.vn.combo.importance', { cls: b.consequence, n: gammaN(b) })}</p>
</div>
