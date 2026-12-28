<script lang="ts">
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { bar3dLength, type Rebar3d } from '../../../lib/rc-sheets/rebar-3d-geometry';
  import { kindKey } from '../../../lib/rc-sheets/schedule/exports';
  import { barWeight } from '../../../lib/rc-sheets/rebar-view';
  import { storeyLabel } from '../../../lib/rc-sheets/storeys';
  import { portal } from '../../../lib/utils/portal';
  import { placeTip } from '../../../lib/utils/tip-placement';

  let { bar, set, name, x, y, onisolate, onopen, onclose }: {
    bar: Rebar3d; set: readonly Rebar3d[]; name: string; x: number; y: number;
    onisolate?: () => void; onopen?: () => void; onclose: () => void;
  } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const storey = $derived(bar.storey ?? bar.level ?? '');
  const weight = $derived(set.reduce((s, b) => s + barWeight(b), 0));
  let w = $state(0), h = $state(0);
  const at = $derived(placeTip(new DOMRect(x, y, 0, 0), w, h, window.innerWidth, window.innerHeight));
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } }} />
<div class="card" use:portal bind:clientWidth={w} bind:clientHeight={h} style="left: {at.left}px; top: {at.top}px" role="dialog" aria-label={name} data-testid="rc-rebar-card">
  <header><strong>{name}</strong>{#if storey}<span>{storeyLabel(storey, t)}</span>{/if}<button type="button" class="x" onclick={onclose} aria-label={t('rcSheets.close')} data-testid="rc-rebar-card-close">✕</button></header>
  <p><b data-testid="rc-rebar-card-bars">{set.length} Ø{bar.dia}</b> {t(kindKey(bar.kind))}{bar.mark ? ` · ${bar.mark}` : ''}</p>
  <p class="dim">{tp('rcSheets.r3d.each', { len: fmt(bar3dLength(bar)), kg: fmt(weight, 1) })}</p>
  {#if bar.unverified}<p class="bad">{t('rcSheets.r3d.notVerified')}</p>{/if}
  {#if onisolate || onopen}
    <footer>
      {#if onisolate}<button type="button" onclick={onisolate} data-testid="rc-rebar-card-isolate">{t('rcSheets.r3d.isolate')}</button>{/if}
      {#if onopen}<button type="button" onclick={onopen} data-testid="rc-rebar-card-open">{t('rcSheets.r3d.openRow')}</button>{/if}
    </footer>
  {/if}
</div>

<style>
  .card { position: fixed; z-index: 900; display: grid; gap: 4px; min-width: 180px; max-width: min(300px, calc(100vw - 16px)); box-sizing: border-box; padding: 8px 10px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: 8px; box-shadow: 0 4px 14px rgb(0 0 0 / 0.2); font-size: 0.76rem; color: var(--st-text); }
  header { display: flex; align-items: baseline; gap: 8px; }
  header span { color: var(--st-text-2); }
  .x { margin-left: auto; min-width: 24px; min-height: 24px; background: none; border: none; color: var(--st-text-2); cursor: pointer; }
  p { margin: 0; }
  .dim { color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .bad { color: var(--st-danger); }
  footer { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  footer button { font-size: 0.74rem; padding: 5px 9px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  footer button:hover { background: var(--st-surface-3); }
</style>
