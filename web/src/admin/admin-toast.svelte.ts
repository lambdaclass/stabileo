export type ToastTone = 'ok' | 'info' | 'error';

export interface AdminToast {
  id: number;
  tone: ToastTone;
  message: string;
}

let nextId = 1;
let items = $state<AdminToast[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export const adminToast = {
  get items(): readonly AdminToast[] { return items; },

  push(message: string, tone: ToastTone = 'ok', durationMs = 3800): number {
    const id = nextId++;
    items = [...items.slice(-3), { id, tone, message }];
    if (durationMs > 0) {
      const handle = setTimeout(() => this.dismiss(id), durationMs);
      timers.set(id, handle);
    }
    return id;
  },

  dismiss(id: number): void {
    const handle = timers.get(id);
    if (handle) {
      clearTimeout(handle);
      timers.delete(id);
    }
    items = items.filter((t) => t.id !== id);
  },

  clear(): void {
    for (const handle of timers.values()) clearTimeout(handle);
    timers.clear();
    items = [];
  },
};
