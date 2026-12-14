<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { CityCount } from '../../lib/api/admin';
  import { countryName } from '../format';
  import WorldMapView, { type MapText } from '../../lib/world-map/WorldMapView.svelte';

  let { countries, cities }: { countries: { country: string; count: number }[]; cities: CityCount[] } = $props();

  const text: MapText = $derived({
    aria: t('admin.map.aria'),
    legend: t('admin.map.legend'),
    cities: t('admin.map.cityDot'),
    zoomIn: t('admin.map.zoomIn'),
    zoomOut: t('admin.map.zoomOut'),
    zoomReset: t('admin.map.zoomReset'),
    zoomHint: tp('admin.map.zoomHint', { key: modifierKey() }),
    failed: t('admin.map.drawFailed'),
    loading: t('admin.loading'),
    tip: (count) => tp('admin.map.accounts', { count }),
    country: countryName,
  });

  function modifierKey() {
    return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  }
</script>

<div class="admin-wm">
  <WorldMapView {countries} {cities} {text} testid="admin-world-map" storageKey="stabileo.admin.map.cities" />
</div>

<style>
  .admin-wm {
    --wm-accent: var(--st-accent);
    --wm-low: var(--st-surface-2);
    --wm-empty: var(--st-surface-3);
    --wm-bg: var(--st-surface);
    --wm-fg: var(--st-text);
    --wm-fg-2: var(--st-text-2);
    --wm-hair: var(--st-hair-strong);
    --wm-radius: var(--st-radius);
  }
</style>
