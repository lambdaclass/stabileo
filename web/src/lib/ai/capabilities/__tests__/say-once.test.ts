import { afterEach, describe, expect, it, vi } from 'vitest';
import { featuresForMode } from '../../../../../config/public-features.mjs';
import { called } from '../../__tests__/provider-replay';
import { buildPromptParts, toolDefinitions, toolsFor } from '..';
import { COMPARE_TOOL } from '../compare';
import { generatorCatalog, ofOtherDimension, promptText } from '../registry';
import { systemWithoutRepeats, toolsWithoutRepeats } from '../say-once';
import { baseIn, COMPARISON, sentFor, type Schema } from './say-once-fixture';

const isObject = (v: unknown): v is Schema => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (mode: '2d' | '3d', pro = mode === '3d', model = false) => ({ system: buildPromptParts('en', mode, undefined, undefined, undefined, pro).system, tools: toolDefinitions(mode, model, pro) });
const toolIn = (tools: ReturnType<typeof toolDefinitions>, name: string) => tools.find((x) => x.name === name)!;
const SCHEMA_TYPE: Readonly<Record<string, string>> = { f64: 'number', u32: 'integer', bool: 'boolean', string: 'string', '[f64]': 'array', '[u32]': 'array' };
/** The schema with the descriptions of `from` put where it has none. */
const describedBy = (schema: Schema, from: Schema): Schema => ({
  ...(typeof from.description === 'string' && schema.description === undefined ? { description: from.description } : {}),
  ...Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, isObject(v) && isObject(from[k]) ? describedBy(v, from[k]) : v])),
});
const undescribed = (schema: Schema): Schema => Object.fromEntries(Object.entries(schema).filter(([k, v]) => !(k === 'description' && typeof v === 'string')).map(([k, v]) => [k, isObject(v) ? undescribed(v) : v]));
/** What a call breaks of a schema: fields it does not have, wrong types and options, required ones missing. */
function breaks(value: unknown, schema: Schema, at = 'base'): string[] {
  if (schema.enum && !(schema.enum as unknown[]).includes(value)) return [`${at} ${String(value)}`];
  if (!isObject(value)) return schema.type === 'object' ? [`${at} object`] : [];
  const properties = schema.properties as Record<string, Schema> | undefined;
  if (!properties) return Object.keys(value).length ? [`${at} open`] : [];
  return [
    ...((schema.required as string[] | undefined) ?? []).filter((k) => !(k in value)).map((k) => `${at}.${k} missing`),
    ...Object.entries(value).flatMap(([k, v]) => (properties[k] ? breaks(v, properties[k], `${at}.${k}`) : [`${at}.${k} unknown`])),
  ];
}

afterEach(() => vi.unstubAllGlobals());

describe('a request that says each thing once', () => {
  it('leaves the comparison every field, type, option and default of the shed, and drops only what create_shed says of it', () => {
    const { tools } = whole('3d'), short = toolsWithoutRepeats(tools), was = baseIn(tools), now = baseIn(short);
    expect(undescribed(now)).toEqual(undescribed(was));
    const { description: _, ...rest } = now, { description: __, ...before } = was, { description: ___, ...shed } = toolIn(short, 'create_shed').input_schema as Schema;
    expect(describedBy(rest, shed)).toEqual(before);
    expect(JSON.stringify(now).length).toBeLessThan(0.5 * JSON.stringify(was).length);
    expect(now.description).toBe('The create_shed parameters every option shares, site included: each as create_shed describes it');
    for (const tool of tools) if (tool.name !== COMPARE_TOOL) expect(short).toContainEqual(tool);
    expect(short.map((x) => x.name)).toEqual(tools.map((x) => x.name));
  });

  it('takes the same comparison: a call written to the whole schema fits the short one', () => {
    const { tools } = whole('3d'), short = toolsWithoutRepeats(tools);
    for (const schema of [baseIn(tools), baseIn(short)]) {
      expect(breaks(COMPARISON.base, schema)).toEqual([]);
      expect(breaks({ ...COMPARISON.base, truss: { kind: 'fink', depht: 1 } }, schema)).toEqual(['base.truss.kind fink', 'base.truss.depht unknown']);
      const { span_m: _, ...unspanned } = COMPARISON.base;
      expect(breaks(unspanned, schema)).toEqual(['base.span_m missing']);
    }
  });

  it('keeps the comparison whole when create_shed does not go with it', () => {
    const alone = whole('3d').tools.filter((x) => x.name !== 'create_shed');
    expect(toolsWithoutRepeats(alone)).toEqual(alone);
  });

  it('takes from the instructions only the catalogue, and only what a tool of the request defines field by field', () => {
    for (const mode of ['2d', '3d'] as const) {
      const { system, tools } = whole(mode), short = systemWithoutRepeats(system, mode, tools);
      const catalogue = promptText(mode).slice(promptText(mode).indexOf('Available generators'));
      expect(system).toContain(catalogue);
      expect(short.replace('the generator tools', 'the generators listed below')).toBe(system.replace(catalogue, ''));
      expect(short).not.toContain('listed below');
      const listed = generatorCatalog().filter((g) => !ofOtherDimension(g.action, mode));
      expect(catalogue.match(/^ {2}create_/gm)).toHaveLength(listed.length);
      for (const g of listed) {
        const tool = toolIn(tools, g.action), properties = tool.input_schema.properties as Record<string, Schema>;
        expect(tool.description).toBe(g.description);
        for (const p of g.params) {
          const type = SCHEMA_TYPE[p.type];
          expect([properties[p.name]!.type, properties[p.name]!.default, (tool.input_schema.required as string[]).includes(p.name)], `${g.action}.${p.name}`).toEqual([type, p.default, p.required]);
        }
      }
    }
  });

  it('keeps the catalogue where its generators are not on offer, in Modify and in Ask', () => {
    const { system, tools } = whole('3d', true, true);
    expect(systemWithoutRepeats(system, '3d', toolsFor(tools, 'modify', false))).toBe(system);
    expect(systemWithoutRepeats(system, '3d', [])).toBe(system);
  });

  it('reaches a request only while the switch is on, and production has it off', async () => {
    const whole3D = whole('3d'), asToday = !__PUBLIC_FEATURES__.aiSayOnce;
    const [body, ...more] = await sentFor([[called(COMPARE_TOOL, COMPARISON)]]);
    expect(featuresForMode('production').aiSayOnce).toBe(false);
    expect(more).toEqual([]);
    expect(body!.system.includes(whole3D.system)).toBe(asToday);
    if (asToday) expect(body!.base).toEqual(baseIn(whole3D.tools));
    else expect(body!.base).not.toEqual(baseIn(whole3D.tools));
  });
});
