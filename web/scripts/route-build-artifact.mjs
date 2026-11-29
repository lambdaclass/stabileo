import { existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { dictionaryLocale } from './route-locale-bytes.mjs';
import { parseAst } from 'rollup/parseAst';

const registry = '\0virtual:public-i18n';

export function artifactFile(directory, file) {
  if (!file || isAbsolute(file) || file.split(/[\\/]/).some(part => part === '..')) throw new Error('Invalid route artifact path');
  const path = resolve(directory, file);
  let parent = directory;
  for (const part of relative(directory, path).split(sep)) {
    parent = join(parent, part);
    if (existsSync(parent) && lstatSync(parent).isSymbolicLink()) throw new Error('Route artifacts must contain regular files');
  }
  return path;
}

export async function exportRouteBuild(build, config, directory) {
  const plugin = config.plugins[0];
  const graph = { features: {}, selectors: [], registryCode: '', chunks: [], importers: {} };
  const capture = {
    ...plugin,
    configResolved(config) {
      for (const feature of ['research', 'tools']) graph.features[feature] = config.define['__PUBLIC_FEATURES__.' + feature];
    },
    transform(code, id) {
      if (id === registry) graph.registryCode = code;
      return plugin.transform(code, id);
    },
    moduleParsed(info) {
      const imported = info.importedIds.includes(registry);
      const dynamic = info.dynamicallyImportedIds.includes(registry);
      if (imported || dynamic) graph.selectors.push({ imported, dynamic, code: info.code });
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const { fileName, isEntry, isDynamicEntry, facadeModuleId, imports, dynamicImports } = chunk;
        const modules = Object.keys(chunk.modules);
        const rendered = Object.fromEntries(modules.filter(dictionaryLocale).map(id => [id, chunk.modules[id].code]));
        graph.chunks.push({ rendered, fileName, isEntry, isDynamicEntry, facadeModuleId, imports, dynamicImports, modules });
        for (const id of modules) {
          if (id.startsWith(registry + '/')) graph.importers[id] = this.getModuleInfo(id).dynamicImporters;
        }
      }
    },
  };
  await build({ ...config, plugins: [capture] });
  writeFileSync(join(directory, 'graph.json'), JSON.stringify(graph));
}

export function replayRouteBuild(config, directory) {
  const graph = JSON.parse(readFileSync(artifactFile(directory, 'graph.json'), 'utf8'));
  const plugin = config.plugins[0];
  const define = {};
  for (const feature of ['research', 'tools']) {
    const value = graph.features[feature];
    if (!['true', 'false'].includes(value)) throw new Error('Missing route feature ' + feature);
    define['__PUBLIC_FEATURES__.' + feature] = value;
  }
  plugin.configResolved({ define });
  plugin.transform(graph.registryCode, registry);
  for (const { imported, dynamic, code } of graph.selectors) {
    plugin.moduleParsed({ importedIds: imported ? [registry] : [], dynamicallyImportedIds: dynamic ? [registry] : [], ast: parseAst(code) });
  }
  const bundle = Object.create(null);
  for (const chunk of graph.chunks) {
    const code = readFileSync(artifactFile(config.build.outDir, chunk.fileName), 'utf8');
    const modules = Object.fromEntries(chunk.modules.map(id => [id, { code: chunk.rendered[id] }]));
    bundle[chunk.fileName] = { ...chunk, type: 'chunk', code, modules };
  }
  plugin.generateBundle.call({ getModuleInfo: id => ({ dynamicImporters: graph.importers[id] }) }, {}, bundle);
}
