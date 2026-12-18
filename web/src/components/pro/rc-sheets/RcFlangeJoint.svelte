<script module lang="ts">
  import type { BeamRow } from '../../../lib/rc-sheets/beam-row';

  // Keep unfinished edits across identical recalculations. A new basis or a saved
  // or removed confirmation must initialise the fields again.
  export function jointFormKey(row: BeamRow) {
    return JSON.stringify([row.key, row.jointReview?.basis, row.jointReview?.input]);
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { t, i18n } from '../../../lib/i18n';
  import { storedDesignData } from '../../../lib/store/design-data';
  import { setFlangeJoint } from '../../../lib/store/rc-sheets.svelte';
  import { currentSheetRows, sheetsRun } from '../../../lib/store/rc-sheets-view.svelte';

  let { row, review }: { row: BeamRow; review: BeamRow['jointReview'] } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const stored = $derived(storedDesignData().rcSheets?.flangeJoints?.[row.key]);
  const saved = untrack(() => review?.input);
  let vu = $state<number | undefined>(saved?.vu);
  let nu = $state<number | undefined>(saved?.nu);
  let casting = $state(!!saved);
  let developed = $state(!!saved);
  const current = $derived(!!sheetsRun.rows && currentSheetRows(sheetsRun.rows) && sheetsRun.rows.beam.includes(row));
  const valid = $derived(current && casting && developed && vu !== undefined && Number.isFinite(vu) && vu > 0
    && nu !== undefined && Number.isFinite(nu) && nu >= 0);

  function apply() {
    if (!review || !valid || vu === undefined || nu === undefined) return;
    setFlangeJoint(row, { basis: review.basis, casting: 'monolithic-normal', developed: true, vu, nu });
  }
</script>

{#if review || stored}
  <fieldset disabled={!current} data-testid="rc-flange-joint">
    <legend>{t('rcSheets.v.flangeJoint')}</legend>
    {#if review}
      <p>#{review.mark} · f'c = {fmt(review.fc)} MPa · Vu ≥ {fmt(review.vu)} kN/m</p>
      <p>{t('rcSheets.joint.envelopes')}</p>
      <div class="forces">
        <label>Vu (kN/m) <input type="number" min="0" step="any" required bind:value={vu} /></label>
        <label>Nu (kN/m) <input type="number" min="0" step="any" required bind:value={nu} /></label>
      </div>
      <label><input type="checkbox" bind:checked={casting} /> {t('rcSheets.joint.casting')}</label>
      <label><input type="checkbox" bind:checked={developed} /> {t('rcSheets.joint.developed')}</label>
      <button type="button" disabled={!valid} onclick={apply}>{t('rcSheets.alt.apply')}</button>
    {/if}
    {#if stored}<button type="button" data-testid="rc-joint-remove" onclick={() => setFlangeJoint(row, null)}>{t('rcSheets.joint.remove')}</button>{/if}
  </fieldset>
{/if}

<style>
  fieldset { min-width: 0; margin: 6px 0; padding: 8px; border: 1px solid var(--st-hair); border-radius: 6px; font-size: 0.75rem; }
  legend { font-weight: 600; }
  p { margin: 0 0 6px; color: var(--st-text-2); }
  label { display: block; margin: 4px 0; }
  .forces { display: flex; flex-wrap: wrap; gap: 4px 12px; }
  input[type=number], button { background: var(--st-surface-2); border: 1px solid var(--st-hair); border-radius: 4px; padding: 4px 6px; font: inherit; color: inherit; }
  input[type=number] { width: 7em; }
  button { cursor: pointer; margin: 4px 4px 0 0; }
  button:disabled { opacity: 0.5; cursor: default; }
</style>
