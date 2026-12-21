export interface Question { message: string; yes?: string; no?: string; danger?: boolean; focusNo?: boolean }

let current = $state<(Question & { answer: (yes: boolean) => void }) | null>(null);

export const asked = { get current() { return current; } };

/** Asks before something that replaces or loses work; a second question answers the first with no. */
export function ask(message: string, options: Omit<Question, 'message'> = {}): Promise<boolean> {
  current?.answer(false);
  return new Promise((resolve) => {
    current = { message, ...options, answer: (yes) => { current = null; resolve(yes); } };
  });
}
