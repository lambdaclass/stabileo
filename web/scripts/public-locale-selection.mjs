import { parseAst } from 'rollup/parseAst';

const functionTypes = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const exportActionModule = /\/lib\/i18n\/export-locale\.[jt]s$/;

function walk(node, visit, ancestors = []) {
  if (!node?.type) return;
  visit(node, ancestors);
  ancestors.push(node);
  for (const [key, child] of Object.entries(node)) {
    if (key === 'parent') continue;
    if (Array.isArray(child)) for (const item of child) walk(item, visit, ancestors);
    else if (child?.type) walk(child, visit, ancestors);
  }
  ancestors.pop();
}

function identifiers(node, name) {
  const found = [];
  walk(node, (child, ancestors) => {
    if (child.type === 'Identifier' && child.name === name) found.push({ node: child, ancestors: [...ancestors] });
  });
  return found;
}

function bindings(node) {
  if (node.type === 'VariableDeclarator') return [node.id];
  if (node.type === 'CatchClause') return node.param ? [node.param] : [];
  if (functionTypes.has(node.type)) return [...(node.type === 'FunctionDeclaration' && node.id ? [node.id] : []), ...node.params];
  if (node.type === 'ClassDeclaration' && node.id) return [node.id];
  return [];
}

function isAssigned(scope, name) {
  let assigned = false;
  walk(scope, node => {
    const target = node.type === 'AssignmentExpression' ? node.left : node.type === 'UpdateExpression' ? node.argument
      : node.type === 'ForOfStatement' || node.type === 'ForInStatement' ? node.left : null;
    if (target?.type === 'Identifier' && target.name === name) assigned = true;
    if (target && target.type !== 'Identifier' && target.type !== 'MemberExpression' && target.type !== 'VariableDeclaration') assigned = true;
    if (bindings(node).some(binding => identifiers(binding, name).length)) assigned = true;
  });
  return assigned;
}

function topLevelFunction(module, name) {
  for (const statement of module.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type === 'FunctionDeclaration' && declaration.id?.name === name) return declaration;
  }
  return null;
}

function isPathLocale(node) {
  return node?.type === 'MemberExpression' && !node.computed && node.property.name === 'locale' && isParsedPath(node.object);
}

function isParsedPath(node) {
  return node?.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'parsePublicPath'
    && node.arguments.length === 1 && node.arguments[0].type === 'MemberExpression' && !node.arguments[0].computed
    && node.arguments[0].object.type === 'Identifier' && node.arguments[0].object.name === 'location'
    && node.arguments[0].property.name === 'pathname';
}

function isCurrentLocale(node, current) {
  return node?.type === 'MemberExpression' && !node.computed && node.property.name === 'locale'
    && node.object.type === 'Identifier' && current.has(node.object.name);
}

function isPageLocale(node, current) {
  if (isPathLocale(node) || isCurrentLocale(node, current)) return true;
  return node?.type === 'LogicalExpression' && node.operator === '??' && isPathLocale(node.left) && isCurrentLocale(node.right, current);
}

function currentLocaleBindings(module, info, owner) {
  const sources = staticSources(module);
  const current = new Set();
  if (sources.length !== info.importedIds.length) return current;
  for (const statement of module.body) {
    if (statement.type !== 'ImportDeclaration' || info.importedIds[sources.indexOf(statement.source.value)] !== owner) continue;
    for (const specifier of statement.specifiers) {
      const local = specifier.local.name;
      if (specifier.type === 'ImportSpecifier' && ['i18n', 'publicI18n'].includes(specifier.imported.name)
        && !identifiers(module, local).some(use => use.ancestors.at(-1)?.type !== 'ImportSpecifier'
          && (use.ancestors.at(-1)?.type !== 'MemberExpression' || use.ancestors.at(-1).object !== use.node))) current.add(local);
    }
  }
  return current;
}

