<script module lang="ts">
  let infoTipSeq = 0;
  let closeOpen: (() => void) | null = null;
</script>

<script lang="ts">
  /**
   * The explanation of a heading or option, behind a small "i" beside it: hover or focus shows it,
   * a click or a tap pins it until the next press elsewhere or Escape.
   */
  import type { Snippet } from 'svelte';
  import { onDestroy } from 'svelte';
  import { portal } from '../lib/utils/portal';
  import { placeTip, type TipPlace } from '../lib/utils/tip-placement';
  import { t } from '../lib/i18n';

  interface Props {
    text?: string;
    children?: Snippet;
    label?: string;
    testid?: string;
    class?: string;
  }

  const { text = '', children, label, testid, class: cls = '' }: Props = $props();

  const tipId = `infotip-${++infoTipSeq}`;
  let open = $state(false);
  let pinned = $state(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let btn = $state<HTMLButtonElement | null>(null);
  let tipEl = $state<HTMLElement | null>(null);
  let place = $state<TipPlace | null>(null);

  function show() {
    if (closeOpen && closeOpen !== hide) closeOpen();
    closeOpen = hide;
    open = true;
  }

  function hide() {
    if (timer) { clearTimeout(timer); timer = null; }
    open = false;
    pinned = false;
    place = null;
    if (closeOpen === hide) closeOpen = null;
  }

  function onEnter(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || open) return;
    timer = setTimeout(show, 250);
  }

  function onLeave(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pinned) hide();
  }

  function onClick(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (pinned) { hide(); return; }
    show();
    pinned = true;
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) { e.stopPropagation(); hide(); }
  }

  function reposition() {
    if (!btn || !tipEl) return;
    const r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight || (r.width === 0 && r.height === 0)) { hide(); return; }
    place = placeTip(r, tipEl.offsetWidth, tipEl.offsetHeight, window.innerWidth, window.innerHeight);
  }

  $effect(() => {
    if (!open || !tipEl) return;
    reposition();
    const away = (e: Event) => {
      const target = e.target as Node | null;
      if (target && (btn?.contains(target) || tipEl?.contains(target))) return;
      hide();
    };
    // Capture: the first Escape closes the tip, not the dialog it stands over.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); hide(); } };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  });

  onDestroy(hide);
</script>

<button
  type="button"
  class="info-tip {cls}"
  class:on={open}
  bind:this={btn}
  aria-label={label ?? t('common.moreInfo')}
  aria-expanded={open}
  aria-describedby={open ? tipId : undefined}
  data-testid={testid}
  data-info-tip
  data-tip={text || undefined}
  onpointerenter={onEnter}
  onpointerleave={onLeave}
  onfocus={(e) => { if ((e.currentTarget as HTMLElement).matches(':focus-visible')) show(); }}
  onblur={() => { if (!pinned) hide(); }}
  onclick={onClick}
  onkeydown={onKey}
  onmousedown={(e) => e.stopPropagation()}
><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3" /><circle cx="8" cy="5" r="0.95" fill="currentColor" /><path d="M8 7.3v4.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg></button>
{#if open}
  <div
    class="info-tip-pop"
    class:above={place ? !place.below : false}
    use:portal
    bind:this={tipEl}
    id={tipId}
    role="tooltip"
    data-testid={testid ? `${testid}-tip` : undefined}
    style:top="{place?.top ?? -9999}px"
    style:left="{place?.left ?? -9999}px"
    style:--arrow-left="{place?.arrowLeft ?? 0}px"
  >{#if children}{@render children()}{:else}{text}{/if}</div>
{/if}

<style>
  /* Doubled class: panels style their own `button`s, and a padding or a fill of theirs would
     overflow or repaint the mark. */
  .info-tip.info-tip {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    min-width: 0;
    min-height: 0;
    margin: 0 0 0 2px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 50%;
    background: none;
    box-shadow: none;
    color: var(--st-text-3);
    vertical-align: middle;
    cursor: help;
    line-height: 1;
    font: inherit;
    text-transform: none;
    overflow: visible;
  }
  .info-tip.info-tip:hover,
  .info-tip.info-tip.on,
  .info-tip.info-tip:focus-visible {
    color: var(--st-text);
    border-color: var(--st-hair-strong);
  }
  .info-tip.info-tip:focus-visible {
    outline: 2px solid var(--st-interactive, currentColor);
    outline-offset: 1px;
  }
  @media (pointer: coarse) {
    .info-tip.info-tip { position: static; width: 24px; height: 44px; margin: -13px -3px -13px 0; }
    .info-tip.info-tip.on { border-color: transparent; }
    .info-tip svg { width: 15px; height: 15px; }
  }

  .info-tip-pop {
    position: fixed;
    z-index: 12000;
    width: max-content;
    max-width: min(300px, calc(100vw - 16px));
    padding: 7px 9px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2);
    color: var(--st-text-2);
    font-size: 0.72rem;
    font-weight: 400;
    line-height: 1.45;
    letter-spacing: normal;
    text-align: left;
    text-transform: none;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .info-tip-pop::before {
    content: '';
    position: absolute;
    top: -5px;
    left: calc(var(--arrow-left) - 4px);
    width: 8px;
    height: 8px;
    border-left: 1px solid var(--st-hair-strong);
    border-top: 1px solid var(--st-hair-strong);
    background: var(--st-surface);
    transform: rotate(45deg);
  }
  .info-tip-pop.above::before {
    top: auto;
    bottom: -5px;
    transform: rotate(225deg);
  }
  @media (pointer: coarse) {
    .info-tip-pop { font-size: 0.8rem; }
  }
</style>
