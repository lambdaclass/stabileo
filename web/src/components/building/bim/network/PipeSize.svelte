<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { pipeFigure, pipeUnit } from '../../../../lib/building/format';
  import { fromQ } from '../../../../lib/store/display-units.svelte';
  import { isRound, type Section } from '../../../../lib/building/network/types';

  let { size, shape = false, onchange }: { size: Section; /** Whether it can be made round or rectangular here. */ shape?: boolean; onchange: (s: Section) => void } = $props();
  const read = (e: Event): number => { const v = Number((e.currentTarget as HTMLInputElement).value); return pipeUnit() === 'in' ? fromQ(v, 'sectionDim') : v / 1000; };
  const set = (e: Event, put: (v: number) => Section) => { const v = read(e); if (v >= 0.005 && v <= 4) onchange(put(v)); else (e.currentTarget as HTMLInputElement).value = pipeFigure(isRound(size) ? size.d : size.w); };
</script>

<span class="size">
  {#if shape}<select value={isRound(size) ? 'round' : 'box'} aria-label={t('bim.net.shape')} onchange={(e) => onchange(e.currentTarget.value === 'round' ? { d: isRound(size) ? size.d : Math.min(size.w, size.h) } : isRound(size) ? { w: size.d, h: size.d } : size)} data-testid="size-shape"><option value="round">{t('bim.net.round')}</option><option value="box">{t('bim.net.box')}</option></select>{/if}
  {#if isRound(size)}<b>Ø</b><input type="number" step="any" min="0" value={pipeFigure(size.d)} aria-label={t('bim.net.size')} onchange={(e) => set(e, (d) => ({ d }))} data-testid="size-d" />
  {:else}{@const q = size}<input type="number" step="any" min="0" value={pipeFigure(q.w)} aria-label={t('bim.width')} onchange={(e) => set(e, (w) => ({ w, h: q.h }))} data-testid="size-w" /><b>×</b><input type="number" step="any" min="0" value={pipeFigure(q.h)} aria-label={t('bim.height')} onchange={(e) => set(e, (h) => ({ w: q.w, h }))} data-testid="size-h" />{/if}
  <i>{pipeUnit()}</i>
</span>

<style>
  .size { display: inline-flex; align-items: center; gap: 5px; font-size: 0.78rem; } b { font-weight: 500; color: var(--st-text-2); } i { font-style: normal; color: var(--st-text-2); }
  input { width: 54px; height: 30px; padding: 0 7px; box-sizing: border-box; font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  select { height: 30px; font: inherit; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  @media (max-width: 767px) { input, select { height: 40px; } input { width: 76px; } }
</style>
