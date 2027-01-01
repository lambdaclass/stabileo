import { beforeAll, expect, vi } from 'vitest';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { backgroundChecks } from '../../store/background-checks';
import { setLocale } from '../../i18n';
import { callTool } from '../registry';
import { Workspace } from '../workspace';
import { loadFromURLHash } from '../../utils/url-sharing';

backgroundChecks.set(true);
beforeAll(async () => { await initSolver(); setLocale('en'); });

export function session() {
  const ws = new Workspace();
  const raw = (name: string, args: Record<string, unknown> = {}) => callTool(ws, name, args);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const r = await raw(name, args);
    if (r.isError) throw new Error(r.content[0]!.text);
    return { ...JSON.parse(r.content[0]!.text), ...(r.view ? { view: r.view } : {}) };
  };
  const refusal = async (name: string, args: Record<string, unknown> = {}): Promise<string> => {
    const r = await raw(name, args);
    if (!r.isError) throw new Error(`${name} answered instead of refusing: ${r.content[0]!.text.slice(0, 300)}`);
    return r.content[0]!.text;
  };
  return { ws, call, raw, refusal };
}

export const STEEL = { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 };
export const ROLLER_X = { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false };

/** Opens a link of open_in_stabileo with the app's own loader, into the stores. */
export async function openLink(url: string) {
  const hash = url.slice(url.indexOf('#'));
  vi.stubGlobal('location', { hash, pathname: '/app/pro', search: '', origin: 'https://stabileo.com' });
  vi.stubGlobal('history', { replaceState: () => undefined });
  vi.stubGlobal('window', { dispatchEvent: () => true });
  try {
    expect(loadFromURLHash()).toBe('data');
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    vi.unstubAllGlobals();
  }
}
