import { describe, it, expect, vi, afterEach } from 'vitest';
import { ACCOUNT_KEYS, REFRESH_TOKEN_KEY, forgetAccountStorage, ownInstallId, announceErasure, onErasureElsewhere } from '../forget-account';
import { INSTALL_ID_KEY } from '../../telemetry/usage';

function memoryStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => void map.delete(k),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('forgetting an erased account in this browser', () => {
  it('removes the session, the pending sign-in answer and the usage id, and nothing else', () => {
    const kept = {
      'stabileo-autosave': '{"model":1}',
      'stabileo-ai-key-anthropic': 'sk-user-own',
      'stabileo-usage-consent': '{"choice":"denied"}',
      stb_ad_consent: '{"v":"denied","at":1}',
    };
    const storage = memoryStorage({
      ...kept,
      [REFRESH_TOKEN_KEY]: 'refresh-1',
      'stabileo-oauth-result': '{"code":"c"}',
      [INSTALL_ID_KEY]: 'install-0001',
      'stabileo-install-id-at': '1700000000000',
    });

    forgetAccountStorage(storage);

    for (const key of ACCOUNT_KEYS) expect(storage.map.has(key), key).toBe(false);
    expect(Object.fromEntries(storage.map)).toEqual(kept);
  });

  it('names the browser usage id only when it has the stored shape', () => {
    expect(ownInstallId(memoryStorage({ [INSTALL_ID_KEY]: 'install-0001' }))).toBe('install-0001');
    expect(ownInstallId(memoryStorage({ [INSTALL_ID_KEY]: 'bad id with spaces' }))).toBeNull();
    expect(ownInstallId(memoryStorage({}))).toBeNull();
  });

  it('tells the other tabs which account was erased', () => {
    const posted: unknown[] = [];
    const listeners: ((e: MessageEvent) => void)[] = [];
    class FakeChannel {
      onmessage: ((e: MessageEvent) => void) | null = null;
      constructor(readonly name: string) {
        queueMicrotask(() => { if (this.onmessage) listeners.push(this.onmessage); });
      }
      postMessage(m: unknown) { posted.push(m); for (const l of listeners) l({ data: m } as MessageEvent); }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', FakeChannel);
    const heard: string[] = [];
    onErasureElsewhere((id) => heard.push(id));
    return Promise.resolve().then(() => {
      announceErasure('acc-1');
      expect(posted).toEqual([{ type: 'erased', account: 'acc-1' }]);
      expect(heard).toEqual(['acc-1']);
    });
  });
});