function constantInit(scope, name) {
  const declarations = [];
  walk(scope, (node, ancestors) => {
    if (node.type !== 'VariableDeclarator') return;
    const pattern = node.id;
    if (pattern.type === 'Identifier' && pattern.name === name) declarations.push({ init: node.init, kind: ancestors.at(-1).kind });
    if (pattern.type === 'ObjectPattern' && identifiers(pattern, name).length) {
      const field = pattern.properties.length === 1 && pattern.properties[0].type === 'Property' && !pattern.properties[0].computed
        && pattern.properties[0].key.name === 'locale' && pattern.properties[0].value.type === 'Identifier' && pattern.properties[0].value.name === name;
      declarations.push({ init: field && isParsedPath(node.init) ? { pathLocale: true } : null, kind: ancestors.at(-1).kind });
    }
  });
  return declarations.length === 1 && declarations[0].kind === 'const' ? declarations[0].init : null;
}

function isHandler(module, fn, ancestors) {
  const owner = ancestors.at(-1);
  if (owner?.type !== 'Property' || owner.value !== fn || owner.computed || owner.kind !== 'init') return false;
  const key = owner.key.name ?? owner.key.value ?? '';
  return /^on[A-Za-z]+$/.test(key) && !startupReach(module).reachesMember(key);
}

function classifyArgument(module, argument, ancestors, loaderLocales, current) {
  if (argument?.type === 'Literal' && typeof argument.value === 'string') return loaderLocales.has(argument.value) ? null : 'none';
  if (isPageLocale(argument, current)) return 'page';
  if (argument?.type !== 'Identifier') return null;
  const name = argument.name;
  for (let index = ancestors.length - 1; index >= 0; index--) {
    const scope = ancestors[index];
    if (!functionTypes.has(scope.type) && scope.type !== 'Program') continue;
    const params = scope.params ?? [];
    const position = params.findIndex(param => param.type === 'Identifier' && param.name === name);
    if (position >= 0) {
      if (params.some((param, other) => other !== position && identifiers(param, name).length) || isAssigned(scope.body, name)) return null;
      if (isHandler(module, scope, ancestors.slice(0, index))) return 'switch';
      if (position === 0 && scope.type === 'FunctionDeclaration' && topLevelFunction(module, scope.id.name) === scope) return { forward: scope.id.name };
      return null;
    }
    if (params.some(param => identifiers(param, name).length)) return null;
    const init = constantInit(functionTypes.has(scope.type) ? scope.body : scope, name);
    if (init?.pathLocale || isPageLocale(init, current)) return 'page';
    if (init !== null || identifiers(scope.type === 'Program' ? scope : scope.body, name).some(use => use.ancestors.at(-1)?.type === 'VariableDeclarator')) return null;
  }
  return null;
}

function isPreloadWrapper(fn, parent) {
  return fn.params.length === 0 && parent?.type === 'CallExpression' && parent.arguments[0] === fn
    && parent.callee.type === 'Identifier' && parent.callee.name === '__vitePreload';
}

function memberKey(node) {
  if (!node.computed) return node.property.name;
  return node.property.type === 'Literal' ? String(node.property.value) : null;
}

