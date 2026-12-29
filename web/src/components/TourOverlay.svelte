<script lang="ts">
  import { tourStore, actionAdvances } from '../lib/store/tour.svelte';
  import { t } from '../lib/i18n';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { pickSide, placeCard, phoneCardAtTop } from '../lib/tour/card-placement';

  const PADDING_DEFAULT = 8;
  const CARD_W = 380;
  const CARD_W_MOBILE = 320;

  let cardX = $state(0);
  let cardY = $state(0);
  let cardH = $state(220); // measured card height, default estimate
  let vw = $state(window.innerWidth);
  let vh = $state(window.innerHeight);
  let rafId: number | null = null;
  let cardEl: HTMLDivElement | undefined = $state();
  let autoAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
  let autoAdvanceArmed = $state(false); // true when waitFor was false on step entry
  let phoneTop = $state(false);

  function isMobile() { return vw < 768; }

  // --- Position polling ---
  function tick() {
    if (!tourStore.isActive) return;
    revealTarget();
    tourStore.updateTargetRect();
    vw = window.innerWidth;
    vh = window.innerHeight;
    // Measure real card height
    if (cardEl) {
      const h = cardEl.getBoundingClientRect().height;
      if (h > 0) cardH = h;
    }
    computeCardPosition();
    rafId = requestAnimationFrame(tick);
  }

  onMount(() => {
    if (tourStore.isActive) rafId = requestAnimationFrame(tick);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (autoAdvanceTimer) clearTimeout(autoAdvanceTimer);
  });

  // Start/stop polling when tour activates/deactivates
  $effect(() => {
    if (tourStore.isActive) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
      document.body.classList.add('tour-active');
    } else {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      document.body.classList.remove('tour-active');
    }
  });

  // Recompute card when step changes + arm autoAdvance
  $effect(() => {
    if (tourStore.isActive && tourStore.currentStep) {
      cardH = 220; // reset estimate for new step
      revealedStep = -1;
      // Arm autoAdvance only if waitFor is currently NOT satisfied
      // This way, if the user navigates back to a step whose condition is already met,
      // the tour won't auto-skip it (they can read it and click Next manually).
      const step = tourStore.currentStep;
      /*
       * `untrack`, and it is load-bearing.
       *
       * This effect asks the step's condition whether it is ALREADY satisfied,
       * to avoid auto-skipping a step the reader navigated back to. Asking
       * subscribes it to whatever the condition reads — the model, for a step
       * waiting on two nodes — so placing the second node re-ran this effect,
       * found the condition now true, and set `autoAdvanceArmed = false`. The
       * advance effect below was disarmed at the exact moment it was supposed
       * to fire, and the walkthrough sat on "place two nodes" forever with
       * both nodes on screen.
       *
       * The question is about the instant the step is entered, so it is asked
       * without listening for the answer to change.
       */
      autoAdvanceArmed = untrack(() => !!(step.autoAdvance && step.waitFor && !step.waitFor()));
      tourStore.armedForTest = autoAdvanceArmed;
      if (autoAdvanceTimer) { clearTimeout(autoAdvanceTimer); autoAdvanceTimer = null; }
      requestAnimationFrame(() => {
        tourStore.updateTargetRect();
        computeCardPosition();
      });
    }
  });

  let revealedStep = -1;

  function revealTarget() {
    const step = tourStore.currentStep;
    if (!step || step.target === 'none' || revealedStep === tourStore.currentStepIndex) return;
    const el = document.querySelector(step.target);
    if (!el) return;
    revealedStep = tourStore.currentStepIndex;
    const r = el.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= window.innerHeight) return;
    el.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Advance when the reader has done the thing, checked on a timer.
   *
   * This was an effect that read the step's condition and relied on Svelte
   * waking it when the answer changed. Three separate hangs came out of that
   * one assumption, each a different way for the wake-up not to arrive:
   *
   *   * the condition read `Map.size`, and `.set()` does not reliably notify;
   *   * the condition read the DOM, which notifies nothing at all;
   *   * the arming effect read the condition too, so it re-ran on the very
   *     change it was waiting for and disarmed the advance a moment before it
   *     was due to fire.
   *
   * Each was fixed on its own and a fourth shape appeared under load. The
   * common cause is not any of them: it is that a walkthrough step's progress
   * was made to depend on fine-grained reactivity, which every future step
   * would also have to get right — a condition an author writes once and
   * cannot test by reading.
   *
   * A poll cannot have this class of bug. Three hundred milliseconds is
   * imperceptible next to the 800 ms pause the advance already takes for the
   * reader to see what they did, and it costs one predicate call, on a step
   * that is waiting by definition.
   */
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  $effect(() => {
    const stepIndex = tourStore.currentStepIndex;
    const step = tourStore.currentStep;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (!tourStore.isActive || !step?.autoAdvance || !step.waitFor) return;

    pollTimer = setInterval(() => {
      if (!tourStore.isActive || tourStore.currentStepIndex !== stepIndex) return;
      // `autoAdvanceArmed` still guards the case this was built for: a reader
      // who walks BACK to a step they have already satisfied should be able to
      // read it, not be bounced forward again.
      if (!autoAdvanceArmed || !step.waitFor?.()) return;
      if (autoAdvanceTimer) return;
      autoAdvanceTimer = setTimeout(() => {
        if (tourStore.isActive && !tourStore.isLastStep && tourStore.currentStepIndex === stepIndex) {
          tourStore.next();
        }
        autoAdvanceTimer = null;
      }, 800);
    }, 300);

    return () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  });

  function computeCardPosition() {
    const step = tourStore.currentStep;
    if (!step) return;
    const cw = isMobile() ? CARD_W_MOBILE : (step.cardWidth ?? CARD_W);

    const rect = tourStore.targetRect;
    if (isMobile()) {
      phoneTop = step.position !== 'center' && step.target !== 'none' && phoneCardAtTop(rect, vh);
      cardX = (vw - cw) / 2;
      cardY = phoneTop ? 10 : vh - cardH - 10;
      return;
    }

    if (step.cardPosition) {
      cardX = clampX(step.cardPosition.x, cw);
      cardY = clampY(step.cardPosition.y);
      return;
    }
    if (!rect || step.position === 'center' || step.target === 'none') {
      cardX = (vw - cw) / 2;
      cardY = Math.max(10, (vh - cardH) / 2 - 40);
      return;
    }

    const pad = step.highlightPadding ?? PADDING_DEFAULT;
    const box = { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 };
    const side = pickSide(step.position, box, cw, cardH, vw, vh);
    const at = placeCard(side, box, cw, cardH, vw, vh);
    cardX = at.x;
    cardY = at.y;
  }

  function clampX(x: number, cw: number) { return Math.max(10, Math.min(vw - cw - 10, x)); }
  function clampY(y: number) { return Math.max(10, Math.min(vh - cardH - 10, y)); }

  function handleKeydown(e: KeyboardEvent) {
    if (!tourStore.isActive) return;
    e.stopPropagation(); // prevent shortcuts (Enter→calcular) from firing during tour
    if (e.key === 'Escape') { tourStore.end(); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      const step = tourStore.currentStep;
      // On autoAdvance steps, don't manually advance — let the waitFor + autoAdvance handle it.
      // Enter should pass through to trigger the underlying action (e.g. calcular).
      if (step?.autoAdvance && e.key === 'Enter') return;
      if (tourStore.isLastStep) tourStore.end();
      else if (tourStore.canAdvance) tourStore.next();
      e.preventDefault();
    }
    else if (e.key === 'ArrowLeft') { tourStore.prev(); e.preventDefault(); }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if tourStore.isActive && tourStore.currentStep}
  {@const step = tourStore.currentStep}
  {@const rect = tourStore.targetRect}
  {@const pad = step.highlightPadding ?? PADDING_DEFAULT}
  {@const cw = isMobile() ? CARD_W_MOBILE : (step.cardWidth ?? CARD_W)}
  {@const opacity = step.overlayOpacity ?? 0.6}

  <div class="tour-overlay">
    <!-- Dark overlay with spotlight hole (SVG mask) -->
    <svg class="tour-svg" viewBox="0 0 {vw} {vh}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <mask id="tour-spotlight-mask">
          <rect x="0" y="0" width={vw} height={vh} fill="white" />
          {#if rect}
            <rect
              x={rect.left - pad}
              y={rect.top - pad}
              width={rect.width + pad * 2}
              height={rect.height + pad * 2}
              rx="8" ry="8"
              fill="black"
            />
          {/if}
        </mask>
      </defs>

      <!-- Darkened backdrop -->
      <rect
        x="0" y="0" width={vw} height={vh}
        fill="rgba(0,0,0,{opacity})"
        mask="url(#tour-spotlight-mask)"
      />

      <!-- Highlight ring -->
      {#if rect}
        <rect
          x={rect.left - pad - 1.5}
          y={rect.top - pad - 1.5}
          width={rect.width + pad * 2 + 3}
          height={rect.height + pad * 2 + 3}
          rx="9" ry="9"
          fill="none"
          style="stroke: var(--st-accent)"
          stroke-width="2"
          opacity="0.7"
        />
      {/if}
    </svg>

    <!-- Click blocker when interaction is disabled -->
    {#if !step.allowInteraction}
      <div class="tour-blocker"></div>
    {/if}

    <!-- Step card -->
    <div
      class="tour-card"
      class:center={step.target === 'none' || step.position === 'center'}
      class:phone-top={phoneTop}
      style="left:{cardX}px; top:{cardY}px; width:{cw}px;{isMobile() && step.mobileCardMaxHeight ? `max-height:${step.mobileCardMaxHeight}` : ''}{isMobile() && step.mobileCardBottom ? `;bottom:${step.mobileCardBottom} !important;top:auto !important` : ''}"
      bind:this={cardEl}
    >
      <!-- Progress bar -->
      <div class="tour-progress">
        <div class="tour-progress-fill" style="width:{tourStore.progress * 100}%"></div>
      </div>

      <div class="tour-body">
        <span class="tour-counter">{tourStore.currentStepIndex + 1} / {tourStore.totalSteps}</span>
        <h3 class="tour-title">{step.title}</h3>
        <div class="tour-desc">{@html step.description}</div>
      </div>

      {#if tourStore.isLastStep && step.multiAction?.length}
        <div class="tour-choices">
          {#each step.multiAction as ma (ma.label)}
            <button class="tour-action tour-more" onclick={() => { tourStore.end(); ma.action(); }}>{ma.label}</button>
          {/each}
        </div>
      {/if}

      <div class="tour-footer">
        {#if !tourStore.isLastStep}
          <button class="tour-skip" onclick={() => tourStore.end()}>
            {t('tour.skip')}
          </button>
        {/if}
        <div class="tour-nav">
          {#if !tourStore.isFirstStep}
            <button class="tour-prev" onclick={() => tourStore.prev()}>
              {t('tour.prev')}
            </button>
          {/if}
          {#if tourStore.isLastStep}
            <button class="tour-finish" class:tour-quiet={!!step.multiAction?.length} onclick={() => tourStore.end()}>
              {window !== window.parent ? t('tour.tryFullApp') : t('tour.finish')}
            </button>
          {:else if step.waitFor && !tourStore.canAdvance && step.actionButton}
            <!-- Action button replaces "Esperando..." when available -->
            <button
              class="tour-action"
              disabled={tourStore.isBusy}
              onclick={() => {
                step.actionButton!.action();
                // A step that advances itself when its condition holds is left to do so (`actionAdvances`).
                if (actionAdvances(step, step.actionButton!.advanceAfter)) {
                  /*
                   * And only once the step's own condition holds. This advanced
                   * blindly after 100 ms, and an action that is async — a
                   * solve on a slow machine — is not done by then: the next
                   * step started without the results it was built on. The
                   * section walkthrough's "arm" step then armed stress mode
                   * with no results, the viewport dropped it back to elements,
                   * and "click the beam" never registered a click (CI, under
                   * software GL, lost that race almost every time).
                   */
                  setTimeout(() => { if (tourStore.canAdvance) tourStore.next(); }, 100);
                }
              }}
            >
              {step.actionButton.label}
            </button>
          {:else}
            <!-- Multi-action buttons shown before "Siguiente →" -->
            {#if step.multiAction}
              {#each step.multiAction as ma}
                <button
                  class="tour-action"
                  disabled={tourStore.isBusy}
                  onclick={() => {
                    ma.action();
                    if (ma.advanceAfter !== false) {
                      setTimeout(() => tourStore.next(), 100);
                    }
                  }}
                >
                  {ma.label}
                </button>
              {/each}
            {/if}
            <button
              class="tour-next"
              onclick={() => tourStore.next()}
              disabled={step.waitFor ? !tourStore.canAdvance : tourStore.isBusy}
            >
              {step.waitFor && !tourStore.canAdvance ? t('tour.waiting') : t('tour.next')}
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .tour-overlay {
    position: fixed;
    inset: 0;
    z-index: 11000;
    pointer-events: none;
  }

  .tour-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  /* SVG rects transition for smooth spotlight movement */
  .tour-svg rect {
    transition: x 0.35s ease, y 0.35s ease, width 0.35s ease, height 0.35s ease;
  }

  .tour-blocker {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: auto;
  }

  /* ─── Card ─── */
  .tour-card {
    position: absolute;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 12px;
    box-shadow: 0 8px 40px rgba(0, 0, 0, 0.6),
      0 0 0 1px color-mix(in srgb, var(--st-value) 10%, transparent),
      0 0 80px color-mix(in srgb, var(--st-value) 4%, transparent);
    overflow: hidden;
    transition: left 0.35s ease, top 0.35s ease;
    z-index: 1;
    pointer-events: auto;
    animation: tour-card-in 0.3s ease;
  }

  @keyframes tour-card-in {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .tour-progress {
    height: 3px;
    background: var(--st-surface-2);
  }

  .tour-progress-fill {
    height: 100%;
    background: var(--st-accent);
    transition: width 0.35s ease;
    border-radius: 0 2px 2px 0;
  }

  .tour-body {
    padding: 1.25rem 1.5rem 0.75rem;
  }

  .tour-counter {
    display: inline-block;
    font-size: 0.68rem;
    color: var(--st-text-3);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 0.4rem;
    font-weight: 600;
  }

  .tour-title {
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--st-value);
    margin: 0 0 0.6rem;
    line-height: 1.3;
  }

  .tour-desc {
    font-size: 0.84rem;
    color: var(--st-text-2);
    line-height: 1.6;
  }

  .tour-desc :global(strong) { color: var(--st-text); }
  .tour-desc :global(em) { color: var(--st-value); font-style: normal; font-weight: 600; }

  /* ─── Footer ─── */
  .tour-footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem;
    padding: 0.6rem 1rem 1rem;
    border-top: 1px solid var(--st-hair);
  }

  .tour-skip {
    background: none;
    border: none;
    color: var(--st-text-3);
    font-size: 0.75rem;
    cursor: pointer;
    padding: 0.3rem 0;
    transition: color 0.15s;
  }
  .tour-skip:hover { color: var(--st-text-2); }

  .tour-nav {
    display: flex;
    gap: 0.5rem;
    margin-left: auto;
  }

  .tour-prev {
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text-2);
    padding: 0.4rem 0.9rem;
    border-radius: 6px;
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.15s;
  }
  .tour-prev:hover { background: var(--st-surface-3); color: var(--st-text); }

  .tour-next {
    background: var(--st-accent-fill);
    border: 1px solid transparent;
    color: var(--st-text-on-accent);
    padding: 0.4rem 1.1rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }
  .tour-next:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .tour-next:disabled { opacity: 0.45; cursor: not-allowed; }

  .tour-finish {
    background: var(--st-accent-fill);
    border: 1px solid transparent;
    color: var(--st-text-on-accent);
    padding: 0.4rem 1.1rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.15s;
  }
  .tour-finish:hover:not(:disabled) { background: var(--st-accent-fill-hover); }

  .tour-action {
    background: var(--st-accent-fill);
    border: 1px solid transparent;
    color: var(--st-text-on-accent);
    padding: 0.4rem 1.1rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.15s;
  }
  .tour-quiet { background: var(--st-surface-2); color: var(--st-text); border-color: var(--st-hair-strong); }
  .tour-quiet:hover { background: var(--st-surface-3); }
  .tour-choices { display: flex; flex-wrap: wrap; gap: 0.5rem; padding: 0 1.5rem 0.9rem; }
  .tour-more { flex: 1 1 0; min-width: 9rem; background: var(--st-surface-2); color: var(--st-text); border-color: var(--st-accent); text-align: left; }
  .tour-action:hover:not(:disabled) { background: var(--st-accent-fill-hover); }

  /* ─── Mobile ─── */
  @media (max-width: 767px) {
    .tour-card {
      left: 8px !important;
      right: 8px;
      bottom: 8px;
      top: auto !important;
      width: calc(100vw - 16px) !important;
      max-height: 55vh;
      overflow-y: auto;
    }
    .tour-card.phone-top { top: 8px !important; bottom: auto; }

    .tour-body { padding: 0.9rem 1rem 0.5rem; }
    .tour-footer { padding: 0.5rem 1rem 0.75rem; }
    .tour-title { font-size: 1rem; }
    .tour-desc { font-size: 0.8rem; }
  }
</style>
