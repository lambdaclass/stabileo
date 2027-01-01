import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCatalog } from '../src/components/tools/studio/kit/catalog-source';

const lines = Object.entries(buildCatalog()).map(([code, forms]) =>
  `"${code}":{\n${Object.entries(forms).map(([form, rows]) => `"${form}":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]`).join(',\n')}\n}`);
writeFileSync(resolve(import.meta.dirname, '../src/components/tools/studio/kit/catalog.json'), `{\n${lines.join(',\n')}\n}\n`);