function startupReach(ast) {
  const parents = new Map();
  const members = [];
  const patterns = [];
  walk(ast, (node, ancestors) => {
    parents.set(node, ancestors.at(-1));
    if (node.type === 'MemberExpression') members.push(node);
    if (node.type === 'ObjectPattern') patterns.push(node);
  });
  const assignedMembers = new Set();
  for (const member of members) {
    const parent = parents.get(member);
    if (parent?.type === 'AssignmentExpression' && parent.operator === '=' && parent.left === member && functionTypes.has(parent.right.type)) assignedMembers.add(member);
  }
  const enclosing = node => {
    for (let child = node, parent = parents.get(node); parent; child = parent, parent = parents.get(parent)) {
      if (functionTypes.has(parent.type) && !isPreloadWrapper(parent, parents.get(parent))) return parent;
    }
    return null;
  };
  const visiting = new Set();
  const runs = fn => {
    if (visiting.has(fn)) return false;
    visiting.add(fn);
    const result = invoked(fn);
    visiting.delete(fn);
    return result;
  };
  const inStartup = node => {
    const fn = enclosing(node);
    return fn === null || runs(fn);
  };
  const reachesMember = key => members.some(member => {
    if (assignedMembers.has(member)) return false;
    const name = memberKey(member);
    const parent = parents.get(member);
    const untraced = name === null && (parent?.type === 'CallExpression' || parent?.type === 'NewExpression') && parent.callee === member;
    return (name === key || untraced) && inStartup(member);
  }) || patterns.some(pattern => pattern.properties.some(property => {
    const name = property.type === 'RestElement' || property.computed && property.key.type !== 'Literal'
      ? null : String(property.key.name ?? property.key.value);
    return (name === key || name === null) && inStartup(pattern);
  }));
  const propertyKey = (fn, parent) => {
    if ((parent?.type === 'Property' || parent?.type === 'MethodDefinition' || parent?.type === 'PropertyDefinition') && parent.value === fn) {
      return parent.computed && parent.key.type !== 'Literal' ? null : String(parent.key.name ?? parent.key.value);
    }
    if (parent?.type === 'AssignmentExpression' && parent.right === fn && parent.left.type === 'MemberExpression') return memberKey(parent.left);
    return undefined;
  };
  const invoked = fn => {
    const parent = parents.get(fn);
    if (parent?.type === 'CallExpression' || parent?.type === 'NewExpression') return inStartup(parent);
    const member = propertyKey(fn, parent);
    if (member !== undefined) return member === null || inStartup(parent) && reachesMember(member);
    const name = fn.type === 'FunctionDeclaration' ? fn.id?.name
      : parent?.type === 'VariableDeclarator' && parent.init === fn && parent.id.type === 'Identifier' ? parent.id.name : null;
    if (!name) return true;
    return identifiers(ast, name).some(use => use.node !== fn.id && use.node !== parent.id && inStartup(use.node));
  };
  inStartup.reachesMember = reachesMember;
  return inStartup;
}

function isOnDemandExportModule(id, info, moduleInfo) {
  if (!exportActionModule.test(id) || info.importers.length || !info.dynamicImporters.length) return false;
  return info.dynamicImporters.every(importer => {
    const ast = moduleInfo(importer).ast;
    const inStartup = startupReach(ast);
    let startup = false;
    walk(ast, node => {
      if (node.type === 'ImportExpression' && inStartup(node)) startup = true;
    });
    return !startup;
  });
}

function isExportActionArgument(argument, ancestors) {
  if (argument?.type !== 'Identifier') return false;
  for (let index = ancestors.length - 1; index >= 0; index--) {
    const scope = ancestors[index];
    if (!functionTypes.has(scope.type) || !scope.params.some(param => identifiers(param, argument.name).length)) continue;
    return scope.params[0].type === 'Identifier' && scope.params[0].name === argument.name && !isAssigned(scope.body, argument.name);
  }
  return false;
}

function staticSources(module) {
  const sources = [];
  for (const statement of module.body) {
    const source = statement.source?.value;
    if (source !== undefined && !sources.includes(source)) sources.push(source);
  }
  return sources;
}

function importedBindings(module, info, owner, name) {
  const sources = staticSources(module);
  if (sources.length !== info.importedIds.length) return null;
  const names = [];
  const reexports = [];
  for (const statement of module.body) {
    if (!statement.source || info.importedIds[sources.indexOf(statement.source.value)] !== owner) continue;
    if (statement.type === 'ExportNamedDeclaration') {
      for (const specifier of statement.specifiers) {
        if ((specifier.local.name ?? specifier.local.value) === name) reexports.push(specifier.exported.name ?? specifier.exported.value);
      }
      continue;
    }
    if (statement.type !== 'ImportDeclaration') return null;
    for (const specifier of statement.specifiers) {
      if (specifier.type !== 'ImportSpecifier') return null;
      if ((specifier.imported.name ?? specifier.imported.value) === name) names.push(specifier.local.name);
    }
  }
  return { names, reexports };
}

