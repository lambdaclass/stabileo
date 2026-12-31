import { adminApi, type AiLimitInput, type AiLimitRaiseInput, type AiProviderSettingsUpdate, type AiProviderStatus } from '../lib/api/admin';
import { adminAuth } from './admin-auth.svelte';

type Busy = 'refresh' | 'settings' | 'operator' | 'test' | 'limit' | 'raise' | `ack:${string}`;

let status = $state<AiProviderStatus | null>(null);
let error = $state<unknown>(null);
let busy = $state<Busy | null>(null);
let seq = 0;

async function change(name: Busy, call: () => Promise<AiProviderStatus>): Promise<unknown | null> {
  if (busy) return null;
  busy = name;
  const mine = ++seq;
  try {
    const next = await adminAuth.call(call);
    if (mine === seq) {
      status = next;
      error = null;
    }
    return null;
  } catch (e) {
    return e;
  } finally {
    busy = null;
  }
}

/** What OpenRouter's account has left. A change answers its error, or null when it was made. */
export const adminProvider = {
  get status() { return status; },
  get error() { return error; },
  get busy() { return busy; },

  async load(): Promise<void> {
    const mine = ++seq;
    try {
      const next = await adminAuth.call(() => adminApi.aiProvider());
      if (mine !== seq) return;
      status = next;
      error = null;
    } catch (e) {
      if (mine === seq) error = e;
    }
  },

  refresh: () => change('refresh', () => adminApi.refreshAiProvider()),
  save: (name: 'settings' | 'operator', settings: AiProviderSettingsUpdate) => change(name, () => adminApi.saveAiProviderSettings(settings)),
  acknowledge: (id: string) => change(`ack:${id}`, () => adminApi.acknowledgeAiProviderAlert(id)),
  testChannel: () => change('test', () => adminApi.testAiProviderChannel()),

  /** Whether OpenRouter confirmed it, or its error. After one, what is shown is read again. */
  async changeLimit(input: AiLimitInput): Promise<{ made: 'confirmed' | 'uncertain' } | { error: unknown } | null> {
    let made: 'confirmed' | 'uncertain' | null = null;
    const error = await change('limit', async () => {
      const answer = await adminApi.changeAiProviderLimit(input);
      made = answer.change.status;
      return answer.data;
    });
    if (!error) return made && { made };
    await adminProvider.load();
    return { error };
  },

  authorizeRaise: (input: AiLimitRaiseInput) => change('raise', () => adminApi.authorizeAiLimitRaise(input)),
  stopRaise: () => change('raise', () => adminApi.stopAiLimitRaise()),

  reset(): void {
    seq++;
    status = null;
    error = null;
    busy = null;
  },
};
