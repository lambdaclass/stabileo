<script lang="ts">
  import QuantityInput from '../loads/QuantityInput.svelte';
  import { fmtAt, headed, unitQ } from '../../../lib/store/display-units.svelte';
  import InfoTip from '../../InfoTip.svelte';
  /**
   * The strata of a soil profile, top down from the founding level, as the soil report gives them
   * for piles: each its thickness and the allowable shaft friction and tip resistance. With them,
   * a pile's capacity is worked out (`model/foundation/piles.ts`) and a pile cap can be sized.
   */
  import { modelStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import type { SoilStratum } from '../../../lib/model/geotechnical';
  import { pileCapacity } from '../../../lib/model/foundation/piles';

  const profiles = $derived(modelStore.model.geotechnical?.profiles ?? []);
  let profileId = $state<number | null>(null);
  $effect(() => { if (profileId === null || !profiles.some((p) => p.id === profileId)) profileId = modelStore.model.geotechnical?.defaultProfileId ?? profiles[0]?.id ?? null; });
  const profile = $derived(profiles.find((p) => p.id === profileId));
  const strata = $derived(profile?.strata ?? []);
  let d = $state(0.5), len = $state(12);
  const cap = $derived(strata.length ? pileCapacity(strata, d, len) : null);

  const set = (next: SoilStratum[]) => { if (profileId !== null) modelStore.updateSoilProfile(profileId, { strata: next }); };
  const edit = (i: number, patch: Partial<SoilStratum>) => set(strata.map((s, k) => (k === i ? { ...s, ...patch } : s)));
</script>

<section class="pk-card" data-testid="soil-strata">
  <h5 class="ss-h">{t('fdn.strataTitle')}<InfoTip text={t('fdn.strataHint')} /></h5>
  {#if profiles.length === 0}
    <button class="pk-btn" onclick={() => { const id = modelStore.addSoilProfile(); modelStore.setDefaultSoilProfile(id); }} data-testid="strata-add-profile">{t('fdn.addProfile')}</button>
  {:else}
    <label class="ss-inline">{t('fdn.profile')}
      <select bind:value={profileId}>{#each profiles as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select>
    </label>
    {#if strata.length > 0}
      <table class="ss-table">
        <thead><tr><th>{t('fdn.stratum')}</th><th>{headed(t('fdn.thicknessM'), unitQ('length'))}</th><th>{headed(t('fdn.shaft'), unitQ('areaLoad'))}</th><th>{headed(t('fdn.tip'), unitQ('areaLoad'))}</th><th></th></tr></thead>
        <tbody>
          {#each strata as s, i}
            <tr>
              <td><input value={s.name} onchange={(e) => edit(i, { name: e.currentTarget.value })} /></td>
              <td><QuantityInput value={s.thickness} quantity="length" min={0} showUnit={false} ariaLabel={t('fdn.stratum')} onchange={(v) => edit(i, { thickness: v })} /></td>
              <td><QuantityInput value={s.shaftFrictionKPa} quantity="areaLoad" min={0} showUnit={false} ariaLabel={headed(t('fdn.shaft'), unitQ('areaLoad'))} onchange={(v) => edit(i, { shaftFrictionKPa: v })} /></td>
              <td><QuantityInput value={s.tipResistanceKPa} quantity="areaLoad" min={0} showUnit={false} ariaLabel={headed(t('fdn.tip'), unitQ('areaLoad'))} onchange={(v) => edit(i, { tipResistanceKPa: v })} /></td>
              <td><button class="pk-btn" title={t('grid.remove')} onclick={() => set(strata.filter((_, k) => k !== i))}>×</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <button class="pk-btn" onclick={() => set([...strata, { name: `E${strata.length + 1}`, thickness: 3, shaftFrictionKPa: 30, tipResistanceKPa: 0 }])} data-testid="strata-add">{t('fdn.addStratum')}</button>
    {#if cap}
      <p class="pk-hint" data-testid="strata-capacity">
        {headed(t('fdn.pileDiameter'), unitQ('length'))} <QuantityInput cls="ss-n" bind:value={d} quantity="length" min={0.2} showUnit={false} />
        {headed(t('fdn.pileLength'), unitQ('length'))} <QuantityInput cls="ss-n" bind:value={len} quantity="length" min={1} showUnit={false} /> →
        {tp('fdn.capacity', { q: fmtAt(cap.total, 'force', 0), s: fmtAt(cap.shaft, 'force', 0), p: fmtAt(cap.tip, 'force', 0), unit: unitQ('force') })}
        {#if cap.beyondStrata}<span class="ss-warn"> · {t('fdn.beyondStrata')}</span>{/if}
      </p>
    {/if}
  {/if}
</section>

<style>
  .ss-h { margin: 0 0 4px; font-size: 0.78rem; font-weight: 500; }
  .ss-inline { display: flex; align-items: center; gap: 4px; font-size: 0.7rem; color: var(--st-text-2); }
  .ss-table { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin: 4px 0; }
  .ss-table th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; }
  .ss-table :global(input) { width: 100%; min-width: 0; font-size: 0.68rem; }
  .pk-card :global(.ss-n) { width: 3.6rem; font-size: 0.68rem; }
  .ss-warn { color: var(--st-warn); }
</style>
