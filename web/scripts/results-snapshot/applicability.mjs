export function conditionGroups(w) {
  return [...(w.any?.length ? [w.any] : []), ...(w.all ?? []).map((f) => [f]), ...(w.allOf ?? [])];
}

export function conditionHolds(w, features) {
  return conditionGroups(w).every((g) => g.some((f) => features.has(f)));
}

const resultFamily = (path) => path.split(/\.|\[/)[0];

function resultAnalysis(path) {
  const family = resultFamily(path);
  return /^(pdelta|modal|spectral|buckling|nonlinear|ssi)$/.test(family) ? family : 'linear';
}

export function conditionAllowsResult(w, path) {
  const feature = `analysis:${resultAnalysis(path)}`;
  return conditionGroups(w).every(g => g.some(f => !f.startsWith('analysis:') || f === feature));
}

export function matchesDeclaredQuantity(quantities, relativePath) {
  if (quantities.includes(relativePath)) return true;
  const collection = /^[A-Za-z][A-Za-z0-9]*/.exec(relativePath)?.[0];
  if (!collection) return false;
  const indexedField = /\]\.([A-Za-z][A-Za-z0-9]*)$/.exec(relativePath)?.[1];
  return quantities.includes(collection) || (!!indexedField && quantities.includes(`${collection}.${indexedField}`));
}

export function scopeAllowsQuantity(entry, path, features) {
  if (!entry.quantityScope) return true;
  if (path.includes('.equilibrium.') && !(features?.includes('plane2D') && /\.equilibrium\.reactionForceSum\[2\]$/.test(path))) return false;
  if (path.includes('.resultSummary.') && !/\.resultSummary\.(displacement[XYZ]|displacementResultant|rotation|reactionResultant)\.(minValue|maxValue)$/.test(path)) return false;
  const scope = path.split('.')[0];
  return entry.quantityScope === 'thermalLoads' && entry.when?.any?.some(feature => features?.includes(feature + ':' + scope)) === true;
}

export function thermalTransitionCovered(path, transition) {
  if (path.endsWith('.diagnosticCodes')) {
    if (typeof transition?.before !== 'string' || typeof transition.after !== 'string') return false;
    const before = transition.before.split(/\s+/).filter(Boolean).sort();
    const after = transition.after.split(/\s+/).filter(Boolean).sort();
    return JSON.stringify(after) === JSON.stringify([...before, 'warning:thermal_default_assumed'].sort());
  }
  return Number.isFinite(transition?.before) && Number.isFinite(transition?.after);
}

export function fieldCovered(entry, path, features, transition, removed = false) {
  if (removed && !(Array.isArray(entry.removedPaths) && entry.removedPaths.includes(path))) return false;
  if (entry.quantityScope === 'thermalLoads' && (transition || path.endsWith('.diagnosticCodes')) && !thermalTransitionCovered(path, transition)) return false;
  if (!scopeAllowsQuantity(entry, path, features)) return false;
  if (!Array.isArray(features) || !entry.when || typeof entry.when !== 'object' || Array.isArray(entry.when) || !Array.isArray(entry.quantities)) return false;
  const family = resultFamily(path);
  const loadResult = ['generatedLoads', 'snowDerivation', 'snowResult'].includes(family);
  const analysis = loadResult ? null : resultAnalysis(path);
  if (loadResult && (entry.area !== 'loads' || !features.includes('generatedLoads'))) return false;
  if (!loadResult && family !== 'design' && !conditionAllowsResult(entry.when, path)) return false;
  if (!loadResult && family !== 'design' && !features.includes(`analysis:${analysis}`)) return false;
  const fieldFeatures = new Set(features.filter((f) => !f.startsWith('analysis:')));
  if (!loadResult && family !== 'design') fieldFeatures.add(`analysis:${analysis}`);
  if (!conditionHolds(entry.when, fieldFeatures)) return false;
  if (family === 'model') return false;
  if (family === 'design' ? entry.area !== 'design' : entry.area === 'design') return false;
  const quantities = entry.quantities;
  if (path === 'solve.ok' || path === 'solve.refusal') return quantities.includes('solve.ok');
  if (quantities.includes('*')) return true;
  const rest = path.replace(/^(base|(?:case|combo)\[[^\]]+\]|envelope\.maxAbs|(?:pdelta|nonlinear|ssi)\.results|spectral\.[XYZ]|modal|buckling|pdelta|nonlinear|ssi|gallery|design)\./, '');
  return matchesDeclaredQuantity(quantities, rest);
}

/**
 * A comparison of one example's numbers with only what no registered engine entry explains: a
 * moved, removed or added path drops out when an entry with `when` holds for the model it was
 * solved from (`features`) and declares that path. Examples-scoped entries explain nothing here.
 */
export function unexplainedDiff(diff, excuse) {
  const entries = (excuse?.entries ?? []).filter((e) => e.scope !== 'examples');
  const features = excuse?.features ?? [];
  const by = new Set();
  const keep = (path, transition, removed = false) => {
    const entry = entries.find(e => (e.quantityScope !== 'thermalLoads' || transition) && fieldCovered(e, path, features, transition, removed));
    if (entry) by.add(entry.id);
    return !entry;
  };
  const changed = diff.changed.filter((c) => keep(c.path, { before: c.before, after: c.after }));
  const removed = diff.removed.filter(path => keep(path, undefined, true));
  const added = diff.added.filter(path => keep(path));
  return { changed, removed, added, differs: changed.length > 0 || removed.length > 0 || added.length > 0, explainedBy: [...by] };
}
