import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const ID = 'virtual:coverage-census';
const RESOLVED = '\0' + ID;
const SOURCES = /\/src\/lib\/(data|codes|coverage|rc-sheets|bridge|engine\/codes|engine\/design|i18n\/offered|i18n\/locales\/complete)\//;

export function coverageCensusPlugin() {
  let census;
  return {
    name: 'coverage-census',
    resolveId(source) { return source === ID ? RESOLVED : null; },
    async load(resolved) {
      if (resolved !== RESOLVED) return null;
      census ??= (await runnerImport(fileURLToPath(new URL('../src/lib/coverage/census.ts', import.meta.url)), { configFile: false, logLevel: 'silent' })).module.computeCensus();
      return `export default ${JSON.stringify(census)};`;
    },
    configureServer(server) {
      const recount = (file) => {
        if (!SOURCES.test(file.replace(/\\/g, '/'))) return;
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
