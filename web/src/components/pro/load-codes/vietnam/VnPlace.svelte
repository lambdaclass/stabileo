<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { PROVINCES, placeKey } from '../../../../lib/codes/vietnam/places';

  interface Props { value: string | undefined; placesOf: (province: string) => readonly string[]; testid: string; onpick: (key: string | undefined) => void }
  let { value, placesOf, testid, onpick }: Props = $props();
  let chosen = $state('');
  const province = $derived(value?.slice(0, value.indexOf('/')) || chosen);
</script>

<label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.province')}</span>
  <select value={province} onchange={(e) => { chosen = e.currentTarget.value; onpick(undefined); }} data-testid={`${testid}-province`}>
    <option value="">{t('loads.vn.otherPlace')}</option>
    {#each PROVINCES as p (p)}<option value={p}>{p}</option>{/each}
  </select></label>
<label class="al-field al-field-wide"><span class="al-label">{t('loads.vn.district')}</span>
  <select value={value ?? ''} disabled={!province} onchange={(e) => { chosen = province; onpick(e.currentTarget.value || undefined); }} data-testid={`${testid}-district`}>
    <option value="">—</option>
    {#each placesOf(province) as d (d)}<option value={placeKey(province, d)}>{d}</option>{/each}
  </select></label>
