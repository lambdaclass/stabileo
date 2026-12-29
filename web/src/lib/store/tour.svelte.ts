// Tour state store — manages guided demo walkthrough
// Pattern follows ui.svelte.ts (Svelte 5 runes)

export interface TourActionButton {
  label: string;                       // Button text, e.g. "Ejemplo Pórtico"
  action: () => void;                  // Callback when clicked
  advanceAfter?: boolean;              // Auto-advance to next step after action (default true)
}

export interface TourStep {
  id: string;
  target: string;              // CSS selector or 'none' for center-screen
  title: string;
  description: string;         // HTML allowed
  position: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto';
  waitFor?: () => boolean;     // Reactive condition — "Next" disabled until true
  onEnter?: () => void;        // Side-effect when step activates
  onExit?: () => void;         // Cleanup when leaving step
  onEnd?: () => void;          // Cleanup when the walkthrough is closed on this step
  highlightPadding?: number;   // Extra px around target (default 8)
  allowInteraction?: boolean;  // Let user click through spotlight hole (default false)
  overlayOpacity?: number;     // SVG backdrop darkness 0-1 (default 0.6)
  autoAdvance?: boolean;       // Auto-advance when waitFor becomes true
  cardPosition?: { x: number; y: number }; // Override card position explicitly
  cardWidth?: number;            // Override card width (px), default CARD_W=380
  mobileCardMaxHeight?: string;  // CSS max-height override for mobile (e.g. '35vh')
  mobileCardBottom?: string;     // CSS bottom override for mobile (e.g. '64px')
  actionButton?: TourActionButton;     // In-card action button (replaces "Esperando..." when waitFor not met)
  multiAction?: TourActionButton[];    // Multiple action buttons shown alongside "Siguiente →"
  skip?: () => boolean;                // If returns true, step is skipped (next/prev jump over it)
  /** The reader may move on without doing what `waitFor` asks; doing it still advances on its own. */
  optional?: boolean;
}

// Migrate old storage keys
function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch { return false; }
}

if (hasLocalStorage()) {
  for (const key of ['tour-started', 'tour-completed']) {
    const old = localStorage.getItem(`dedaliano-${key}`);
    if (old !== null && localStorage.getItem(`stabileo-${key}`) === null) {
      localStorage.setItem(`stabileo-${key}`, old);
      localStorage.removeItem(`dedaliano-${key}`);
    }
  }
}

/**
 * Whether a card's action button moves the walkthrough on by itself after acting.
 *
 * Not when the step advances on its own once its condition holds: forcing `next()` 100 ms after
 * the click ran ahead of any action that took longer. The section walkthrough's Solve moved on to
 * the card that arms the section analysis while the solve was still running (193 ms on a CI
 * runner), the viewport found that mode without results and disarmed it, and the member click
 * the next card asks for selected the member.
 */
export function actionAdvances(step: Pick<TourStep, 'autoAdvance' | 'waitFor'>, advanceAfter?: boolean): boolean {
  return advanceAfter !== false && !(step.autoAdvance && step.waitFor);
}

