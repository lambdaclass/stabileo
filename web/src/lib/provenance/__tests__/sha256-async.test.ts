import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex, sha256HexAsync } from '../sha256';
import { buildIdentity, noteEngineBuild } from '../build-identity';

const ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function pattern(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = (i * 31 + (i >>> 8)) & 0xff;
  return bytes;
}

describe('the engine binary is hashed by the browser, to the same digest', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('agrees with the published vectors and with the synchronous digest at every block boundary', async () => {
    expect(await sha256HexAsync(new TextEncoder().encode('abc'))).toBe(ABC);
    expect(await sha256HexAsync(new Uint8Array(0))).toBe(EMPTY);
    for (const length of [1, 55, 56, 63, 64, 65, 119, 120, 1 << 16, (1 << 20) + 7]) {
      const bytes = pattern(length);
      expect(await sha256HexAsync(bytes), String(length)).toBe(sha256Hex(bytes));
      expect(await sha256HexAsync(bytes.buffer as ArrayBuffer), `buffer ${length}`).toBe(sha256Hex(bytes));
    }
  });

  it('hashes the view it is given, not the buffer under it', async () => {
    const whole = pattern(300);
    const part = whole.subarray(100, 200);
    expect(await sha256HexAsync(part)).toBe(sha256Hex(part.slice()));
    expect(await sha256HexAsync(part)).not.toBe(sha256Hex(whole));
  });

  it('asks the browser when it offers the digest', async () => {
    const digest = vi.fn(async (_algorithm: string, _data: BufferSource) => new Uint8Array(32).fill(0xab).buffer);
    vi.stubGlobal('crypto', { subtle: { digest } });
    expect(await sha256HexAsync(pattern(10))).toBe('ab'.repeat(32));
    expect(digest).toHaveBeenCalledTimes(1);
    expect(digest.mock.calls[0][0]).toBe('SHA-256');
  });

  it.each([
    ['is not offered', {}],
    ['refuses', { subtle: { digest: async () => { throw new Error('insecure context'); } } }],
  ])('falls back to the synchronous digest when the browser one %s', async (_case, crypto) => {
    vi.stubGlobal('crypto', crypto);
    expect(await sha256HexAsync(new TextEncoder().encode('abc'))).toBe(ABC);
  });

  it('the build identity takes the hash it is handed, and computes it otherwise', () => {
    const bytes = new TextEncoder().encode('abc');
    noteEngineBuild(bytes, { engineVersion: '1', engineCommit: 'c' }, 'handed');
    expect(buildIdentity().wasmHash).toBe('handed');
    noteEngineBuild(bytes, { engineVersion: '1', engineCommit: 'c' });
    expect(buildIdentity().wasmHash).toBe(ABC);
    noteEngineBuild(null, null);
    expect(buildIdentity().wasmHash).toBe('unknown');
  });
});
