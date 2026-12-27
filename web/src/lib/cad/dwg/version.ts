/** The pinned `@mlightcad/libredwg-web` release; keep it equal to web/package.json. */
export const LIBREDWG_VERSION = '0.10.1';

/** The decoder's WebAssembly binary: only a DWG ever fetches it. */
export const LIBREDWG_WASM_URL = new URL('../../../../node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm', import.meta.url).href;
