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

function copyLiterals(code, dedicated, parse, owned = new Map()) {
  if (!dedicated && !owned.size && !/\bit\b/.test(code)) return [];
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
      if (dedicated) {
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
  for (const value of copy) count(value, [], true);
  if (owned.size) {
    function match(node) {
      if (node.type === 'ObjectExpression') count(node, [], false);
      children(node, match);
    }
    match(ast);
  }
  return [...literals.values()];
}

export function italianCopyBytes(code, modules, parse) {
  const ids = Object.keys(modules);
  const dedicated = ids.length > 0 && ids.every(dictionaryId);
  const owned = new Map();
  if (!dedicated) for (const id of ids.filter(dictionaryId)) {
    const rendered = modules[id]?.code;
    if (!rendered) continue;
    for (const { key } of copyLiterals(rendered, true, parse)) owned.set(key, (owned.get(key) ?? 0) + 1);
  }
  return copyLiterals(code, dedicated, parse, owned).reduce((total, literal) => total + literal.bytes, 0);
}
