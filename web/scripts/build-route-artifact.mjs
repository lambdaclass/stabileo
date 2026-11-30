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
