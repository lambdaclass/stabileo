/** The dynamics part of `set_project_rules`: the mass the project states, and response-spectrum cases on a spectrum the engineer gives. */
import { modelStore } from '../store/model.svelte';
import { excitedDirections, type SpectralCaseDef, type UserSpectrum } from '../engine/spectral-case';
import type { MassSource } from '../engine/dynamics/mass-source';
import { checkNewName } from './scope';
import { ToolRefusal } from './refusal';

const NODE_MASSES = { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, t: { type: 'number', description: 'Tonnes, above zero' } }, required: ['node', 't'] } } as const;

export const SEISMIC_SCHEMA = {
  mass_source: {
    type: 'object',
    description: 'Mass besides the members\' own, for modal and response-spectrum cases. Replaces what the model stated; {} is none',
    properties: {
      cases: { type: 'object', additionalProperties: { type: 'number' }, description: 'Load case to factor, e.g. {"D": 1, "L": 0.25}. Loads on members count; loads on nodes do not (node_masses)' },
      node_masses: { ...NODE_MASSES, description: 'Equipment, a tank, a floor lumped at its joints' },
    },
  },
  spectral_cases: {
    type: 'array',
    description: 'Load cases that are a response-spectrum analysis. This server generates no spectrum from a code: give the design spectrum and say where it comes from',
    items: {
      type: 'object',
      properties: {
        case: { type: 'string', description: 'A case without loads, or a new name' },
        spectrum: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, description: 'Rows [period s, acceleration]; linear between them, flat outside' },
        unit: { type: 'string', enum: ['g', 'm/s2'] },
        directions: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, description: 'Factor per direction, e.g. {"x": 1, "y": 0.3}; added as percentages' },
        scale: { type: 'number', description: 'Multiplies the spectrum, e.g. I/R. Default 1' },
        damping: { type: 'number', description: 'Ratio for CQC, default 0.05' },
        rule: { type: 'string', enum: ['cqc', 'srss', 'abs'], description: 'How the modes add. Default cqc' },
      },
      required: ['case', 'spectrum', 'unit', 'directions'],
    },
  },
} as const;

/** Masses at nodes as the app's mass source takes them. */
export function nodeMasses(masses: Array<{ node: number; t: number }> | undefined): Array<{ nodeId: number; m: number }> {
  return (masses ?? []).map(({ node, t }) => {
    if (!modelStore.nodes.has(node)) throw new ToolRefusal(`node_masses: the model has no node ${node}.`);
    if (!(t > 0 && Number.isFinite(t))) throw new ToolRefusal(`node_masses: the mass at node ${node} must be above zero, in tonnes.`);
    return { nodeId: node, m: t };
  });
}

/** Factors by case, each case once. */
export function massFactors(from: Record<string, unknown>, caseOf: (v: unknown) => number): Array<{ caseId: number; factor: number }> {
  const out = Object.entries(from).map(([k, f]) => {
    const factor = Number(f);
    if (!Number.isFinite(factor) || factor < 0) throw new ToolRefusal(`The mass factor of "${k}" must be a number not below zero.`);
    return { caseId: caseOf(k), factor };
  });
  const twice = out.find((f, i) => out.findIndex((g) => g.caseId === f.caseId) !== i);
  if (twice) throw new ToolRefusal(`Load case ${twice.caseId} is named twice in the mass: give it once.`);
  return out;
}

function setMassSource(ms: Record<string, any>, caseOf: (v: unknown) => number): string {
  const factors = massFactors(ms.cases ?? {}, caseOf);
  const points = nodeMasses(ms.node_masses);
  if (!factors.length && !points.length) { modelStore.model.massSource = undefined; modelStore.bumpModelVersion(); return 'mass source off: the members\' own weight only'; }
  modelStore.setMassSource({ kind: 'custom', factors, points, weights: [] } as MassSource);
  return `mass source: ${[...factors.map((f) => `case ${f.caseId} × ${f.factor}`), ...(points.length ? [`${Number(points.reduce((s, p) => s + p.m, 0).toPrecision(6))} t at nodes`] : [])].join(', ')}`;
}

