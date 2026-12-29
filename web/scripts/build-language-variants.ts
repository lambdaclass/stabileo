import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { overlaySource, variantOverlays } from '../src/lib/i18n/variants/build';

const dir = fileURLToPath(new URL('../src/lib/i18n/variants/overlays/', import.meta.url));
for (const [id, overlay] of Object.entries(variantOverlays())) {
  writeFileSync(`${dir}${id}.ts`, overlaySource(overlay));
  console.log(`${id}: ${Object.keys(overlay).length} entries`);
}
