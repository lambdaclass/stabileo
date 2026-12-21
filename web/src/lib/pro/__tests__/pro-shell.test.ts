import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '../../..');
const SHELLS = ['ProPanel', 'RebarWorkspace', 'DesignDesk', 'BridgeWorkbench', 'ProRibbon', 'ProDrawBar', 'ProQuickEdit', 'ProLinkedLayer', 'StoreyScopeBar', 'BomboneraComplete'];

describe('the PRO shell is loaded on demand', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { vi.doUnmock('../../../components/pro/shell'); vi.resetModules(); });

  it('App.svelte imports none of the PRO shells and draws each from the loaded shell', () => {
    const app = readFileSync(join(SRC, 'App.svelte'), 'utf8');
    for (const name of SHELLS) {
      expect(app, name).not.toMatch(new RegExp(`import ${name} from`));
      expect(app, name).not.toMatch(new RegExp(`<${name}[\\s/>]`));
      expect(app, name).toMatch(new RegExp(`<pro\\.${name}[\\s/>]`));
    }
    const barrel = readFileSync(join(SRC, 'components/pro/shell.ts'), 'utf8');
    expect([...barrel.matchAll(/default as (\w+)/g)].map((m) => m[1]).sort()).toEqual([...SHELLS].sort());
  });

  it('the application waits for the shell only on the PRO address, and opens without it if it fails', () => {
    const loader = readFileSync(join(SRC, 'load-app.ts'), 'utf8');
    expect(loader).toContain("pathToMode(location.pathname) === 'pro' ? loadProShell().catch(() => null) : null");
  });

  it('is absent until loaded, is requested once, and then holds its parts', async () => {
    const parts = Object.fromEntries(SHELLS.map((name) => [name, () => name]));
    const factory = vi.fn(() => parts);
    vi.doMock('../../../components/pro/shell', factory);
    const { proShell, loadProShell } = await import('../pro-shell.svelte');
    expect(proShell.parts).toBeNull();
    expect(proShell.failed).toBe(false);
    const first = loadProShell();
    expect(loadProShell()).toBe(first);
    await first;
    expect(Object.keys(proShell.parts!).sort()).toEqual([...SHELLS].sort());
    expect(factory).toHaveBeenCalledTimes(1);
    expect(proShell.failed).toBe(false);
  });

  it('a failed load is reported and the next call asks again', async () => {
    let attempts = 0;
    vi.doMock('../../../components/pro/shell', () => { attempts += 1; throw new Error('offline'); });
    const { proShell, loadProShell } = await import('../pro-shell.svelte');
    await expect(loadProShell()).rejects.toThrow();
    expect(proShell.parts).toBeNull();
    expect(proShell.failed).toBe(true);
    const again = loadProShell();
    expect(proShell.failed).toBe(false);
    await expect(again).rejects.toThrow();
    expect(proShell.failed).toBe(true);
    expect(attempts).toBe(2);
  });
});
