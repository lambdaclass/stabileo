import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LIBREDWG_WASM_URL, LIBREDWG_VERSION } from '../dwg/decode';

describe('the DWG decoder the app serves', () => {
  it('is the pinned, attested LibreDWG binary its notice and source offer name', () => {
    const wasm = readFileSync(fileURLToPath(LIBREDWG_WASM_URL));
    expect(createHash('sha256').update(wasm).digest('hex')).toBe('c97614412e3cdf44e62f520fa877a50f2304e415c009a4567cdfb957efa0a9f9');
    const pkg = JSON.parse(readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));
    expect(pkg.dependencies['@mlightcad/libredwg-web']).toBe(LIBREDWG_VERSION);
    const notice = readFileSync(new URL('../../../../scripts/licences/@mlightcad__libredwg-web.txt', import.meta.url), 'utf8');
    expect(notice).toContain(`@mlightcad/libredwg-web ${LIBREDWG_VERSION}`);
    expect(notice).toContain('c97614412e3cdf44e62f520fa877a50f2304e415c009a4567cdfb957efa0a9f9');
    expect(notice).toContain('GNU GENERAL PUBLIC LICENSE');
  });
});
