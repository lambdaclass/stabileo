<script lang="ts">
  import { t } from '../../../lib/i18n';

  let { label, count, least = 0, most = 12, dia, dias, onchange, testid }: {
    label: string; /** Left out where the number of bars is fixed. */ count?: number; least?: number; most?: number; dia: number; dias: readonly number[];
    onchange: (patch: { count?: number; dia?: number }) => void; testid: string;
  } = $props();
  const next = $derived({ thin: dias.filter((d) => d < dia).at(-1), thick: dias.find((d) => d > dia) });
</script>

<div class="rbs" role="group" aria-label={label} data-testid={testid}>
  {#if count !== undefined}
    {@const n = count}
    <button type="button" disabled={n <= least} aria-label="{t('rcSheets.ed.count')} −" title="{label} −" onclick={() => onchange({ count: n - 1 })} data-testid="rc-step-less">−</button>
    <output>{n}</output>
    <button type="button" disabled={n >= most} aria-label="{t('rcSheets.ed.count')} +" title="{label} +" onclick={() => onchange({ count: n + 1 })} data-testid="rc-step-more">+</button>
  {/if}
  <button type="button" class="d" disabled={next.thin === undefined} aria-label="{t('rcSheets.ed.dia')} −" title="{t('rcSheets.ed.dia')} −" onclick={() => onchange({ dia: next.thin! })} data-testid="rc-step-thin">‹</button>
  <output>Ø{dia}</output>
  <button type="button" disabled={next.thick === undefined} aria-label="{t('rcSheets.ed.dia')} +" title="{t('rcSheets.ed.dia')} +" onclick={() => onchange({ dia: next.thick! })} data-testid="rc-step-thick">›</button>
</div>

<style>
  .rbs { display: inline-flex; align-items: center; border: 1px solid var(--st-hair); border-radius: 5px; background: var(--st-surface); overflow: hidden; }
  button { width: 1.5rem; height: 1.5rem; padding: 0; border: none; background: none; color: var(--st-text); font-size: 0.8rem; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--st-selected-bg); }
  button:focus-visible { outline: 2px solid var(--st-focus, var(--st-info)); outline-offset: -2px; }
  button:disabled { color: var(--st-text-3); opacity: 0.5; cursor: default; }
  .d { border-left: 1px solid var(--st-hair); }
  .d:first-child { border-left: none; }
  output { min-width: 1.4em; text-align: center; font-size: 0.7rem; font-family: var(--st-mono); color: var(--st-text); }
  @media (pointer: coarse) { button { width: 2.5rem; height: 2.5rem; } }
</style>
