<script lang="ts">
  import { t } from '../lib/i18n';

  /** The triad opens the axes picker: a caret at rest, the dock's tile and its name under the pointer. */
  let { hover, size, z }: { hover: boolean; size: number; z: number } = $props();
</script>

<span class="axes-affordance" class:hover style:--ax-size="{size}px" style:--ax-z={z} aria-hidden="true">
  <span class="axes-affordance-caret"></span>
  <span class="axes-affordance-label">{t('axes.open')}</span>
</span>

<style>
  .axes-affordance {
    position: absolute;
    left: 8px;
    bottom: 8px;
    width: var(--ax-size);
    height: var(--ax-size);
    border: 1px solid transparent;
    border-radius: 10px;
    pointer-events: none;
    z-index: var(--ax-z);
    transition: background 0.15s, border-color 0.15s;
  }
  .axes-affordance.hover {
    border-color: var(--st-hair-strong);
    background: color-mix(in srgb, var(--st-surface-3) 18%, transparent);
  }
  .axes-affordance-caret {
    position: absolute;
    right: 6px;
    bottom: 6px;
    width: 0;
    height: 0;
    border-left: 3px solid transparent;
    border-right: 3px solid transparent;
    border-top: 4px solid currentColor;
    color: var(--st-text-3);
    opacity: 0.75;
  }
  .axes-affordance.hover .axes-affordance-caret { color: var(--st-text); opacity: 1; }
  .axes-affordance-label {
    position: absolute;
    left: 0;
    bottom: calc(100% + 6px);
    padding: 6px 8px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.18);
    color: var(--st-text-2);
    font-size: 0.66rem;
    line-height: 1.4;
    white-space: nowrap;
    opacity: 0;
    transition: opacity 0.12s;
  }
  .axes-affordance.hover .axes-affordance-label { opacity: 1; transition-delay: 0.35s; }
</style>
