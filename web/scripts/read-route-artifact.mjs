import { cpSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { parseAst } from 'rollup/parseAst';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'vite') return { url: import.meta.url, shortCircuit: true };
    return next(specifier, context);
  },
});

function relativeFile(path) {
  if (typeof path !== 'string' || path.includes('\\') || path.split('/').some(part => ['', '.', '..'].includes(part))) {
    throw new Error('Invalid route artifact path');
  }
  return path;
}

export async function build({ plugins, build: { outDir } }) {
  const artifact = process.env.ROUTE_ARTIFACT;
  const dist = join(artifact, 'dist');
  for (const path of readdirSync(dist, { recursive: true })) {
    const stat = lstatSync(join(dist, relativeFile(path)));
    if (!stat.isFile() && !stat.isDirectory()) throw new Error('Invalid route artifact entry');
  }
  const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
  for (const chunk of Object.values(manifest)) {
    for (const file of [chunk.file, ...(chunk.assets ?? []), ...(chunk.css ?? [])]) relativeFile(file);
  }
  const { define, chunks } = JSON.parse(readFileSync(join(artifact, 'chunks.json'), 'utf8'));
  const outputs = Object.create(null);
  for (const { fileName, modules } of chunks) {
    outputs[fileName] = { type: 'chunk', fileName, modules, code: readFileSync(join(dist, relativeFile(fileName)), 'utf8') };
  }
  for (const chunk of Object.values(manifest)) {
    if (chunk.file.endsWith('.js') && !outputs[chunk.file]) throw new Error(`Missing chunk inventory for ${chunk.file}`);
  }
  cpSync(dist, outDir, { recursive: true });
  for (const plugin of plugins) await plugin.configResolved?.({ define });
  for (const plugin of plugins) await plugin.generateBundle?.call({ parse: parseAst }, {}, outputs);
}