function createTourStore() {
  let _isActive = $state(false);
  let _currentStepIndex = $state(0);
  let _steps = $state<TourStep[]>([]);
  let _targetRect = $state<DOMRect | null>(null);
  let _isTransitioning = $state(false);
  /**
   * Work a step started and the next one depends on, still running: the example a walkthrough
   * loads on its first card. Advancing past it let the load land AFTER the reader had solved,
   * and the results it clears on arrival took the section analysis's armed mode with them (the
   * viewport disarms it when there are no results), so the member click that followed selected
   * the member instead of asking for its section.
   */
  let _pending = $state(0);

  return {
    // --- Getters ---
    get isActive() { return _isActive; },
    get currentStepIndex() { return _currentStepIndex; },
    get currentStep(): TourStep | null { return _steps[_currentStepIndex] ?? null; },
    /** Set by the overlay; read by the walkthrough tests to explain a hang. */
    armedForTest: false,
    get totalSteps() { return _steps.length; },
    get isFirstStep() { return _currentStepIndex === 0; },
    get isLastStep() { return _currentStepIndex === _steps.length - 1; },
    get progress() { return _steps.length > 0 ? (_currentStepIndex + 1) / _steps.length : 0; },
    get targetRect() { return _targetRect; },
    get isTransitioning() { return _isTransitioning; },

    get canAdvance(): boolean {
      const step = _steps[_currentStepIndex];
      if (!step) return false;
      if (_pending > 0) return false;
      if (step.waitFor && !step.optional) return step.waitFor();
      return true;
    },

    /** Whether work a step started is still running. */
    get isBusy() { return _pending > 0; },

    /** Hold the walkthrough until `work` settles, whether it succeeds or not. */
    async hold<T>(work: Promise<T>): Promise<T> {
      _pending++;
      try { return await work; } finally { _pending--; }
    },

    // --- Actions ---
    start(tourSteps: TourStep[]) {
      _steps = tourSteps;
      _currentStepIndex = 0;
      _isActive = true;
      localStorage.setItem('stabileo-tour-started', 'true');
      _steps[0]?.onEnter?.();
      requestAnimationFrame(() => this.updateTargetRect());
    },

    next() {
      if (_isTransitioning || _pending > 0 || _currentStepIndex >= _steps.length - 1) return;
      _isTransitioning = true;
      _steps[_currentStepIndex]?.onExit?.();
      // Skip steps whose skip() returns true
      let next = _currentStepIndex + 1;
      while (next < _steps.length - 1 && _steps[next]?.skip?.()) next++;
      _currentStepIndex = next;
      _steps[_currentStepIndex]?.onEnter?.();
      requestAnimationFrame(() => {
        this.updateTargetRect();
        setTimeout(() => { _isTransitioning = false; }, 350);
      });
    },

    prev() {
      if (_isTransitioning || _currentStepIndex <= 0) return;
      _isTransitioning = true;
      _steps[_currentStepIndex]?.onExit?.();
      // Skip steps whose skip() returns true
      let prev = _currentStepIndex - 1;
      while (prev > 0 && _steps[prev]?.skip?.()) prev--;
      _currentStepIndex = prev;
      _steps[_currentStepIndex]?.onEnter?.();
      requestAnimationFrame(() => {
        this.updateTargetRect();
        setTimeout(() => { _isTransitioning = false; }, 350);
      });
    },

    end() {
      _steps[_currentStepIndex]?.onExit?.();
      _steps[_currentStepIndex]?.onEnd?.();
      _isActive = false;
      _currentStepIndex = 0;
      _steps = [];
      _targetRect = null;
      // Clean URL if navigated via /demo
      if (location.pathname === '/demo') {
        history.replaceState(null, '', '/');
      }
      localStorage.setItem('stabileo-tour-completed', 'true');
    },

    updateTargetRect() {
      const step = _steps[_currentStepIndex];
      if (!step || step.target === 'none') {
        _targetRect = null;
        return;
      }
      const el = document.querySelector(step.target);
      if (!el) { _targetRect = null; return; }

      /*
       * Clamped to the window.
       *
       * A scrollable panel reports the rectangle of its whole CONTENT once it
       * has been scrolled, not the part on screen — so scrolling inside the
       * section-analysis panel sent the highlight up past the panel, through
       * the ribbon, and level with the language selector. The reader sees a
       * box around most of the application and nothing indicating what the
       * step is about.
       *
       * Every anchor a step points at is something visible, so the visible
       * intersection is the honest rectangle. Kept here rather than in the
       * overlay because both the mask and the ring read it, and two clamps is
       * one place for them to disagree.
       */
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left = Math.max(0, r.left);
      const top = Math.max(0, r.top);
      const right = Math.min(vw, r.right);
      const bottom = Math.min(vh, r.bottom);
      _targetRect = {
        left, top, right, bottom,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
        x: left, y: top,
        toJSON: () => ({}),
      } as DOMRect;
    },
  };
}

export const tourStore = createTourStore();