function setSpectralCase(c: Record<string, any>, caseOf: (v: unknown) => number): string {
  const v = String(c.case ?? '').trim(), low = v.toLowerCase();
  const known = modelStore.model.loadCases.some((x) => [String(x.id), x.name.trim().toLowerCase(), x.type.toLowerCase()].includes(low));
  const id = known || !v ? caseOf(c.case) : modelStore.addLoadCase(checkNewName(v, modelStore.model.loadCases.map((x) => x.name), 'load case'), 'E');
  const at = `spectral_cases: case ${id}`;
  if (modelStore.loads.some((l) => ((l.data as { caseId?: number }).caseId ?? 1) === id)) throw new ToolRefusal(`${at} carries loads; a response-spectrum case has none of its own.`, 'Write a new name and the case is made.');
  if (modelStore.model.analysis?.selfWeight?.some((w) => w.caseId === id)) throw new ToolRefusal(`${at} carries self-weight by the model's rule; a response-spectrum case has no loads of its own.`);
  const points = [...((c.spectrum ?? []) as Array<[number, number]>)].map(([t, a]) => [t, a] as [number, number]).sort((a, b) => a[0] - b[0]);
  if (points.length < 2) throw new ToolRefusal(`${at}: the spectrum needs at least two rows [period, acceleration].`);
  if (points.some(([t, a]) => !(t >= 0) || !(a >= 0) || !Number.isFinite(t) || !Number.isFinite(a))) throw new ToolRefusal(`${at}: periods and accelerations cannot be negative.`);
  if (points.some(([t], i) => i > 0 && t === points[i - 1]![0])) throw new ToolRefusal(`${at}: a period is written twice.`);
  if (!points.some(([, a]) => a > 0)) throw new ToolRefusal(`${at}: every acceleration is zero.`);
  if (c.unit !== 'g' && c.unit !== 'm/s2') throw new ToolRefusal(`${at}: unit is g or m/s2.`);
  const d = c.directions ?? {};
  const factors = { x: Number(d.x ?? 0), y: Number(d.y ?? 0), z: Number(d.z ?? 0) };
  if (Object.values(factors).some((f) => !Number.isFinite(f) || f < 0)) throw new ToolRefusal(`${at}: direction factors are not below zero; a combination gives the sense.`);
  if (!excitedDirections({ factors }).length) throw new ToolRefusal(`${at}: give a factor in at least one direction.`);
  const scale = c.scale ?? 1, xi = c.damping ?? 0.05;
  if (!(scale > 0 && Number.isFinite(scale))) throw new ToolRefusal(`${at}: scale must be above zero.`);
  if (!(xi > 0 && xi < 1)) throw new ToolRefusal(`${at}: damping is a ratio between 0 and 1, e.g. 0.05 for 5 %.`);
  const spectra = modelStore.model.dynamics?.spectra ?? [];
  const same = spectra.find((s) => s.unit === c.unit && s.ordinate === 'Sa' && s.interpolation === 'linear' && JSON.stringify(s.points) === JSON.stringify(points));
  const spectrum: UserSpectrum = same ?? { id: Math.max(0, ...spectra.map((s) => s.id)) + 1, name: `Spectrum ${spectra.length + 1}`, ordinate: 'Sa', unit: c.unit, interpolation: 'linear', points };
  if (!same) modelStore.setDynamics({ ...modelStore.model.dynamics, spectra: [...spectra, spectrum] });
  const def: SpectralCaseDef = { source: { kind: 'user', spectrumId: spectrum.id }, factors, rule: c.rule ?? 'cqc', xi, scale };
  modelStore.updateLoadCaseFields(id, { spectral: def } as never);
  return `case ${id} is a response-spectrum case (${excitedDirections(def).join(', ')})`;
}

export function editSeismicInput(a: Record<string, any>, done: string[], caseOf: (v: unknown) => number): void {
  if (a.mass_source !== undefined) done.push(setMassSource(a.mass_source, caseOf));
  for (const c of a.spectral_cases ?? []) done.push(setSpectralCase(c, caseOf));
}

/** The mass source and the response-spectrum cases of the loaded model, for its summary. */
export function seismicSummary(): Record<string, unknown> {
  const ms = modelStore.model.massSource as (MassSource & { points?: unknown[] }) | undefined;
  const cases = modelStore.model.loadCases.filter((c) => c.spectral);
  return {
    ...(ms ? { mass_source: { kind: ms.kind, ...(ms.kind === 'custom' ? { cases: Object.fromEntries(ms.factors.map((f) => [f.caseId, f.factor])) } : {}), ...(ms.points?.length ? { nodes_with_mass: ms.points.length } : {}) } } : {}),
    ...(cases.length ? { spectral_cases: cases.map((c) => { const d = c.spectral as SpectralCaseDef; return { case: c.id, name: c.name, directions: d.factors, rule: d.rule, scale: d.scale, spectrum: d.source.kind === 'code' ? 'of the project\'s seismic code' : modelStore.model.dynamics?.spectra?.find((s) => s.id === (d.source as { spectrumId: number }).spectrumId)?.name ?? 'missing' }; }) } : {}),
  };
}
