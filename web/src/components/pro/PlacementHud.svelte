<script lang="ts">
  import { editorActivity } from '../../lib/utils/editor-activity';
  const editorActive = editorActivity();
  /**
   * The placement bar over the viewport: what is being placed, where the anchor will land, the
   * welds it will make, typed coordinates, and the keys. While it is up, the keyboard belongs to
   * the placement: R, Shift+R, F, Tab, Enter and Esc drive it, camera keys still move the view,
   * and every other shortcut (undo included) is held back, because nothing is in the model yet.
   */
  import { placementStore } from '../../lib/store/placement.svelte';
  import { t, tp } from '../../lib/i18n';
  import { untrack } from 'svelte';
  import { keyPlace, placementKeyAction } from '../../lib/store/placement-keys';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { uiStore } from '../../lib/store';
  import { coordLabels, modelCoords, shownCoords } from '../../lib/axes/display';

  // In the plane workspace the vertical is stored as `y` and shown as Z, and there is no third axis.
  const plane = $derived(!uiStore.is3DWorkspace);
  const labels = $derived(coordLabels(!plane));

  const mm = (v: number) => Math.round(v * 1000) / 1000;
  let tx = $state(0), ty = $state(0), tz = $state(0);
  let typing = $state(false);

  const preview = $derived.by(() => { void placementStore.revision; return placementStore.mergePreview(); });

  // The fields follow the pointer until the user types in one; from then on they hold what was
  // typed, until the placement ends.
  $effect(() => {
    void placementStore.revision;
    if (!placementStore.active) { untrack(() => { typing = false; }); return; }
    if (untrack(() => typing)) return;
    const p = placementStore.target;
    const [a, b, c = 0] = shownCoords({ x: p[0], y: p[1], z: p[2] }, !plane);
    tx = mm(a); ty = mm(b); tz = mm(c);
  });

  const typed = $derived.by((): [number, number, number] | null => {
    const v = [tx, ty, tz];
    if (!v.every(Number.isFinite)) return null;
    const m = modelCoords(v, !plane);
    return [m.x, m.y, plane ? tz : m.z];
  });

  function onKey(e: KeyboardEvent) {
    if (!editorActive()) return;
    if (!placementStore.active) return;
    const place = keyPlace(e.target);
    const action = placementKeyAction(e, place);
    if (action === 'pass') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (action === 'cancel') placementStore.cancel();
    else if (action === 'commitAt') { if (typed) placementStore.commitAt(typed, e.shiftKey); else placementStore.commit(e.shiftKey); }
    else if (action === 'commit') placementStore.commit(e.shiftKey);
    else if (action === 'cycleAnchor') placementStore.cycleAnchor(e.shiftKey ? -1 : 1);
    else if (action === 'rotate') placementStore.rotate(e.shiftKey ? -90 : 90);
    else if (action === 'mirror') placementStore.mirror();
  }
</script>

<svelte:window onkeydowncapture={onKey} />

{#if placementStore.active}
  <div class="ph" data-placement-hud data-testid="placement-hud" role="toolbar" aria-label={t('placement.title')}>
    <div class="ph-head">
      <span class="ph-title">{placementStore.label}</span>
      <span class="ph-target" data-testid="placement-target">{placementStore.targetLabel}</span>
    </div>
    <div class="ph-row">
      <span data-testid="placement-anchor">{tp('placement.anchor', { k: placementStore.anchorIndex + 1, n: placementStore.anchors.length })}</span>
      <span data-testid="placement-rotation">{tp('placement.rotation', { deg: placementStore.rotation })}</span>
      {#if placementStore.mirrored}<span data-testid="placement-mirrored">{t('placement.mirrored')}</span>{/if}
      <span class="ph-welds" data-testid="placement-welds">{tp('placement.welds', { n: preview.welds.length })}</span>
      {#if preview.supportKept > 0}<span class="ph-welds">{tp('placement.supportKept', { n: preview.supportKept })}</span>{/if}
    </div>
    <div class="ph-row">
      <label>{labels[0]} <QuantityInput bind:value={() => tx, (v) => { tx = v; typing = true; }} quantity="length" cls="ph-num" testid="placement-x" /></label>
      <label>{labels[1]} <QuantityInput bind:value={() => ty, (v) => { ty = v; typing = true; }} quantity="length" cls="ph-num" testid="placement-y" /></label>
      {#if !plane}<label>{labels[2]} <QuantityInput bind:value={() => tz, (v) => { tz = v; typing = true; }} quantity="length" cls="ph-num" testid="placement-z" /></label>{/if}
      {#if placementStore.mode === 'insert'}
        <label class="ph-check"><input type="checkbox" bind:checked={placementStore.withLoads} /> {t('placement.withLoads')}</label>
        <label class="ph-check"><input type="checkbox" bind:checked={placementStore.withSupports} /> {t('placement.withSupports')}</label>
      {/if}
      <button class="pk-btn pk-btn-primary" disabled={!typed} onclick={() => typed && placementStore.commitAt(typed)} data-testid="placement-place">{t('placement.place')}</button>
      <button class="pk-btn" onclick={() => placementStore.cancel()} data-testid="placement-cancel">{t('placement.cancel')}</button>
    </div>
    <div class="ph-keys">{t('placement.keys')}</div>
  </div>
{/if}

<style>
  .ph {
    position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 30;
    background: var(--st-surface); border: 1px solid var(--st-accent); border-radius: var(--st-radius);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); padding: 6px 10px; display: flex; flex-direction: column; gap: 4px;
    font-size: 0.74rem; color: var(--st-text-2); max-width: min(760px, calc(100% - 32px));
  }
  .ph-head { display: flex; gap: 10px; align-items: baseline; }
  .ph-title { font-weight: 600; color: var(--st-text); }
  .ph-target { color: var(--st-interactive); font-family: var(--st-mono); }
  .ph-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .ph-row label { display: flex; gap: 4px; align-items: center; }
  .ph-row :global(input.ph-num) { width: 64px; font-family: var(--st-mono); }
  .ph-check { font-size: 0.74rem; }
  .ph-welds { color: var(--st-warn); }
  .ph-keys { font-size: 0.74rem; color: var(--st-text-3); }
</style>
