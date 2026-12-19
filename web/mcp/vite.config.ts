import { defineConfig, mergeConfig, type ConfigEnv, type Plugin, type UserConfig } from 'vite';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import base from '../vite.config';

/** Every npm package whose code ends up in the bundle, with its version: what the third-party notices must cover. */
function bundledPackages(): Plugin {
  return {
    name: 'stabileo-mcp-bundled-packages',
    generateBundle(_options, bundle) {
      const found = new Map<string, string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const raw of Object.keys(chunk.modules)) {
          const id = raw.replace(/^\0/, '').replace(/\?.*$/, '').replace(/\\/g, '/');
          const m = id.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g);
          if (!m) continue;
          const name = m.at(-1)!.replace(/^node_modules\//, '').replace(/\/$/, '');
          if (found.has(name)) continue;
          const root = id.slice(0, id.lastIndexOf(`node_modules/${name}/`) + `node_modules/${name}`.length);
          try { found.set(name, JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).version); } catch { found.set(name, 'unknown'); }
        }
      }
      mkdirSync('mcp/dist', { recursive: true });
      writeFileSync('mcp/dist/bundled-packages.json', `${JSON.stringify(Object.fromEntries([...found].sort()), null, 1)}\n`);
    },
  };
}

export default defineConfig(async (env: ConfigEnv) => {
  const resolved = (typeof base === 'function' ? await base(env) : base) as UserConfig;
  return mergeConfig(resolved, {
    publicDir: false,
    plugins: [bundledPackages()],
    ssr: { noExternal: true, target: 'node' },
    build: { ssr: 'mcp/server.ts', outDir: 'mcp/dist', emptyOutDir: true, copyPublicDir: false, rollupOptions: { input: 'mcp/server.ts', output: { entryFileNames: 'server.js' } } },
  });
});
