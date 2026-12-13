import { describe, expect, it, beforeAll } from 'vitest';
import { ensureLocale, setLocale } from '../../../i18n';
import { toolDefinitions } from '../../capabilities/registry';
import { buildSystemPrompt, outcomeFromToolCall } from '../../capabilities/build-model';
import { KNOWLEDGE_BRIEF_TOOL } from '../brief';
import { CREATE_SYSTEM_TOOL } from '../system-tool';
import { isBuildingCall } from '../../conversation';

beforeAll(async () => { await ensureLocale('en'); setLocale('en'); });

describe('the knowledge tools, behind aiKnowledge', () => {
  it('are offered in space workspaces: the brief in PRO only, create_system in 3D too', () => {
    const pro = toolDefinitions('3d', false, true).map((t) => t.name);
    expect(pro).toEqual(expect.arrayContaining([KNOWLEDGE_BRIEF_TOOL, CREATE_SYSTEM_TOOL]));
    const basic = toolDefinitions('3d', false, false).map((t) => t.name);
    expect(basic).toContain(CREATE_SYSTEM_TOOL);
    expect(basic).not.toContain(KNOWLEDGE_BRIEF_TOOL);
    expect(toolDefinitions('2d', false, true).map((t) => t.name)).not.toContain(CREATE_SYSTEM_TOOL);
    for (const t of toolDefinitions('3d', true, true).filter((x) => [KNOWLEDGE_BRIEF_TOOL, CREATE_SYSTEM_TOOL].includes(x.name))) expect(t.input_schema.required).toContain('interpretation');
  });

  it('the system prompt sends sheds and trusses to the brief in PRO', () => {
    expect(buildSystemPrompt('en', '3d', undefined, undefined, undefined, true)).toContain('call knowledge_brief');
    expect(buildSystemPrompt('en', '3d')).not.toContain('call knowledge_brief');
    expect(buildSystemPrompt('en', '3d')).toContain('use create_system');
  });

  it('read a brief and a system spec into their outcomes, and keep their calls in the history', () => {
    const brief = outcomeFromToolCall(KNOWLEDGE_BRIEF_TOOL, { kind: 'shed', span_m: 20, length_m: 30, interpretation: 'A shed.' }, undefined, true);
    expect(brief).toMatchObject({ kind: 'brief', brief: { kind: 'shed', spanM: 20, lengthM: 30 }, message: 'A shed.' });
    expect(outcomeFromToolCall(KNOWLEDGE_BRIEF_TOOL, { kind: 'shed', span_m: 20 }, undefined, false)).toBeNull();
    const system = outcomeFromToolCall(CREATE_SYSTEM_TOOL, { id: 'p', grid: { x: [{ name: 'A', at: 0 }, { name: 'B', at: 12 }], y: [{ name: '1', at: 0 }] }, levels: [{ name: 'roof', z: 6 }], systems: [{ id: 'T', kind: 'truss', from: 'A/1@roof', to: 'B/1@roof' }], interpretation: '' }, undefined, false);
    expect(system).toMatchObject({ kind: 'system', changeSummary: 'Systems: T (truss). Members on the grid: 0. Changes: 0.' });
    expect(isBuildingCall({ name: CREATE_SYSTEM_TOOL, input: {} })).toBe(true);
    expect(isBuildingCall({ name: KNOWLEDGE_BRIEF_TOOL, input: {} })).toBe(true);
  });
});

describe('create_building with predimension', () => {
  const input = (more: Record<string, unknown> = {}) => ({
    axes_x: [0, 6, 12], axes_y: [0, 5],
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], beams: [{ from: [0, 0], to: [1, 0] }, { from: [1, 0], to: [2, 0] }, { from: [0, 1], to: [1, 1] }, { from: [1, 1], to: [2, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }, { from: [2, 0], to: [2, 1] }], slabs: [[0, 0], [1, 0]] }, { name: 'P2', elevation: 6, same_as: 'P1' }],
    interpretation: '', ...more,
  });

  it('sizes columns, beams and slabs from the spans and storeys when asked, and keeps the fixed sizes otherwise', () => {
    const sized = outcomeFromToolCall('create_building', input({ predimension: true }), undefined, true);
    expect(sized?.kind === 'building' && 'axesX' in sized.spec && { column: sized.spec.column, beam: sized.spec.beam, slab: sized.spec.slabThickness }).toEqual({ column: { b: 0.2, h: 0.2 }, beam: { b: 0.2, h: 0.5 }, slab: 0.13 });
    const plain = outcomeFromToolCall('create_building', input(), undefined, true);
    expect(plain?.kind === 'building' && 'axesX' in plain.spec && plain.spec.beam).toEqual({ b: 0.2, h: 0.4 });
    expect((toolDefinitions('3d', false, true).find((t) => t.name === 'create_building')!.input_schema.properties as Record<string, unknown>).predimension).toBeTruthy();
  });
});
