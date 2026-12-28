/** What the assistant is offered: the beta's tools exactly, each described and with a schema a client accepts, and answers of bounded size. */
import { describe, it, expect } from 'vitest';
import { mcpTools, MCP_INSTRUCTIONS } from '../registry';
import { knowledgePrompts, knowledgeResources } from '../knowledge';
import { readdirSync, readFileSync } from 'node:fs';
import { toolCatalogue } from '../catalog';
import { SERVER_VERSION } from '../tool';
import { session } from './helpers';

export const BETA_TOOLS = [
  'generate_structure', 'create_model', 'edit_model', 'set_project_rules', 'set_combinations', 'get_model', 'list_models', 'select_model', 'copy_model', 'delete_model', 'undo', 'compare_models', 'find_sections',
  'solve', 'member_results', 'node_results', 'modal', 'buckling', 'pdelta', 'check_model', 'parametric_sweep',
  'edit_plates', 'plate_results',
  'verify_result', 'export_bundle', 'replay_bundle', 'report', 'figure',
  'open_in_stabileo', 'export_model', 'import_model', 'compare_results', 'list_files', 'explain_stiffness_method',
];

describe('the tools offered', () => {
  it('are the ones the published catalogue lists, word for word', () => {
    expect(readFileSync(new URL('../../../../mcp/docs/TOOLS.md', import.meta.url), 'utf8')).toBe(toolCatalogue());
  });

  it.each(['PRIVATE-BETA', 'BETA-PRIVADA'])('%s names the extension file of this version in the steps to install it', (guide) => {
    const files = readFileSync(new URL(`../../../../mcp/docs/${guide}.md`, import.meta.url), 'utf8').split(/## (?:What changes from|Qué cambia respecto)/)[0]!.match(/stabileo-mcp-[\w.-]+\.mcpb/g)!;
    expect(files.length).toBeGreaterThan(1);
    expect(new Set(files)).toEqual(new Set([`stabileo-mcp-${SERVER_VERSION}.mcpb`]));
  });

  it('are named with fields they have, wherever a refusal says how to go on', () => {
    const dir = new URL('../', import.meta.url), tools = new Map(mcpTools().map((t) => [t.name, t.inputSchema.properties as Record<string, unknown>]));
    const said = readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/\b([a-z]+(?:_[a-z]+)+) with ([a-z]+(?:_[a-z]+)*)\b/g)]);
    const wrong = said.filter(([, tool, field]) => tools.has(tool!) && field !== 'the' && !(field! in tools.get(tool!)!)).map(([text]) => text);
    expect(said.filter(([, tool]) => tools.has(tool!)).length).toBeGreaterThan(3);
    expect(wrong).toEqual([]);
  });

  it('are the beta\'s, and none of the ones kept out of it', () => {
    const names = mcpTools().filter((t) => !t.appOnly).map((t) => t.name);
    expect([...names].sort()).toEqual([...BETA_TOOLS].sort());
    expect(new Set(names).size).toBe(names.length);
    expect(names.some((n) => /live|design|size|cirsoc|saf|staad|dxf|opensees|wind|seism/i.test(n))).toBe(false);
  });

  it('each has a title, a description that fits, and an object schema whose required fields exist', () => {
    for (const t of mcpTools()) {
      expect(t.title.length, t.name).toBeGreaterThan(3);
      expect(t.description.length, t.name).toBeGreaterThan(40);
      expect(t.description.length, t.name).toBeLessThan(2400);
      expect(t.inputSchema.type, t.name).toBe('object');
      const props = (t.inputSchema.properties ?? {}) as Record<string, unknown>;
      for (const r of (t.inputSchema.required as string[] | undefined) ?? []) expect(props, `${t.name}.${r}`).toHaveProperty(r);
      expect(JSON.stringify(t.inputSchema).length, t.name).toBeLessThan(10_000);
    }
  });

  it('the whole catalogue costs an assistant no more than about 13,500 tokens of context', () => {
    expect(mcpTools().reduce((n, t) => n + t.description.length + JSON.stringify(t.inputSchema).length, 0)).toBeLessThan(54_000);
  });

  it('only tools that change nothing say they are read-only, and the ones that change the model do not', () => {
    const ro = new Set(mcpTools().filter((t) => t.annotations?.readOnlyHint).map((t) => t.name));
    for (const name of ['create_model', 'edit_model', 'set_combinations', 'generate_structure', 'delete_model', 'undo', 'export_model', 'export_bundle', 'report', 'replay_bundle', 'import_model']) expect(ro.has(name), name).toBe(false);
  });

  it('the instructions say how long a session lasts, how to keep a model before it ends, and what a crash leaves', () => {
    expect(MCP_INSTRUCTIONS).toMatch(/models last only while this server runs/);
    expect(MCP_INSTRUCTIONS).toMatch(/restarted, updated or removed, they are gone/);
    expect(MCP_INSTRUCTIONS).toMatch(/export_model \(format ded\)/);
    expect(MCP_INSTRUCTIONS).toMatch(/comes back on its own with what was confirmed/);
    expect(MCP_INSTRUCTIONS).toMatch(/nothing comes back in the next session and its state folder may stay/);
  });

  it('the instructions, guides and prompts name only tools that exist', () => {
    const names = new Set(mcpTools().map((t) => t.name));
    const texts = [MCP_INSTRUCTIONS, ...knowledgeResources().map((r) => r.read()), ...knowledgePrompts().map((p) => p.text({ span: '24 m', length: '60 m', model: 'm1', reported: 'x', structure: 'y' }))];
    for (const text of texts) {
      for (const m of text.matchAll(/\b([a-z]+(?:_[a-z]+)+)\b/g)) {
        const word = m[1]!;
        if (/^(self_weight|mass_from_cases|first_global_mode|load_cases|dof|reactions_sum_kn|displacement_bound_m|not_certified|not_computed|every_checked_result_certified|stabileo_code|buckling_combination|include_link|from_section|add_[a-z_]+|set_[a-z_]+|remove_[a-z_]+|move_nodes|largest_[a-z_]+|eigen_divisions_per_member|reactions_sum_kn)$/i.test(word)) continue;
        if (/^(create|generate|edit|get|list|select|copy|delete|compare|find|member|node|check|parametric|verify|export|replay|open|import|explain)_/.test(word)) expect(names.has(word), `${word} in ${text.slice(0, 60)}`).toBe(true);
      }
    }
  });
});

