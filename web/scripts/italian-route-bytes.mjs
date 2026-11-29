function propertyName(property) {
  if (property.type !== 'Property' || property.computed) return undefined;
  return property.key.name ?? property.key.value;
}

function children(node, visit) {
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) if (item?.type) visit(item);
    } else if (child?.type) visit(child);
  }
}

const dictionaryId = id => /\/lib\/i18n\/locales\/(?:[^/]+\/)*it\.ts$/.test(id)
  || /^\0virtual:(?:app|public)-i18n\/it$/.test(id);

function copyLiterals(code, mode, parse, owned = new Map()) {
  if (mode === 'emitted' && !owned.size) return [];
  const ast = parse(code);
  const bindings = new Map();
  const eligible = new Set();
  for (const statement of ast.body) {
    const declaration = statement.declaration ?? statement;
    if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') continue;
    for (const { id, init } of declaration.declarations) {
      if (id.type === 'Identifier' && init?.type === 'ObjectExpression') {
        bindings.set(id.name, init);
        eligible.add(id.start);
      }
    }
  }
  const copy = new Set();
  const references = [];
  const identifiers = [];
  function collect(node) {
    if (node.type === 'Property' && !node.computed) {
      collect(node.value);
      return;
    }
    if (node.type === 'Identifier') identifiers.push(node);
    if (node.type === 'ObjectExpression') {
      if (mode === 'dictionary') {
        copy.add(node);
        return;
      }
      if (node.properties.some(p => propertyName(p) === 'en')) {
        const value = node.properties.find(p => propertyName(p) === 'it')?.value;
        if (value?.type === 'Identifier') {
          references.push(value.name);
          eligible.add(value.start);
        } else if (value) copy.add(value);
      }
    }
    children(node, collect);
  }
  collect(ast);
  for (const identifier of identifiers) {
    if (!eligible.has(identifier.start)) bindings.delete(identifier.name);
  }
  for (const name of references) if (bindings.has(name)) copy.add(bindings.get(name));

  const literals = new Map();
  function count(node, path, fromCopy) {
    if (node.type === 'ObjectExpression') {
      for (const prop of node.properties) {
        const key = propertyName(prop);
        if (key !== undefined) count(prop.value, [...path, key], fromCopy);
      }
    } else if (node.type === 'ArrayExpression') {
      node.elements.forEach((item, i) => { if (item) count(item, [...path, i], fromCopy); });
    } else if (node.type === 'TemplateLiteral') {
      node.quasis.forEach((quasi, i) => add(quasi, [...path, i], quasi.value.cooked, fromCopy));
    } else if (node.type === 'Literal' && typeof node.value === 'string') {
      add(node, path, node.value, fromCopy);
    }
  }
  function add(node, path, value, fromCopy) {
    if (literals.has(node.start)) return;
    const key = JSON.stringify([path, value]);
    const remaining = owned.get(key) ?? 0;
    if (!fromCopy && remaining === 0) return;
    if (remaining) owned.set(key, remaining - 1);
    literals.set(node.start, { key, bytes: Buffer.byteLength(code.slice(node.start, node.end)) });
  }
  for (const value of copy) count(value, [], mode !== 'emitted');
  if (owned.size) {
    function match(node) {
      if (node.type === 'ObjectExpression') count(node, [], false);
      children(node, match);
    }
    match(ast);
  }
  return [...literals.values()];
}

const localizedModule = /\/src\/components\/(?:research\/(?:gallery-i18n|i18n|[^/]+\/(?:strings|i18n|card))|tools\/(?:[\w-]+-i18n)|mohr\/i18n|examples\/strings)\.ts$/;

export function italianCopyBytes(code, modules, parse) {
  const ids = Object.keys(modules);
  if (ids.length && ids.every(dictionaryId)) {
    return copyLiterals(code, 'dictionary', parse).reduce((total, literal) => total + literal.bytes, 0);
  }
  const owned = new Map();
  for (const id of ids) {
    const dictionary = dictionaryId(id);
    if (!dictionary && !localizedModule.test(id)) continue;
    const rendered = modules[id]?.code;
    if (!rendered) continue;
    for (const { key } of copyLiterals(rendered, dictionary ? 'dictionary' : 'localized', parse)) {
      owned.set(key, (owned.get(key) ?? 0) + 1);
    }
  }
  return copyLiterals(code, 'emitted', parse, owned).reduce((total, literal) => total + literal.bytes, 0);
}

const maxPublicDictionaryOverhead = 4582;

export function publicLoaderBytes(code, parse) {
  const statements = parse(code).body;
  if (statements.length !== 2) return 0;
  const [binding, exports] = statements;
  const declaration = binding.declarations?.[0];
  if (binding.type !== 'VariableDeclaration' || binding.declarations.length !== 1 ||
    exports.type !== 'ExportNamedDeclaration' || exports.specifiers.length !== 1 ||
    exports.specifiers[0].local.name !== declaration.id.name || exports.specifiers[0].exported.name !== 'default') return 0;
  const object = declaration.init;
  if (object?.type !== 'ObjectExpression' || !object.properties.every(p => propertyName(p) !== undefined &&
    p.value.type === 'Literal' && typeof p.value.value === 'string')) return 0;
  const values = object.properties.reduce((sum, p) => sum + Buffer.byteLength(code.slice(p.value.start, p.value.end)), 0);
  return Math.min(maxPublicDictionaryOverhead, Buffer.byteLength(code) - values);
}
