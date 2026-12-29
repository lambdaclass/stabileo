/**
 * The welcome walkthrough owed to an account created in this browser. Set when sign-up completes
 * and taken once by the editor, so it is shown on the first open after creating the account and
 * never on a later sign-in, in another browser or for an account that already existed.
 */
export const WELCOME_KEY = 'stabileo-welcome-pending';

const SIGN_UP_FOR_ITS_OWN_SAKE = new Set(['account_button', 'link', 'gate.editor']);

/** Whether a sign-up started from `placement` was the point of the visit rather than a step on the way to something else. */
export function signupWasTheGoal(placement: string): boolean {
  return SIGN_UP_FOR_ITS_OWN_SAKE.has(placement);
}

const modalOpen = () => !!document.querySelector('[aria-modal="true"]:not([data-testid="examples-dialog"]), dialog[open]');

/** Calls `run` once no window is open over the editor, checking again until then; returns the cancel. */
export function whenNothingOpen(run: () => void, blocked: () => boolean = modalOpen): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const attempt = () => {
    if (blocked()) timer = setTimeout(attempt, 600);
    else run();
  };
  timer = setTimeout(attempt, 700);
  return () => clearTimeout(timer);
}

function read(): boolean {
  try { return localStorage.getItem(WELCOME_KEY) === '1'; } catch { return false; }
}

let pending = $state(read());
let nextVisit = $state(false);

export const welcome = {
  get pending() { return pending; },
  get due() { return pending && !nextVisit; },
  /** The account was made to get on with something (saving, exporting, a comment): the welcome waits for the next visit. */
  later(): void {
    nextVisit = true;
  },
  queue(): void {
    try { localStorage.setItem(WELCOME_KEY, '1'); } catch { /* private mode: shown in this session only */ }
    pending = true;
  },
  take(): boolean {
    if (!pending) return false;
    pending = false;
    try { localStorage.removeItem(WELCOME_KEY); } catch { /* private mode */ }
    return true;
  },
};
