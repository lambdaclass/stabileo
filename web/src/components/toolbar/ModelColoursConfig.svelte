<script lang="ts">
  import { t } from '../../lib/i18n';
  import { COLOUR_SCHEMES, MASONRY_LOOKS, colourLabel, modelColours, schemeKeys, type ColourScheme, type MasonryLook } from '../../lib/viewport3d/model-colours.svelte';

  let open = $state(false);
</script>

<div class="mc" data-testid="cfg-model-colours">
  <label class="mc-row">{t('modelColours.title')}
    <select value={modelColours.scheme} onchange={(e) => { modelColours.scheme = e.currentTarget.value as ColourScheme; }} data-testid="cfg-model-colours-scheme">
      {#each COLOUR_SCHEMES as s (s)}<option value={s}>{t(`modelColours.${s}`)}</option>{/each}
    </select>
  </label>
  <label class="mc-row">{t('modelColours.masonry')}
    <select value={modelColours.masonry} onchange={(e) => { modelColours.masonry = e.currentTarget.value as MasonryLook; }} data-testid="cfg-model-masonry">
      {#each MASONRY_LOOKS as m (m)}<option value={m}>{t(`modelColours.masonry.${m}`)}</option>{/each}
    </select>
  </label>
  <button type="button" class="mc-toggle" onclick={() => (open = !open)} aria-expanded={open} data-testid="cfg-model-colours-edit">{open ? '▾' : '▸'} {t('modelColours.edit')}</button>
  {#if open}
    <ul class="mc-list">
      {#each schemeKeys(modelColours.scheme) as k (k)}
        <li>
          <input type="color" value={modelColours.css(k)} oninput={(e) => modelColours.set(k, e.currentTarget.value)} aria-label={colourLabel(k)} data-testid="cfg-model-colour-{k}" />
          <span class:mc-changed={modelColours.changed(k)}>{colourLabel(k)}</span>
        </li>
      {/each}
    </ul>
    <button type="button" class="mc-reset" onclick={() => modelColours.reset()} data-testid="cfg-model-colours-reset">{t('modelColours.reset')}</button>
  {/if}
</div>

<style>
  .mc { display: flex; flex-direction: column; gap: 0.3rem; }
  .mc-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-size: 0.75rem; color: var(--st-text-2); }
  .mc-row select { font-size: 0.72rem; }
  .mc-toggle, .mc-reset { align-self: flex-start; background: none; border: none; color: var(--st-text-2); font-size: 0.68rem; cursor: pointer; padding: 0; }
  .mc-reset { text-decoration: underline; }
  .mc-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 3px 8px; }
  .mc-list li { display: flex; align-items: center; gap: 5px; font-size: 0.66rem; color: var(--st-text-2); min-width: 0; }
  .mc-list span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mc-list input[type='color'] { width: 18px; height: 16px; padding: 0; border: 1px solid var(--st-border); border-radius: 3px; background: none; flex: none; cursor: pointer; }
  .mc-changed { color: var(--st-text); font-weight: 600; }
</style>
