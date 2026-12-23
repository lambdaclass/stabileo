import { accessToken } from '../api/client';
import { aiService } from './service.svelte';

export type AiProviderId = 'anthropic' | 'openai' | 'openrouter';

export const AI_PROVIDERS: readonly AiProviderId[] = ['anthropic', 'openai', 'openrouter'];

export const OPENROUTER_MODELS = ['anthropic/claude-opus-5.5', 'openai/gpt-6-astra', 'google/gemini-4-neon'] as const;
export type OpenRouterModel = (typeof OPENROUTER_MODELS)[number];

const MODEL_NAMES: Record<string, string> = {
  'anthropic/claude-opus-5.5': 'Claude Opus 5.5',
  'anthropic/claude-sonnet-5.5': 'Claude Sonnet 5.5',
  'anthropic/claude-haiku-5.5': 'Claude Haiku 5.5',
  'openai/gpt-6-astra': 'GPT-6 Astra',
  'google/gemini-4-neon': 'Gemini 4 Neon',
};

export const modelName = (slug: string): string => MODEL_NAMES[slug] ?? slug;

export interface AiCredentials {
  provider: AiProviderId;
  apiKey: string;
  service?: boolean;
  model?: string;
}

const KEY_PREFIX = 'stabileo.ai.key.';
const PROVIDER_KEY = 'stabileo.ai.provider';
const OPENROUTER_MODEL_KEY = 'stabileo.ai.openrouter.model';

function read(name: string): string | null {
  try {
    return globalThis.localStorage?.getItem(name) ?? null;
  } catch {
    return null;
  }
}

function write(name: string, value: string | null): boolean {
  try {
    if (value === null) globalThis.localStorage?.removeItem(name);
    else globalThis.localStorage?.setItem(name, value);
    return (globalThis.localStorage?.getItem(name) ?? null) === value;
  } catch {
    return false;
  }
}

function isProvider(value: unknown): value is AiProviderId {
  return value === 'anthropic' || value === 'openai' || value === 'openrouter';
}

function isOpenRouterModel(value: unknown): value is OpenRouterModel {
  return (OPENROUTER_MODELS as readonly unknown[]).includes(value);
}

function loadOpenRouterModel(): OpenRouterModel {
  const stored = read(OPENROUTER_MODEL_KEY);
  return isOpenRouterModel(stored) ? stored : OPENROUTER_MODELS[0];
}

function loadKeys(): Record<AiProviderId, string> {
  return {
    anthropic: read(KEY_PREFIX + 'anthropic') ?? '',
    openai: read(KEY_PREFIX + 'openai') ?? '',
    openrouter: read(KEY_PREFIX + 'openrouter') ?? '',
  };
}

class AiKeyStore {
  keys = $state<Record<AiProviderId, string>>(loadKeys());
  provider = $state<AiProviderId>(((p) => (isProvider(p) ? p : 'anthropic'))(read(PROVIDER_KEY)));
  openrouterModel = $state<OpenRouterModel>(loadOpenRouterModel());

  hasKey(provider: AiProviderId): boolean {
    return this.keys[provider].length > 0;
  }

  get active(): AiCredentials | null {
    if (aiService.active && aiService.account) {
      const token = accessToken();
      if (token) return { provider: 'openrouter', apiKey: token, service: true, model: aiService.account.model };
    }
    const apiKey = this.keys[this.provider];
    if (!apiKey) return null;
    return this.provider === 'openrouter' ? { provider: this.provider, apiKey, model: this.openrouterModel } : { provider: this.provider, apiKey };
  }

  setOpenRouterModel(model: OpenRouterModel): void {
    this.openrouterModel = model;
    write(OPENROUTER_MODEL_KEY, model);
  }

  setProvider(provider: AiProviderId): void {
    this.provider = provider;
    write(PROVIDER_KEY, provider);
  }

  setKey(provider: AiProviderId, apiKey: string): void {
    const trimmed = apiKey.trim();
    this.keys = { ...this.keys, [provider]: trimmed };
    write(KEY_PREFIX + provider, trimmed || null);
  }

  forget(provider: AiProviderId): boolean {
    this.keys = { ...this.keys, [provider]: '' };
    return write(KEY_PREFIX + provider, null);
  }

  reload(): void {
    this.keys = loadKeys();
    const p = read(PROVIDER_KEY);
    this.provider = isProvider(p) ? p : 'anthropic';
    this.openrouterModel = loadOpenRouterModel();
  }
}

export const aiKeys = new AiKeyStore();