describe('answers stay small on large models', () => {
  it('a shed of some 850 members answers solve, modal and get_model in a bounded size and time, and reads its parts a page at a time', { timeout: 120_000 }, async () => {
    const { call } = session();
    const g = await call('generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 8, clearHeightM: 7 } });
    expect(g.summary.members).toBeGreaterThan(800);
    await call('edit_model', { add_member_loads: [{ section: g.roles.purlin.section, qz: -0.6, case: 'D' }] });
    await call('set_combinations', { combinations: [{ name: 'U', factors: { D: 1.4 } }] });
    let t = Date.now();
    const solved = await call('solve');
    expect(Date.now() - t).toBeLessThan(30_000);
    expect(JSON.stringify({ ...solved, view: undefined }).length).toBeLessThan(20_000);
    t = Date.now();
    const modal = await call('modal', { modes: 6 });
    expect(Date.now() - t).toBeLessThan(30_000);
    expect(JSON.stringify({ ...modal, view: undefined }).length).toBeLessThan(20_000);
    const summary = await call('get_model');
    expect(JSON.stringify({ ...summary, view: undefined }).length).toBeLessThan(10_000);
    const page = await call('get_model', { part: 'members', offset: 200 });
    expect(page.entries.length).toBe(200);
    expect(page.next_offset).toBe(400);
    expect(page.total).toBe(g.summary.members);
  });
});
