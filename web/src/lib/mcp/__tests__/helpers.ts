import { beforeAll } from 'vitest';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { backgroundChecks } from '../../store/background-checks';
import { setLocale } from '../../i18n';
import { callTool } from '../registry';
import { Workspace } from '../workspace';

backgroundChecks.set(true);
beforeAll(async () => { await initSolver(); setLocale('en'); });

export function session() {
  const ws = new Workspace();
  const raw = (name: string, args: Record<string, unknown> = {}) => callTool(ws, name, args);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const r = await raw(name, args);
    if (r.isError) throw new Error(r.content[0]!.text);
    return { ...JSON.parse(r.content[0]!.text), ...(r.structuredContent ? { view: r.structuredContent.view } : {}) };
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
