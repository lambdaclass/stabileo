import { build } from 'vite';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const routeEngineStub = {
  name: 'route-size-engine-stub',
  enforce: 'pre',
  resolveId(id) {
    if (id.includes('dedaliano_engine_bg.wasm')) return '\0route-size-wasm';
    if (id.includes('wasm/dedaliano_engine') && id.endsWith('.js')) return '\0route-size-engine';
  }, transform(code, id) {
    if (id.endsWith('/lib/engine/wasm-solver.ts')) {
      return code.replaceAll("new URL('../wasm/dedaliano_engine_bg.wasm', import.meta.url)", "new URL('data:application/wasm;base64,AGFzbQEAAAA=')");
    }
  }, load(id) {
    if (id === '\0route-size-wasm') return 'export default "data:application/wasm;base64,AGFzbQEAAAA=";';
    if (id === '\0route-size-engine') return 'export function initSync() {} export function solve_3d() { return "{}"; }';
  }
};

export const ROUTE_METER_DEFINES = ['__PUBLIC_FEATURES__.research', '__PUBLIC_FEATURES__.tools', 'import.meta.env.STABILEO_OAUTH_LOCALES'];

export function routeMeterDefines(define, keys = ROUTE_METER_DEFINES) {
  return Object.fromEntries(keys.map(key => {
    if (define?.[key] === undefined) throw new Error(`route meter define ${key} is missing`);
    return [key, define[key]];
  }));
}

export function routeArtifactInventory() {
  const inventory = { define: undefined, chunks: [] };
  const plugin = {
    name: 'route-artifact-inventory',
    configResolved(config) {
      inventory.define = { ...config.define };
    },
    writeBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const modules = Object.fromEntries(Object.entries(chunk.modules).map(([id, module]) =>
          [id, id.includes('/src/components/') || id.includes('/i18n/locales/') || id.startsWith('\0virtual:') ? { code: module.code } : {}]));
        inventory.chunks.push({ fileName: chunk.fileName, modules });
      }
    },
  };
  return { inventory, plugin };
}

export function writeRouteArtifactInventory(directory, inventory) {
  writeFileSync(join(directory, 'chunks.json'), JSON.stringify(inventory));
}

export async function buildRouteArtifact(directory) {
  process.env.GITHUB_SHA = '000000000000';
  delete process.env.VITE_E2E;
  delete process.env.VITE_APP_TYPE;
  const { inventory, plugin } = routeArtifactInventory();
  await build({
    build: { outDir: join(directory, 'dist'), emptyOutDir: true, manifest: true },
    logLevel: 'error',
    plugins: [routeEngineStub, plugin],
  });
  writeRouteArtifactInventory(directory, inventory);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await buildRouteArtifact(resolve(process.argv[2]));
}
