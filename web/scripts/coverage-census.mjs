import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const ID = 'virtual:coverage-census';

export function coverageCensusPlugin() {
  let census;
  return {
    name: 'coverage-census',
    resolveId(source) { return source === ID ? '\0' + ID : null; },
    async load(resolved) {
      if (resolved !== '\0' + ID) return null;
      census ??= (await runnerImport(fileURLToPath(new URL('../src/lib/coverage/census.ts', import.meta.url)), { configFile: false, logLevel: 'silent' })).module.computeCensus();
      return `export default ${JSON.stringify(census)};`;
    },
  };
}
