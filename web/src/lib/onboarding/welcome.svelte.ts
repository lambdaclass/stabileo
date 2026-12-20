/**
 * The welcome walkthrough owed to an account created in this browser. Set when sign-up completes
 * and taken once by the editor, so it is shown on the first open after creating the account and
 * never on a later sign-in, in another browser or for an account that already existed.
 */
export const WELCOME_KEY = 'stabileo-welcome-pending';

function read(): boolean {
  try { return localStorage.getItem(WELCOME_KEY) === '1'; } catch { return false; }
}

let pending = $state(read());

export const welcome = {
  get pending() { return pending; },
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
