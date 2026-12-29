<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { WHOLE, type BoxShare } from '../../../lib/rc-sheets/rebar-view';

  let { share = $bindable<BoxShare | null>(null) }: { share?: BoxShare | null } = $props();
  const GAP = 0.02;
  function set(axis: number, end: 0 | 1, e: Event) {
    const el = e.currentTarget as HTMLInputElement, side = share![axis]!;
    const v = end === 0 ? Math.min(el.valueAsNumber, side[1] - GAP) : Math.max(el.valueAsNumber, side[0] + GAP);
    el.value = String(v);
    share = share!.map((s, i) => (i === axis ? (end === 0 ? [v, s[1]] : [s[0], v]) : s)) as BoxShare;
  }
</script>

<div class="box" data-testid="rc-rebar-box">
  <label class="tick"><input type="checkbox" checked={!!share} onchange={(e) => (share = e.currentTarget.checked ? WHOLE.map((s) => [...s]) as BoxShare : null)} data-testid="rc-rebar-box-on" /> <span>{t('rcSheets.r3d.box')}</span></label>
  {#if share}
    {#each ['X', 'Y', 'Z'] as axis, i (axis)}
      <div class="side">
        <span>{axis}</span>
        <div class="track">
          <span class="fill" style="left: {share[i]![0] * 100}%; right: {(1 - share[i]![1]) * 100}%"></span>
          <input type="range" min="0" max="1" step="0.005" value={share[i]![0]} oninput={(e) => set(i, 0, e)} aria-label={tp('rcSheets.r3d.boxFrom', { axis })} data-testid="rc-rebar-box-{axis}-0" />
          <input type="range" min="0" max="1" step="0.005" value={share[i]![1]} oninput={(e) => set(i, 1, e)} aria-label={tp('rcSheets.r3d.boxTo', { axis })} data-testid="rc-rebar-box-{axis}-1" />
        </div>
      </div>
    {/each}
  {/if}
</div>

<style>
  .box { display: grid; gap: 6px; font-size: 0.74rem; color: var(--st-text-2); }
  .tick { display: flex; align-items: center; gap: 6px; cursor: pointer; }
  .side { display: grid; grid-template-columns: 1.2em 1fr; align-items: center; gap: 6px; font-family: var(--st-mono); }
  .track { position: relative; height: 22px; }
  .track::before, .fill { content: ''; position: absolute; top: 10px; height: 3px; border-radius: 2px; }
  .track::before { left: 0; right: 0; background: var(--st-hair-strong); }
  .fill { background: var(--st-accent); }
  .track input { position: absolute; inset: 0; width: 100%; height: 22px; margin: 0; background: none; appearance: none; pointer-events: none; }
  .track input::-webkit-slider-thumb { appearance: none; pointer-events: auto; width: 16px; height: 16px; border-radius: 50%; background: var(--st-surface); border: 2px solid var(--st-accent); cursor: ew-resize; }
  .track input::-moz-range-thumb { pointer-events: auto; width: 12px; height: 12px; border-radius: 50%; background: var(--st-surface); border: 2px solid var(--st-accent); cursor: ew-resize; }
  .track input:focus-visible { outline: none; }
  .track input:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
