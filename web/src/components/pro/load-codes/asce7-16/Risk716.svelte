<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import InfoTip from '../../../InfoTip.svelte';
  import { IMPORTANCE_SEISMIC } from '../../../../lib/codes/asce7/seismic';

  type Risk = keyof typeof IMPORTANCE_SEISMIC;
  let { value, onchange, prefix, id }: { value: Risk; onchange: (next: Risk) => void; prefix: string; id: string } = $props();
  const CATEGORIES: readonly Risk[] = ['I', 'II', 'III', 'IV'];
</script>

<div class="al-sub" data-testid="{id}-basis-input">
  <span class="al-sub-title">{t(`${prefix}.basis.title`)}<InfoTip text={t(`${prefix}.basis.hint`)} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.riskCategory')}</span>
      <select {value} onchange={(e) => onchange(e.currentTarget.value as Risk)} data-testid="{id}-basis-risk">
        {#each CATEGORIES as c (c)}<option value={c}>{c} · Ie = {IMPORTANCE_SEISMIC[c]} · {t(`${prefix}.risk.${c}`)}</option>{/each}
      </select></label>
  </div>
</div>
