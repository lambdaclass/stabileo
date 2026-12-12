export type AiProviderId = 'anthropic' | 'openai' | 'deepseek' | 'kimi';
export type OpenAICompatibleProviderId = 'deepseek' | 'kimi';

export const AI_PROVIDERS: readonly AiProviderId[] = ['anthropic', 'openai', 'deepseek', 'kimi'];
export const AI_PROVIDER_DEFAULTS: Record<OpenAICompatibleProviderId, { model: string; baseUrl: string }> = {
  deepseek: { model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com' },
  kimi: { model: 'kimi-k2-0711-preview', baseUrl: 'https://api.moonshot.ai/v1' },
};

export interface AiCredentials {
  provider: AiProviderId;
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

const KEY_PREFIX = 'stabileo.ai.key.';
const MODEL_PREFIX = 'stabileo.ai.model.';
const BASE_URL_PREFIX = 'stabileo.ai.baseUrl.';
const PROVIDER_KEY = 'stabileo.ai.provider';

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
  return AI_PROVIDERS.includes(value as AiProviderId);
}

export function isOpenAICompatibleProvider(provider: AiProviderId): provider is OpenAICompatibleProviderId {
  return provider === 'deepseek' || provider === 'kimi';
}

function loadKeys(): Record<AiProviderId, string> {
  return Object.fromEntries(AI_PROVIDERS.map(provider => [provider, read(KEY_PREFIX + provider) ?? ''])) as Record<AiProviderId, string>;
}

function loadModels(): Record<OpenAICompatibleProviderId, string> {
  return Object.fromEntries(Object.entries(AI_PROVIDER_DEFAULTS).map(([provider, defaults]) => [
    provider, read(MODEL_PREFIX + provider) || defaults.model,
  ])) as Record<OpenAICompatibleProviderId, string>;
}

function loadBaseUrls(): Record<OpenAICompatibleProviderId, string> {
  return Object.fromEntries(Object.entries(AI_PROVIDER_DEFAULTS).map(([provider, defaults]) => [
    provider, read(BASE_URL_PREFIX + provider) || defaults.baseUrl,
  ])) as Record<OpenAICompatibleProviderId, string>;
}

class AiKeyStore {
  keys = $state<Record<AiProviderId, string>>(loadKeys());
  models = $state<Record<OpenAICompatibleProviderId, string>>(loadModels());
  baseUrls = $state<Record<OpenAICompatibleProviderId, string>>(loadBaseUrls());
  provider = $state<AiProviderId>(((p) => (isProvider(p) ? p : 'anthropic'))(read(PROVIDER_KEY)));

  hasKey(provider: AiProviderId): boolean {
    return this.keys[provider].length > 0;
  }

  get active(): AiCredentials | null {
    const provider = this.provider;
    const apiKey = this.keys[provider];
    if (!apiKey) return null;
    if (!isOpenAICompatibleProvider(provider)) return { provider, apiKey };
    return { provider, apiKey, model: this.models[provider], baseUrl: this.baseUrls[provider] };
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

  setModel(provider: OpenAICompatibleProviderId, model: string): void {
    const trimmed = model.trim() || AI_PROVIDER_DEFAULTS[provider].model;
    this.models = { ...this.models, [provider]: trimmed };
    write(MODEL_PREFIX + provider, trimmed);
  }

  setBaseUrl(provider: OpenAICompatibleProviderId, baseUrl: string): void {
    const trimmed = baseUrl.trim() || AI_PROVIDER_DEFAULTS[provider].baseUrl;
    this.baseUrls = { ...this.baseUrls, [provider]: trimmed };
    write(BASE_URL_PREFIX + provider, trimmed);
  }

  forget(provider: AiProviderId): boolean {
    this.keys = { ...this.keys, [provider]: '' };
    return write(KEY_PREFIX + provider, null);
  }

  reload(): void {
    this.keys = loadKeys();
    this.models = loadModels();
    this.baseUrls = loadBaseUrls();
    const p = read(PROVIDER_KEY);
    this.provider = isProvider(p) ? p : 'anthropic';
  }
}

export const aiKeys = new AiKeyStore();
