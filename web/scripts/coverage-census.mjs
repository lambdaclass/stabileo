import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const ID = 'virtual:coverage-census';
const RESOLVED = '\0' + ID;
export const CENSUS_SOURCES = /\/src\/lib\/(?:(?:data|codes|coverage|rc-sheets|steel-sheets|bridge|engine\/codes|engine\/design|i18n\/locales\/complete)\/|(?:i18n\/offered|features)\.ts$)|\/config\/(?:features\.json|public-features\.mjs)$/;

export function coverageCensusPlugin() {
  let census;
  let define = {};
  const count = async () => (await runnerImport(fileURLToPath(new URL('../src/lib/coverage/census.ts', import.meta.url)), { configFile: false, logLevel: 'silent', define })).module.computeCensus();
  return {
    name: 'coverage-census',
    configResolved(config) {
      define = Object.fromEntries(Object.entries(config.define ?? {}).filter(([key]) => key.startsWith('__PUBLIC_FEATURES')));
    },
    async buildStart() {
      // Counted before any transform: from load() the runner's requests queue behind the build and can miss vite's 60 s limit.
      census ??= await count();
    },
    resolveId(source) { return source === ID ? RESOLVED : null; },
    async load(resolved) {
      if (resolved !== RESOLVED) return null;
      census ??= await count();
      return `export default ${JSON.stringify(census)};`;
    },
    configureServer(server) {
      const recount = (file) => {
        if (!CENSUS_SOURCES.test(file.replace(/\\/g, '/'))) return;
        census = undefined;
        const module = server.moduleGraph.getModuleById(RESOLVED);
        if (module) void server.reloadModule(module);
      };
      server.watcher.on('change', recount);
      server.watcher.on('add', recount);
      server.watcher.on('unlink', recount);
    },
  };
}
