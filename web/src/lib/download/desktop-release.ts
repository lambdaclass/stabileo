/** The desktop app's update feed, the same file the installed app reads to update itself. */
export const DESKTOP_FEED_URL = 'https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/latest.json';
export const DESKTOP_RELEASES_URL = 'https://github.com/lambdaclass/stabileo/releases?q=desktop-v&expanded=true';
export const INSTALL_SH_URL = 'https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.sh';
export const INSTALL_PS1_URL = 'https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.ps1';

export type DesktopOs = 'mac' | 'windows' | 'linux';

export interface DesktopInstaller { os: DesktopOs; kind: 'dmg' | 'exe' | 'appimage' | 'deb'; file: string; url: string }

export interface DesktopRelease {
  version: string;
  date: string | null;
  notes: string;
  installers: DesktopInstaller[];
  checksums: string;
  page: string;
}

/** The system a visitor is on, from what the browser says; null on a phone or tablet, where there is no installer. */
export function detectDesktopOs(nav: { userAgent?: string; platform?: string; maxTouchPoints?: number } | undefined): DesktopOs | null {
  const ua = nav?.userAgent ?? '';
  const platform = nav?.platform ?? '';
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return null;
  // iPadOS asks for the desktop site and calls itself a Mac: only a touch screen tells them apart.
  if (/Mac/i.test(platform + ua)) return (nav?.maxTouchPoints ?? 0) > 1 ? null : 'mac';
  if (/Win/i.test(platform + ua)) return 'windows';
  if (/Linux|X11|CrOS/i.test(platform + ua)) return 'linux';
  return null;
}

/** The installers a version publishes, named as the release workflow names them. */
export function releaseOf(version: string, date: string | null = null, notes = ''): DesktopRelease {
  const tag = `desktop-v${version}`;
  const asset = (file: string) => `https://github.com/lambdaclass/stabileo/releases/download/${tag}/${file}`;
  const installer = (os: DesktopOs, kind: DesktopInstaller['kind'], file: string): DesktopInstaller => ({ os, kind, file, url: asset(file) });
  return {
    version, date, notes,
    installers: [
      installer('mac', 'dmg', `Stabileo_${version}_universal.dmg`),
      installer('windows', 'exe', `Stabileo_${version}_x64-setup.exe`),
      installer('linux', 'appimage', `Stabileo_${version}_amd64.AppImage`),
      installer('linux', 'deb', `Stabileo_${version}_amd64.deb`),
    ],
    checksums: asset('SHA256SUMS'),
    page: `https://github.com/lambdaclass/stabileo/releases/tag/${tag}`,
  };
}

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;

/** The newest release, from the feed; null when it cannot be read or does not look like one. */
export async function latestDesktopRelease(fetcher: typeof fetch = fetch): Promise<DesktopRelease | null> {
  try {
    const res = await fetcher(DESKTOP_FEED_URL, { cache: 'no-cache' });
    if (!res.ok) return null;
    const feed = await res.json() as { version?: unknown; pub_date?: unknown; notes?: unknown };
    if (typeof feed.version !== 'string' || !VERSION.test(feed.version)) return null;
    return releaseOf(feed.version, typeof feed.pub_date === 'string' ? feed.pub_date : null, typeof feed.notes === 'string' ? feed.notes : '');
  } catch {
    return null;
  }
}
