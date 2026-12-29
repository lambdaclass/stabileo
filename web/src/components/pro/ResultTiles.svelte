<script lang="ts">
  import Icon from '../ribbon/Icon.svelte';

  export interface ResultTile { id: string; icon: string; rotate?: number; symbol?: string; name: string; enabled: boolean; active: boolean }
  let { tiles, onpick, testid = (id: string) => `result-tile-${id}`, label }: {
    tiles: readonly ResultTile[];
    onpick: (id: string) => void;
    testid?: (id: string) => string;
    label: string;
  } = $props();
</script>

<div class="rt" role="menu" aria-label={label}>
  {#each tiles as tile (tile.id)}
    <button class="rt-tile" class:on={tile.active} role="menuitemradio" aria-checked={tile.active} disabled={!tile.enabled}
      onclick={() => onpick(tile.id)} title={tile.symbol ? `${tile.symbol} · ${tile.name}` : tile.name} data-testid={testid(tile.id)}>
      <span class="rt-icon"><Icon name={tile.icon} rotate={tile.rotate ?? 0} size={22} /></span>
      <span class="rt-text">
        {#if tile.symbol}<span class="rt-sym">{tile.symbol}</span>{/if}
        <span class="rt-name" class:solo={!tile.symbol}>{tile.name}</span>
      </span>
    </button>
  {/each}
</div>

<style>
  .rt { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 6px; width: 21rem; max-width: calc(100vw - 24px); }
  .rt-tile {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 6px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: 6px;
    color: var(--st-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, color 0.12s;
  }
  .rt-tile:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); border-color: var(--st-hair-strong); }
  .rt-tile.on { border-color: var(--st-accent); color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 10%, var(--st-surface-2)); }
  .rt-tile:disabled { opacity: 0.4; cursor: not-allowed; }
  .rt-tile:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .rt-icon { display: flex; flex: none; }
  .rt-text { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
  .rt-sym { font-family: var(--st-mono); font-size: 0.86rem; font-weight: 600; color: inherit; }
  .rt-name { font-size: 0.72rem; line-height: 1.25; color: var(--st-text-3); }
  .rt-name.solo { font-size: 0.8rem; font-weight: 600; color: inherit; }
  .rt-tile.on .rt-name { color: inherit; }
</style>
