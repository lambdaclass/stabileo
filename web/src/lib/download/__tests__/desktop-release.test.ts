import { describe, expect, it, vi } from 'vitest';
import { DESKTOP_FEED_URL, detectDesktopOs, latestDesktopRelease, releaseOf } from '../desktop-release';

describe('the desktop download', () => {
  it('offers the installer of the visitor\'s system, and none on a phone or tablet', () => {
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit', platform: 'MacIntel', maxTouchPoints: 0 })).toBe('mac');
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit', platform: 'MacIntel', maxTouchPoints: 5 })).toBeNull();
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32' })).toBe('windows');
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64' })).toBe('linux');
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', platform: 'Linux armv8l' })).toBeNull();
    expect(detectDesktopOs({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone' })).toBeNull();
    expect(detectDesktopOs(undefined)).toBeNull();
  });

  it('names the installers as the release workflow publishes them', () => {
    const r = releaseOf('0.2.0-beta.1');
    expect(r.installers.map((i) => i.file)).toEqual([
      'Stabileo_0.2.0-beta.1_universal.dmg', 'Stabileo_0.2.0-beta.1_x64-setup.exe',
      'Stabileo_0.2.0-beta.1_amd64.AppImage', 'Stabileo_0.2.0-beta.1_amd64.deb',
    ]);
    expect(r.installers[0]!.url).toBe('https://github.com/lambdaclass/stabileo/releases/download/desktop-v0.2.0-beta.1/Stabileo_0.2.0-beta.1_universal.dmg');
    expect(r.checksums).toMatch(/desktop-v0\.2\.0-beta\.1\/SHA256SUMS$/);
  });

  it('reads the newest version from the update feed, and gives none for anything that is not one', async () => {
    const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);
    const read = answer({ version: '0.1.0-alpha.3', pub_date: '2026-10-28T19:37:05.909Z', notes: 'Third alpha', platforms: {} });
    const r = await latestDesktopRelease(read);
    expect(read).toHaveBeenCalledWith(DESKTOP_FEED_URL, { cache: 'no-cache' });
    expect(r).toMatchObject({ version: '0.1.0-alpha.3', date: '2026-10-28T19:37:05.909Z', notes: 'Third alpha' });
    expect(await latestDesktopRelease(answer({ version: '../../evil' }))).toBeNull();
    expect(await latestDesktopRelease(answer({}, false))).toBeNull();
    expect(await latestDesktopRelease(vi.fn(async () => { throw new Error('offline'); }))).toBeNull();
  });
});
