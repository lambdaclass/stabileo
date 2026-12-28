<script lang="ts">
  /**
   * "Draw this in the model" — the one place a drawing mode is entered.
   *
   * ── Why the ribbon no longer does this ─────────────────────────────
   *
   * A command in the top bar opens a PANEL. It used to also arm the pointer,
   * which made one press do two things and left the reader in a drawing mode
   * they had not asked to be in: opening the Nodes table to read a coordinate
   * meant the next click on the model left a node behind.
   *
   * So the bar says where you are and this says what you are doing. Exactly
   * one button is lit up there, and it is always the panel on screen; being
   * in a drawing mode is said by the pointer box over the model — which is
   * also where you leave it, because that is where the pointer is.
   *
   * A second press disarms, because a control that can only be switched on
   * makes the reader hunt for the way out.
   */
  import { uiStore } from '../../lib/store';
  import { t, tp, capitalized } from '../../lib/i18n';
  import Icon from '../ribbon/Icon.svelte';
  import { drawState } from '../../lib/store/draw-state.svelte';

  interface Props {
    /** The pointer tool this arms — `uiStore.currentTool`. */
    tool: string;
    /** What is being drawn, for the label: "Draw NODE in the model". */
    label: string;
    icon?: string;
    testid?: string;
  }

  const { tool, label, icon = 'node', testid = 'draw-in-model' }: Props = $props();

  const armed = $derived(uiStore.currentTool === tool);
</script>

<button
  class="dim-btn"
  class:on={armed}
  aria-pressed={armed ? 'true' : 'false'}
  data-testid={testid}
  onclick={() => {
    if (armed) { drawState.stop(); return; }
    drawState.writing = null;
    uiStore.currentTool = tool as never;
  }}
  title={armed ? t('pro.drawStopHint') : t('pro.drawStartHint')}
>
  <Icon name={icon} size={13} />
  <span>{armed ? t('pro.drawStop') : capitalized(tp('pro.drawWhat', { what: label }))}</span>
</button>

<style>
  /*
     Sits in the panel's action row beside Apply and Clear, not as a band
     across the panel. A full-width slab announced itself as the most
     important thing on screen, which it is not: it is one of the three or
     four things you can do to this kind of entity.
  */
  .dim-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0.24rem 0.45rem;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.74rem;
    white-space: nowrap;
    cursor: pointer;
  }

  .dim-btn:hover { color: var(--st-text); border-color: var(--st-accent); }

  /* Armed reads as a state, not as a hover: the reader is IN this mode until
     they leave it, and the model is about to respond to their clicks. */
  .dim-btn.on {
    background: var(--st-accent-fill);
    border-color: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }

  .dim-btn:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
</style>
