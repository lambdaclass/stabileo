<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../../lib/i18n/store.svelte';
  import { countryLabel, type CommunityCity, type CommunityCountry } from '../../../lib/community';
  import WorldMapView, { type MapText } from '../../../lib/world-map/WorldMapView.svelte';

  let { countries, cities }: { countries: CommunityCountry[]; cities: CommunityCity[] } = $props();

  const text: MapText = $derived({
    aria: t('landing.mapAria'),
    legend: t('landing.mapLegend'),
    cities: t('landing.mapCityDot'),
    zoomIn: t('landing.mapZoomIn'),
    zoomOut: t('landing.mapZoomOut'),
    zoomReset: t('landing.mapZoomReset'),
    zoomHint: tp('landing.mapZoomHint', { key: modifierKey() }),
    failed: t('landing.mapUnavailable'),
    loading: t('landing.mapLoading'),
    tip: (count) => tp('landing.mapTip', { count }),
    country: (code) => countryLabel(code, publicI18n.locale),
  });

  function modifierKey() {
    return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  }
</script>

<div class="cm">
  <WorldMapView {countries} {cities} {text} testid="community-map" storageKey="stabileo.map.cities" />
</div>

<style>
  .cm {
    --wm-accent: var(--lp-accent);
    --wm-empty: color-mix(in oklab, var(--fg) 9%, var(--card));
    --wm-low: var(--wm-empty);
    --wm-bg: var(--card);
    --wm-fg: var(--fg);
    --wm-fg-2: var(--fg-2);
    --wm-hair: var(--hair);
    --wm-legend-font: var(--lp-mono);
  }
</style>
