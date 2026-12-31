import { AiActionError } from './limits';
import { isPlainObject } from './actions';
import { tp } from '../../i18n';
import { parseShed, generatedSummary, type GeneratedSpec, type ParseOptions } from './parametric';

export const COMPARE_TOOL = 'compare_shed_options';
export const MAX_OPTIONS = 4;

export interface CompareOption {
  label: string;
  spec: GeneratedSpec;
  summary: string;
}

export interface CompareSpec {
  options: CompareOption[];
  /** The divisor of the span the roof's deflection is limited to, when the request states one. */
  deflectionLimit?: number;
}

const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

/** `changes` over `base`, object by object: an option names only what it changes. */
function merged(base: Record<string, unknown>, changes: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(changes)) {
    out[k] = isPlainObject(v) && isPlainObject(base[k]) ? merged(base[k] as Record<string, unknown>, v) : v;
  }
  return out;
}

export function parseCompare(input: unknown, opts: ParseOptions = {}): CompareSpec {
  const o = isPlainObject(input) ? input : {};
  const base = isPlainObject(o.base) ? o.base : fail('base is required: the create_shed parameters every option shares');
  const list = Array.isArray(o.options) ? o.options : [];
  if (list.length < 2 || list.length > MAX_OPTIONS) fail(`options must hold 2 to ${MAX_OPTIONS} variants`);
  const options = list.map((raw, k) => {
    const v = isPlainObject(raw) ? raw : {};
    const label = typeof v.label === 'string' && v.label.trim() ? v.label.trim().slice(0, 80) : `${k + 1}`;
    const { spec, topology } = parseShed({ ...merged(base as Record<string, unknown>, isPlainObject(v.changes) ? v.changes : {}), interpretation: label }, opts);
    return { label, spec, summary: generatedSummary(spec, topology) };
  });
  return { options };
}

/** The tool, for a space model: the shed's own schema as the base and each option's changes over it. */
export function compareToolDefinition(shedSchema: Record<string, unknown>, interpretation: Record<string, unknown>) {
  return {
    name: COMPARE_TOOL,
    description: 'Compare 2 to 4 variants of a shed when the person asks which option is better, lighter or cheaper (truss type or web, solid or lattice columns, frame spacing, roof slope, steel grade…). The app builds each variant with create_shed\'s generator, loads it with the same site, sizes and checks its steel with the steel sheet in the project\'s code and shows a table of steel weight, kg/m², the worst ratio where the sheet verified the option whole, and deflection for the person to choose one. Use it instead of answering from rules of thumb',
    input_schema: {
      type: 'object',
      properties: {
        base: { ...shedSchema, description: 'The create_shed parameters every option shares, site included' },
        options: {
          type: 'array', minItems: 2, maxItems: MAX_OPTIONS,
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'A short name for the option, in the person\'s language: "Pratt, alma llena"' },
              changes: { type: 'object', description: 'Only the create_shed parameters this option changes over base, nested as in base' },
            },
            required: ['label', 'changes'],
          },
        },
        interpretation,
      },
      required: ['base', 'options', 'interpretation'],
    },
  };
}
