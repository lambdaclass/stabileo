let pending = $state<{ shown: string; prompt: string } | null>(null);

export const planHandoff = {
  get pending() { return pending; },
  send(shown: string, prompt: string) { pending = { shown, prompt }; },
  take() { const p = pending; pending = null; return p; },
};
