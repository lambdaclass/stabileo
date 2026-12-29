import { describe, expect, it } from 'vitest';
import { bridgeSummary, bridgeToolDefinition, parseBridge, CREATE_BRIDGE_TOOL } from '../bridge-tool';
import { outcomeFromToolCall } from '../build-model';
import { toolDefinitions } from '../registry';
import { specIssues, totalLength } from '../../../bridge/spec';
import { ensureLocale, setLocale } from '../../../i18n';

describe('the bridge generator as an AI tool', () => {
  it('builds a three-span girder bridge on abutments and two piers of the given height', () => {
    const s = parseBridge({ spans_m: [25, 32, 25], width_m: 12, pier_height_m: 8 });
    expect(s.spans).toEqual([25, 32, 25]);
    expect(s.supports.map((x) => x.kind)).toEqual(['abutment', 'pier', 'pier', 'abutment']);
    expect(s.supports.filter((x) => x.kind === 'pier').every((x) => x.pier.height === 8)).toBe(true);
    expect(s.deck.width).toBe(12);
    expect(s.deck.girderCount).toBe(5);
    expect(totalLength(s)).toBe(82);
    expect(s.alignment.profile.at(-1)!.s).toBe(82);
    expect(specIssues(s)).toEqual([]);
  });

  it('builds a single-span slab bridge with a bearing that holds it', () => {
    const s = parseBridge({ spans_m: [15], deck: 'slab', code: 'eurocode' });
    expect(s.deck.type).toBe('slab');
    expect(s.code).toBe('eurocode');
    expect(specIssues(s)).toEqual([]);
  });

  it('refuses spans out of range and unknown decks', () => {
    expect(() => parseBridge({ spans_m: [] })).toThrow(/spans_m/);
    expect(() => parseBridge({ spans_m: [300] })).toThrow(/between 3 and 250/);
    expect(() => parseBridge({ spans_m: [20], deck: 'cable' })).toThrow(/deck must be one of/);
  });

  it('is offered in PRO 3D only, and parsed into a bridge outcome there', async () => {
    await ensureLocale('en');
    setLocale('en');
    expect(toolDefinitions('3d', false, true).some((t) => t.name === CREATE_BRIDGE_TOOL)).toBe(true);
    expect(toolDefinitions('3d', false, false).some((t) => t.name === CREATE_BRIDGE_TOOL)).toBe(false);
    const out = outcomeFromToolCall(CREATE_BRIDGE_TOOL, { spans_m: [30, 30], interpretation: 'Two spans of 30 m.' }, undefined, true);
    expect(out?.kind).toBe('bridge');
    expect(out?.message).toBe('Two spans of 30 m.');
    expect(outcomeFromToolCall(CREATE_BRIDGE_TOOL, { spans_m: [30] }, undefined, false)).toBeNull();
    const spec = parseBridge({ spans_m: [30, 30] });
    expect(bridgeSummary(spec)).toMatch(/^Bridge of 2 spans \(30 \+ 30 m\), deck: Girders and slab, 11 m wide, CIRSOC 801/);
    expect(bridgeToolDefinition({}).input_schema.required).toEqual(['spans_m', 'interpretation']);
  });
});