export function isLoaderSelector(module, name, table) {
  const fn = topLevelFunction(module, name);
  const param = fn?.params[0];
  if (param?.type !== 'Identifier' || fn.params.length !== 1 || isAssigned(fn.body, param.name)) return false;
  const uses = identifiers(module, table).filter(use => use.ancestors.at(-1)?.type !== 'ImportSpecifier');
  if (uses.length !== 1) return false;
  const member = uses[0].ancestors.at(-1);
  return member?.type === 'MemberExpression' && member.object === uses[0].node && member.computed
    && member.property.type === 'Identifier' && member.property.name === param.name
    && uses[0].ancestors.includes(fn) && !uses[0].ancestors.slice(uses[0].ancestors.indexOf(fn) + 1).some(node => functionTypes.has(node.type));
}

export function selectorStartupSelections(owner, name, moduleInfo, loaderLocales, reject = () => {}) {
  const refuse = (id, fn, node) => { reject(`${id}: ${fn}` + (node ? ` at offset ${node.start}` : '')); return Infinity; };
  let page = false;
  const visited = new Set();
  const pending = [[owner, name, false]];
  while (pending.length) {
    const [id, fn, reexported] = pending.pop();
    if (visited.has(id + '\0' + fn)) continue;
    visited.add(id + '\0' + fn);
    const info = moduleInfo(id);
    const declaration = reexported ? null : topLevelFunction(info.ast, fn);
    if (!reexported && !declaration) return refuse(id, fn);
    const exported = reexported || info.ast.body.some(statement => statement.type === 'ExportNamedDeclaration' && statement.declaration === declaration);
    if (!reexported && info.ast.body.some(statement => statement.type === 'ExportNamedDeclaration' && !statement.source
      && statement.specifiers.some(specifier => specifier.local.name === fn))) return refuse(id, fn);
    if (!reexported && info.ast.body.some(statement => statement.type === 'ExportDefaultDeclaration' && statement.declaration === declaration)) return refuse(id, fn);
    const sites = reexported ? [] : [{ id, ast: info.ast, local: fn, current: new Set() }];
    if (exported) {
      for (const importer of info.dynamicImporters) {
        if (identifiers(moduleInfo(importer).ast, fn).length) return refuse(importer, fn);
      }
      for (const importer of info.importers) {
        const importerInfo = moduleInfo(importer);
        const bindings = importedBindings(importerInfo.ast, importerInfo, id, fn);
        if (!bindings) return refuse(importer, fn);
        const current = currentLocaleBindings(importerInfo.ast, importerInfo, owner);
        for (const local of bindings.names) sites.push({ id: importer, ast: importerInfo.ast, local, current });
        for (const alias of bindings.reexports) pending.push([importer, alias, true]);
      }
    }
    for (const site of sites) {
      const exportAction = isOnDemandExportModule(site.id, moduleInfo(site.id), moduleInfo);
      for (const use of identifiers(site.ast, site.local)) {
        const parent = use.ancestors.at(-1);
        if (parent === declaration || parent?.type === 'ImportSpecifier') continue;
        if (parent?.type !== 'CallExpression' || parent.callee !== use.node || parent.arguments.length !== 1) return refuse(site.id, site.local, use.node);
        if (exportAction && isExportActionArgument(parent.arguments[0], use.ancestors)) continue;
        const kind = classifyArgument(site.ast, parent.arguments[0], use.ancestors, loaderLocales, site.current);
        if (kind === null) return refuse(site.id, site.local, use.node);
        if (kind === 'page') page = true;
        else if (kind.forward) pending.push([site.id, kind.forward, false]);
      }
    }
  }
  return page ? 1 : 0;
}

export function moduleAccessor(getModuleInfo) {
  return id => {
    const info = getModuleInfo(id);
    if (!info || info.code == null) throw new Error('Missing public locale caller ' + id);
    return { ast: info.ast ?? parseAst(info.code), code: info.code, importedIds: info.importedIds, importers: info.importers, dynamicImporters: info.dynamicImporters };
  };
}
