import { defineConfig, mergeConfig, type ConfigEnv, type UserConfig } from 'vite';
import base from '../vite.config';

export default defineConfig(async (env: ConfigEnv) => {
  const resolved = (typeof base === 'function' ? await base(env) : base) as UserConfig;
  return mergeConfig(resolved, {
    publicDir: false,
    ssr: { noExternal: true, target: 'node' },
    build: { ssr: 'mcp/server.ts', outDir: 'mcp/dist', emptyOutDir: true, copyPublicDir: false, rollupOptions: { input: 'mcp/server.ts', output: { entryFileNames: 'server.js' } } },
  });
});
