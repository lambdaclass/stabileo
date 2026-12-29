<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  /**
   * The drafting aids on the status bar, as AutoCAD has them while drawing on the plan: object
   * snaps (with the template's and the model's points, each on or off), ortho, polar angles,
   * object tracking, and the direction lines are drawn in. Each is a toggle with its key.
   */
  import { planDraw, STRUCTURE_SNAPS } from '../../lib/store/plan-draw.svelte';
  import { OSNAP_MODES } from '../../lib/model/osnap-modes';
  import { uiStore } from '../../lib/store/ui.svelte';
  import { t } from '../../lib/i18n';
  import { axisName } from '../../lib/axes/display';

  let open = $state(false);
  const STEPS = [90, 45, 30, 15, 10, 5];
  const DIRECTIONS = ['free', 'x', 'y'] as const;
</script>

<div class="da" role="toolbar" aria-label={t('aids.title')} data-testid="drafting-aids">
  <span class="da-snap">
    <button class="da-t" class:on={planDraw.snap.on} aria-pressed={planDraw.snap.on} onclick={() => planDraw.setSnap('on', !planDraw.snap.on)} title={t('aids.snapHint')} data-testid="plan-snap-on">{t('aids.snap')} <kbd>F3</kbd></button>
    <button class="da-more" aria-expanded={open} onclick={() => (open = !open)} aria-label={t('planDraw.snaps')} data-testid="plan-draw-snaps">▴</button>
    {#if open}
      <div class="da-pop" role="group" aria-label={t('planDraw.snaps')} data-testid="plan-draw-snaps-pop">
        <div class="da-group" class:off={!planDraw.snap.on}>
          <span>{t('planDraw.snapGroup.template')}</span>
          <label><input type="checkbox" checked={planDraw.snap.template} disabled={!planDraw.snap.on} onchange={(e) => planDraw.setSnap('template', e.currentTarget.checked)} data-testid="plan-snap-template" /> {t('planDraw.snapTemplate')}</label>
          {#each OSNAP_MODES as m (m)}
            <label class="da-sub"><input type="checkbox" checked={uiStore.osnapModes.has(m)} disabled={!planDraw.snap.on || !planDraw.snap.template} onchange={() => uiStore.toggleOsnap(m)} data-testid="plan-osnap-{m}" /> {t(`osnap.${m}`)}</label>
          {/each}
        </div>
        <div class="da-group" class:off={!planDraw.snap.on}>
          <span>{t('planDraw.snapGroup.model')}<InfoTip text={t('planDraw.snapsNote')} /></span>
          {#each STRUCTURE_SNAPS as k (k)}
            <label><input type="checkbox" checked={planDraw.snap[k]} disabled={!planDraw.snap.on} onchange={(e) => planDraw.setSnap(k, e.currentTarget.checked)} data-testid="plan-snap-{k}" /> {t(`planDraw.snapTo.${k}`)}</label>
          {/each}
        </div>
      </div>
    {/if}
  </span>
  <button class="da-t" class:on={planDraw.orthoLock} aria-pressed={planDraw.orthoLock} onclick={() => (planDraw.orthoLock = !planDraw.orthoLock)} title={t('aids.orthoHint')} data-testid="plan-snap-ortho">{t('aids.ortho')} <kbd>F8</kbd></button>
  <span class="da-polar">
    <button class="da-t" class:on={planDraw.aids.polar} aria-pressed={planDraw.aids.polar} onclick={() => planDraw.setAid('polar', !planDraw.aids.polar)} title={t('aids.polarHint')} data-testid="aid-polar">{t('aids.polar')} <kbd>F10</kbd></button>
    <select value={planDraw.aids.polarStep} onchange={(e) => planDraw.setAid('polarStep', Number(e.currentTarget.value))} aria-label={t('aids.polarStep')} data-testid="aid-polar-step">
      {#each STEPS as d (d)}<option value={d}>{d}°</option>{/each}
    </select>
  </span>
  <button class="da-t" class:on={planDraw.aids.track} aria-pressed={planDraw.aids.track} onclick={() => planDraw.setAid('track', !planDraw.aids.track)} title={t('aids.trackHint')} data-testid="aid-track">{t('aids.track')} <kbd>F11</kbd></button>
  <span class="da-dir" role="radiogroup" aria-label={t('aids.direction')} title={t('aids.directionHint')}>
    {#each DIRECTIONS as d (d)}<button class:on={planDraw.aids.direction === d} role="radio" aria-checked={planDraw.aids.direction === d} onclick={() => planDraw.setAid('direction', d)} data-testid="aid-dir-{d}">{d === 'free' ? t('aids.dir.free') : axisName(d === 'x' ? 0 : 1)}</button>{/each}
  </span>
</div>

<style>
  .da { display: inline-flex; align-items: center; gap: 4px; font-size: 0.64rem; }
  .da-t { border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text-3); font: inherit; padding: 0 5px; border-radius: 3px; cursor: pointer; line-height: 1.5; }
  .da-t.on { color: var(--st-text); border-color: var(--st-interactive, var(--st-accent)); background: var(--st-surface-3); }
  .da-t kbd { font: inherit; font-size: 0.56rem; color: var(--st-text-3); }
  .da-snap, .da-polar { position: relative; display: inline-flex; align-items: center; gap: 1px; }
  .da-more { border: none; background: none; color: var(--st-text-3); cursor: pointer; font-size: 0.6rem; padding: 0 2px; }
  .da-polar select { font: inherit; font-size: 0.6rem; background: var(--st-surface); color: var(--st-text-2); border: 1px solid var(--st-hair-strong); border-radius: 3px; }
  .da-dir { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: 3px; overflow: hidden; }
  .da-dir button { border: none; background: none; color: var(--st-text-3); font: inherit; padding: 0 5px; cursor: pointer; }
  .da-dir button + button { border-left: 1px solid var(--st-hair-strong); }
  .da-dir button.on { background: var(--st-surface-3); color: var(--st-text); }
  .da-pop { position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 30; min-width: 15rem; display: flex; flex-direction: column; gap: 3px; padding: 8px 10px;
    background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35); font-size: 0.7rem; }
  .da-pop label { display: flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .da-group { display: flex; flex-direction: column; gap: 2px; padding-top: 4px; border-top: 1px solid var(--st-hair); }
  .da-group:first-child { border-top: none; padding-top: 0; }
  .da-group > span { font-size: 0.62rem; color: var(--st-text-3); text-transform: uppercase; letter-spacing: 0.04em; }
  .da-group.off { opacity: 0.5; }
  .da-sub { padding-left: 14px; }
  .da-note { margin: 2px 0 0; font-size: 0.62rem; color: var(--st-text-3); }
</style>
