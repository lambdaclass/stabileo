<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import InfoTip from '../../../InfoTip.svelte';
  import { SITES, ZONES, type Site, type Zone } from '../../../../lib/codes/chile/inputs';
  import { REGIONS, comuna, comunaKey, comunasOf } from '../../../../lib/codes/chile/nch433-comunas';

  type Place = { comuna?: string; nchZone?: Zone; site?: Site };
  let { value, site, hint, symbol, accelerations, onchange, prefix }: {
    value: Place; site: Site; hint: string; symbol: string; accelerations: Readonly<Record<Zone, number>>; onchange: (patch: Place) => void; prefix: string;
  } = $props();

  const place = $derived(comuna(value.comuna));
  let chosenRegion = $state('');
  const region = $derived(place?.region ?? chosenRegion);
  const zone = $derived(place?.zone ?? value.nchZone);
</script>

<span class="al-sub-title">{t('loads.cl.seismic.siteTitle')}<InfoTip text={hint} /></span>
<div class="al-grid">
  <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.region')}</span>
    <select value={region} onchange={(e) => { chosenRegion = e.currentTarget.value; onchange({ comuna: undefined }); }} data-testid="{prefix}-region">
      <option value="">—</option>
      {#each REGIONS as r (r)}<option value={r}>{r}</option>{/each}
    </select></label>
  <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.comuna')}</span>
    <select value={value.comuna ?? ''} disabled={!region} onchange={(e) => { chosenRegion = region; onchange({ comuna: e.currentTarget.value || undefined, nchZone: undefined }); }} data-testid="{prefix}-comuna">
      <option value="">—</option>
      {#each comunasOf(region) as c (c)}<option value={comunaKey(region, c)}>{c}</option>{/each}
    </select></label>
  <label class="al-field"><span class="al-label">{t('loads.cl.seismic.zone')}</span>
    <select value={zone === undefined ? '' : String(zone)} disabled={place !== undefined} onchange={(e) => onchange({ nchZone: e.currentTarget.value ? (Number(e.currentTarget.value) as Zone) : undefined })} data-testid="{prefix}-zone">
      <option value="">—</option>
      {#each ZONES as z (z)}<option value={String(z)}>{z} · {symbol} = {accelerations[z]} g</option>{/each}
    </select></label>
  <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.site')}</span>
    <select value={site} onchange={(e) => onchange({ site: e.currentTarget.value as Site })} data-testid="{prefix}-site">
      {#each SITES as s (s)}<option value={s}>{s} · {t(`loads.cl.seismic.site.${s}`)}</option>{/each}
    </select></label>
</div>
