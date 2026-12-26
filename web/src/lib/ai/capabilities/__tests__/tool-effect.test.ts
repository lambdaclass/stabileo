import { describe, expect, it } from 'vitest';
import '../../../store/index';
import { commandDocs } from '../../app-control';
import { uiStore } from '../../../store/ui.svelte';
import { editToolCatalog, generatorCatalog, toolDefinitions } from '../registry';
import { refuseReplacing, toolEffect, toolsFor } from '../tool-effect';
import { CHOOSE_SCOPE_TOOL, parseScope, scopeAnswerPrompt } from '../choose-scope';

const everyTool = (mode: '2d' | '3d', pro: boolean) => {
  uiStore.analysisMode = pro ? 'pro' : mode;
  return toolDefinitions(mode, true, pro, undefined, commandDocs());
};

describe('what each tool does to the model on the canvas', () => {
  it.each([['2d', false], ['3d', false], ['3d', true]] as const)('in %s (PRO: %s) every tool says whether it keeps it', (mode, pro) => {
    const by = Map.groupBy(everyTool(mode, pro).map((t) => t.name), toolEffect);
    expect(by.get('none')!.sort()).toEqual(['ask_before_building', 'use_app']);
    for (const name of by.get('edits')!) expect(name).toMatch(/^(add_|change_|set_all_|delete_|edit_model$|create_system$)/);
    for (const name of by.get('replaces')!) expect(name).toMatch(/^(create_|compare_shed_options$|knowledge_brief$)/);
    expect(by.get('edits')).toEqual(expect.arrayContaining(['edit_model', ...editToolCatalog().map((g) => g.action).filter((n) => everyTool(mode, pro).some((t) => t.name === n))]));
  });

  it('no generator is taken for a change', () => {
    for (const g of generatorCatalog()) expect(toolEffect(g.action)).toBe('replaces');
  });
});

describe('the tools a request is given', () => {
  const all = everyTool('3d', true);
  it('Modify: everything that changes the model or runs the app, and nothing that builds another', () => {
    const names = toolsFor(all, 'modify', false).map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['edit_model', 'use_app', 'create_system', 'ask_before_building']));
    expect(names.filter((n) => toolEffect(n) === 'replaces')).toEqual([]);
    expect(names).not.toContain(CHOOSE_SCOPE_TOOL);
  });
  it('Auto may ask which way to take a change; the modes that already say it never do', () => {
    expect(toolsFor(all, undefined, true).map((t) => t.name)).toEqual([...all.map((t) => t.name), CHOOSE_SCOPE_TOOL]);
    expect(toolsFor(all, undefined, false)).toEqual(all);
    for (const intent of ['build', 'modify'] as const) expect(toolsFor(all, intent, true).map((t) => t.name)).not.toContain(CHOOSE_SCOPE_TOOL);
    expect(toolsFor(all, 'ask', true)).toEqual([]);
  });
  it('a tool that builds another model is refused on arrival with what to use instead', () => {
    expect(() => refuseReplacing('create_shed')).toThrow(/create_shed would put a whole new model.*edit_model/);
    for (const t of toolsFor(all, 'modify', false)) expect(() => refuseReplacing(t.name)).not.toThrow();
  });
});

describe('the two ways to take a change', () => {
  const said = { modify: 'Swap the 12 latticed columns', keep: 'roof and loads', rebuild: 'A new shed on concrete columns', recommended: 'rebuild' };
  it('are read, with changing as the default recommendation', () => {
    expect(parseScope(said)).toEqual(said);
    expect(parseScope({ ...said, recommended: 'whatever' }).recommended).toBe('modify');
    expect(parseScope({ modify: ' a \n b ', rebuild: 'c' })).toEqual({ modify: 'a b', keep: '', rebuild: 'c', recommended: 'modify' });
  });
  it('have a middle one when the change reaches other elements, and it is the one recommended', () => {
    const crane = { modify: 'Add the runway beams', affected: 'the 10 columns', adapt: 'Runway beams on latticed columns', keep: 'the roof', rebuild: 'A new shed', recommended: 'modify' };
    expect(parseScope(crane)).toEqual({ ...crane, recommended: 'adapt' });
    expect(parseScope({ ...crane, recommended: undefined }).recommended).toBe('adapt');
    expect(parseScope({ ...crane, recommended: 'rebuild' }).recommended).toBe('rebuild');
    for (const half of [{ adapt: '' }, { affected: undefined }, { adapt: ' ', affected: '' }]) {
      const s = parseScope({ ...crane, ...half, recommended: 'adapt' });
      expect(s).not.toHaveProperty('adapt');
      expect(s).not.toHaveProperty('affected');
      expect(s.recommended).toBe('modify');
    }
    const spec = parseScope(crane);
    expect(scopeAnswerPrompt('add a crane', spec, 'adapt')).toMatch(/only the elements it affects adapted: Runway beams on latticed.*adapt: the 10 columns.*the roof.*Everything else stays/);
    expect(scopeAnswerPrompt('add a crane', spec, 'modify')).toMatch(/this would affect the 10 columns.*do not adapt them/);
  });
  it('need both to be a choice', () => {
    for (const bad of [null, {}, { modify: 'a' }, { rebuild: 'b' }, { modify: '', rebuild: 'b' }]) expect(() => parseScope(bad)).toThrow(/needs modify and rebuild/);
  });
  it('what was chosen goes back with the request, and is not asked again', () => {
    const spec = parseScope(said);
    expect(scopeAnswerPrompt('concrete columns please', spec, 'modify')).toMatch(/^concrete columns please\n\nThe person chose to change only.*12 latticed columns.*roof and loads[\s\S]*do not ask which way again/);
    expect(scopeAnswerPrompt('concrete columns please', spec, 'rebuild')).toMatch(/build the model again from scratch.*A new shed/);
  });
});
