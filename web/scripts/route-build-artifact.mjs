import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, parse, posix, relative, resolve, sep } from 'node:path';
import { dictionaryLocale } from './route-locale-bytes.mjs';
import { parseAst } from 'rollup/parseAst';
import { moduleAccessor } from './public-locale-selection.mjs';

const registry = '\0virtual:public-i18n';

export function artifactFile(directory, file, expectDirectory = false) {
  if (!file || isAbsolute(file) || file.split(/[\\/]/).some(part => part === '..')) throw new Error('Invalid route artifact path');
  const path = resolve(directory, file);
  let current = parse(path).root;
  for (const part of relative(current, path).split(sep)) {
    current = join(current, part);
    const stat = lstatSync(current, { throwIfNoEntry: false });
    if (stat && !(current === path && !expectDirectory ? stat.isFile() : stat.isDirectory())) {
      throw new Error('Route artifacts must contain regular files in real directories');
    }
  }
  return path;
}

export function regularOutputFile(directory, file, lstat) {
  const path = resolve(directory, file);
  if (relative(directory, path).split(sep).includes('..')) return null;
  let current = directory;
  for (const part of relative(directory, path).split(sep).filter(Boolean)) {
    current = join(current, part);
    const stat = lstat(current, { throwIfNoEntry: false });
    if (!stat) return null;
    if (stat.isSymbolicLink()) throw new Error('Route artifacts must contain regular files in real directories');
    if (current === path) return stat.isFile() ? path : null;
    if (!stat.isDirectory()) return null;
  }
  return null;
}

function verifyImportEdges(chunk, code) {
  const edges = { imports: new Set(), dynamicImports: new Set() };
  function visit(node) {
    if (!node?.type) return;
    const source = node.source?.value;
    if (typeof source === 'string' && ['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration', 'ImportExpression'].includes(node.type)) {
      const file = source.startsWith('.') ? posix.join(posix.dirname(chunk.fileName), source) : source;
      edges[node.type === 'ImportExpression' ? 'dynamicImports' : 'imports'].add(file);
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach(visit);
      else if (child?.type) visit(child);
    }
  }
  visit(parseAst(code));
  for (const [kind, emitted] of Object.entries(edges)) {
    const recorded = new Set(chunk[kind]);
    if (emitted.size !== recorded.size || [...emitted].some(file => !recorded.has(file))) {
      throw new Error('Recorded import edges differ from emitted JavaScript in ' + chunk.fileName);
    }
  }
}

export async function exportRouteBuild(build, config, directory) {
  const plugin = config.plugins[0];
  const graph = { features: {}, selectors: [], registryCode: '', chunks: [], importers: {}, modules: {} };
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
      if (imported || dynamic) graph.selectors.push({ id: info.id, imported, dynamic, code: info.code });
      plugin.moduleParsed(info);
    },
    buildEnd(error) {
      const read = moduleAccessor(id => this.getModuleInfo(id));
      plugin.buildEnd(error, id => {
        const info = read(id);
        graph.modules[id] = { code: info.code, importedIds: info.importedIds, importers: info.importers, dynamicImporters: info.dynamicImporters };
        return info;
      });
    },
    writeBundle(_options, bundle) {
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
  for (const { id, imported, dynamic, code } of graph.selectors) {
    plugin.moduleParsed({ id, importedIds: imported ? [registry] : [], dynamicallyImportedIds: dynamic ? [registry] : [], ast: parseAst(code) });
  }
  plugin.buildEnd(undefined, id => {
    const info = Object.hasOwn(graph.modules, id) ? graph.modules[id] : null;
    if (!info) throw new Error('Missing public locale caller ' + id);
    return { ...info, ast: parseAst(info.code) };
  });
  const bundle = Object.create(null);
  for (const chunk of graph.chunks) {
    const code = readFileSync(artifactFile(config.build.outDir, chunk.fileName), 'utf8');
    verifyImportEdges(chunk, code);
    const modules = Object.fromEntries(chunk.modules.map(id => [id, { code: chunk.rendered[id] }]));
    bundle[chunk.fileName] = { ...chunk, type: 'chunk', code, modules };
  }
  plugin.generateBundle.call({ getModuleInfo: id => ({ dynamicImporters: graph.importers[id] }) }, {}, bundle);
}
