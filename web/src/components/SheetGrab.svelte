<script lang="ts">
  import { t } from '../lib/i18n';
  import { SHEET_MAX as MAX, SHEET_MIN as MIN, dragged, glide, restAt, speedOf, tapped } from '../lib/ui/sheet-motion';

  /**
   * The phone sheet's resize handle — the ONE thing on a sheet that drags.
   *
   * ## Why this is its own component
   *
   * Basic's panel had it and PRO's did not, which is the kind of difference
   * nobody decides — it just follows from which surface was built first. Both
   * are the same object: a panel that shares the screen with the model along
   * the vertical axis, where the reader's needs pull in opposite directions
   * (reading a table wants height, reading a diagram wants none).
   *
   * ## Dragging is not scrolling
   *
   * This handle is the only surface that resizes; the body below keeps ordinary
   * `overflow-y: auto`. What makes that hold is `touch-action: none` here —
   * without it the browser claims the gesture as a scroll and a drag on the
   * handle flings the list underneath instead of moving the sheet.
   *
   * ## The height is published, not owned
   *
   * `--st-sheet-h` goes on the ROOT element because two boxes need it: the
   * sheet's own, and the padding `.app-body` reserves so the canvas is really
   * the size it looks. The token in `styles/tokens.css` is the value it opens
   * at; this overrides it once the reader has an opinion, and remembers.
   */

  type Props = {
    /**
     * Where the chosen height is remembered. Separate keys per surface: PRO's
     * panel and Basic's hold different things and a reader who wants one tall
     * has not said anything about the other.
     */
    storageKey: string;
    /** The height it opens at until the reader chooses one, in vh. */
    initial?: number;
    /** Pulled under its lowest height, or flicked down from it, the sheet closes. */
    onclose?: () => void;
  };
  let { storageKey, initial = 45, onclose }: Props = $props();

  function stored(): number {
    try {
      const v = Number(localStorage.getItem(storageKey));
      return Number.isFinite(v) && v >= MIN && v <= MAX ? v : initial;
    } catch { return initial; }
  }

  let vh = $state(stored());
  let dragging = $state(false);

  /** The canvas changed height, so the model is framed again into what is left. */
  function reframe() {
    requestAnimationFrame(() => requestAnimationFrame(() => { window.dispatchEvent(new Event('stabileo-zoom-to-fit')); }));
  }

  /* One sheet, several contents: each keeps the height it was given. */
  let sizedFor = storageKey;
  $effect.pre(() => {
    if (storageKey === sizedFor) return;
    sizedFor = storageKey;
    releaseDrag?.();
    vh = stored();
    reframe();
  });

  /* The on-screen keyboard covers a sheet at the foot of the window without resizing it: the sheet stands on it instead. */
  $effect(() => {
    const seen = window.visualViewport, root = document.documentElement.style;
    if (!seen) return;
    const lift = () => {
      const covered = window.innerHeight - seen.height - seen.offsetTop;
      if (covered > 80 && seen.scale <= 1.01) root.setProperty('--st-keyboard-h', `${Math.round(covered)}px`);
      else root.removeProperty('--st-keyboard-h');
    };
    lift();
    seen.addEventListener('resize', lift);
    seen.addEventListener('scroll', lift);
    return () => { seen.removeEventListener('resize', lift); seen.removeEventListener('scroll', lift); root.removeProperty('--st-keyboard-h'); };
  });

  function publish() {
    // One decimal: a pointer delta over a viewport hundredth produces fifteen
    // significant figures, and every one past the first lands in the DOM.
    document.documentElement.style.setProperty('--st-sheet-h', `${vh.toFixed(1)}vh`);
  }

  /*
   * Publishing is the effect's job, and the ONLY place it happens.
   *
   * `publish()` reads `vh`, so this effect tracks it and re-runs on every
   * change — which is what a drag produces, one per pointermove. An earlier
   * version also scheduled a `requestAnimationFrame` inside the drag handler
   * to throttle the writes; it could not throttle anything, because this
   * effect had already published synchronously by the time the frame ran. The
   * rAF is gone rather than the effect: setting one custom property is cheap,
   * and the browser coalesces the style recalc to the next frame regardless.
   */
  $effect(() => {
    publish();
  });

  /*
   * Handing the property back is a SEPARATE effect, deliberately.
   *
   * An effect's teardown runs before every re-run, not only on destroy. With
   * the cleanup living in the effect above — which tracks `vh` — each drag
   * step removed `--st-sheet-h` and immediately set it again. Nothing painted
   * in between so nothing flickered, but the comment said "on unmount" and it
   * was not. This effect reads no state, so it runs once and its teardown is
   * genuinely the unmount, letting `.app-body` stop reserving height for a
   * panel that is no longer there.
   */
  /**
   * Teardown for the listeners a drag installs, held where more than the
   * drag can reach it.
   *
   * They were removed only in `up()`, which assumes every gesture ends the
   * way it began. Two do not: unmounting mid-drag left three window
   * listeners running against a component that was gone, and a SECOND
   * `pointerdown` — a second finger — installed a second set that closed
   * over its own stale `startY`/`startVh`, so whichever one answered last
   * decided the height.
   */
  let releaseDrag: (() => void) | null = null;

  $effect(() => {
    return () => {
      releaseDrag?.();
      document.documentElement.style.removeProperty('--st-sheet-h');
    };
  });

  function keep() {
    try { localStorage.setItem(storageKey, String(Math.round(vh))); } catch { /* private mode */ }
  }

  function settle(to: number) {
    releaseDrag = glide(vh, to, (v) => (vh = v), () => { releaseDrag = null; keep(); reframe(); });
    if (vh === to) releaseDrag = null;
  }

  function start(e: PointerEvent) {
    if (e.button !== 0) return;
    // A second finger replaces the first gesture rather than racing it.
    releaseDrag?.();
    dragging = true;
    const startY = e.clientY;
    const startVh = vh;
    const unit = window.innerHeight / 100;
    let raw = vh, moved = false;
    const samples = [{ t: e.timeStamp, vh: raw }];
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      moved ||= Math.abs(ev.clientY - startY) > 6;
      if (!moved) return;
      raw = startVh + (startY - ev.clientY) / unit;
      samples.push({ t: ev.timeStamp, vh: raw });
      if (samples.length > 12) samples.shift();
      vh = dragged(raw);
    };

    const detach = () => {
      dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      releaseDrag = null;
    };

    const cancel = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; detach(); settle(Math.min(MAX, Math.max(MIN, vh))); };

    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      detach();
      if (!moved) { settle(tapped(vh, initial)); return; }
      samples.push({ t: ev.timeStamp, vh: raw });
      const rest = restAt(raw, speedOf(samples), initial, !!onclose);
      if (rest !== 'close') { settle(rest); return; }
      vh = Math.min(MAX, Math.max(MIN, startVh));
      onclose?.();
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    releaseDrag = detach;
    e.preventDefault();
  }

  /**
   * The same resize, for a reader who is not dragging anything.
   *
   * The `:focus-visible` rule below was already written, which says the handle
   * was meant to take focus — but without `tabindex` nothing could give it
   * focus and the rule never matched. That left the sheet drag-only: a
   * keyboard, a switch, or voice control could open the panel and not choose
   * how much of the screen it takes.
   *
   * Arrows move by one viewport hundredth, Page by ten, Home/End go to the
   * stops. `aria-valuenow` and its bounds are on the element for the same
   * reason the keys are here — a separator that resizes is a slider to
   * anything that is not a mouse.
   */
  function key(e: KeyboardEvent) {
    const step =
      e.key === 'ArrowUp' ? 1
      : e.key === 'ArrowDown' ? -1
      : e.key === 'PageUp' ? 10
      : e.key === 'PageDown' ? -10
      : 0;

    let next = vh;
    if (step !== 0) next = vh + step;
    else if (e.key === 'Home') next = MIN;
    else if (e.key === 'End') next = MAX;
    else if (e.key === 'Enter' || e.key === ' ') next = tapped(vh, initial);
    else return;

    releaseDrag?.();
    vh = Math.min(MAX, Math.max(MIN, next));
    keep();
    e.preventDefault();
    // Same re-frame the drag does, for the same reason: the canvas just changed
    // height and the framing that preceded the keystroke is wrong for what is left.
    reframe();
  }
</script>

<div
  class="grab"
  class:dragging
  onpointerdown={start}
  onkeydown={key}
  role="separator"
  tabindex="0"
  aria-orientation="horizontal"
  aria-label={t('ribbon.resize')}
  aria-valuenow={Math.round(vh)}
  aria-valuemin={MIN}
  aria-valuemax={MAX}
  data-testid="sheet-grab"
>
  <span class="pill"></span>
</div>

<style>
  .grab {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 26px;
    flex: none;
    cursor: row-resize;
    /* The line that keeps a drag here from becoming a scroll down there. */
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
  }

  .pill {
    width: 40px;
    height: 4px;
    border-radius: 2px;
    background: var(--st-hair-strong);
    transition: background 0.15s, width 0.15s;
  }

  .grab:active .pill,
  .grab.dragging .pill {
    background: var(--st-accent);
    width: 56px;
  }

  .grab:focus-visible { outline: 2px solid var(--st-accent); outline-offset: -3px; }
</style>
