import { isPlainObject } from './actions';
import { COMPARE_TOOL } from './compare';
import { CREATE_SHED_TOOL } from './parametric';
import { generatorCatalog, ofOtherDimension, promptText, type ToolDef } from './registry';

const CATALOGUE = 'Available generators';
const BELOW = 'the generators listed below';

/** The instructions without the generator catalogue, when the tools sent with them define every generator it lists. */
export function systemWithoutRepeats(system: string, mode: string, tools: readonly ToolDef[]): string {
  const sent = new Set(tools.map((tool) => tool.name));
  if (!generatorCatalog().every((g) => sent.has(g.action) || ofOtherDimension(g.action, mode))) return system;
  const capabilities = promptText(mode);
  return system.replace(capabilities, capabilities.slice(0, capabilities.indexOf(CATALOGUE))).replace(BELOW, 'the generator tools');
}

/** `schema` without the descriptions `said` already gives at the same place; every field, type, option and default stays. */
function withoutSaid(schema: Record<string, unknown>, said: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(schema).flatMap(([key, value]) => {
    const there = said[key];
    if (key === 'description' && typeof value === 'string' && value === there) return [];
    return [[key, isPlainObject(value) && isPlainObject(there) ? withoutSaid(value, there) : value]];
  }));
}

/** The comparison's base without the explanations `create_shed` gives in the same request. */
export function toolsWithoutRepeats(tools: readonly ToolDef[]): ToolDef[] {
  const shed = tools.find((tool) => tool.name === CREATE_SHED_TOOL);
  return tools.map((tool) => {
    if (!shed || tool.name !== COMPARE_TOOL) return tool;
    const properties = tool.input_schema.properties as Record<string, unknown>;
    const base = withoutSaid(properties.base as Record<string, unknown>, shed.input_schema);
    return { ...tool, input_schema: { ...tool.input_schema, properties: { ...properties, base: { ...base, description: `${String(base.description)}: each as ${CREATE_SHED_TOOL} describes it` } } } };
  });
}
