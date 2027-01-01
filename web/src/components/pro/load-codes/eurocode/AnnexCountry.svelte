<script lang="ts">
  import { i18n, t } from '../../../../lib/i18n';
  import { EUROCODE_COUNTRIES } from '../../../../lib/codes/eurocode/annexes';
  import { regionName } from '../../../../lib/utils/region-name';

  let { country, onchange, label }: { country: string; onchange: (annex: string | undefined) => void; label?: string } = $props();

  const names = $derived(EUROCODE_COUNTRIES.map((id) => ({ id, name: regionName(id, i18n.locale) })).sort((a, b) => a.name.localeCompare(b.name, i18n.locale)));
</script>

<select value={country} aria-label={label} onchange={(e) => onchange(e.currentTarget.value || undefined)} data-testid="ec-annex-country">
  <option value="">{t('loads.ec.annex.none')}</option>
  {#each names as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
</select>
