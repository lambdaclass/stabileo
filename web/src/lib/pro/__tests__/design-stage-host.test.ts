import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appCommands } from '../../ai/app-control';
import { designStageOffered } from '../../features';
import { historyStore, modelStore, uiStore } from '../../store';
import { deskUi } from '../../store/design-desk-ui.svelte';
import { enableDesignForLink, noteDesignHeldIfOff } from '../../store/design-presence';
import { openDeskAt } from '../design-navigation';
import { openProTabFromQuery } from '../pro-tab-link';
import { buildProStages } from '../stages';

const at = (hostname: string) => vi.stubGlobal('location', { hostname });
const stages = () => buildProStages({
  solved: true, canSolve: true, canReport: true, onSolve: () => {}, onReport: () => {},
  onRebar3D: () => {}, canRebar3D: () => true, rebar3DMissingSteps: () => [],
}).map((s) => s.id);
const aiIds = () => appCommands().map((c) => c.id);

describe('the Design stage is offered on staging and never on stabileo.com', () => {
  beforeEach(() => {
    uiStore.analysisMode = 'pro';
    uiStore.designInPro = false;
    deskUi.open = false;
    uiStore.proActiveTab = 'nodes';
    modelStore.clear(); historyStore.clear();
  });
  afterEach(() => { vi.unstubAllGlobals(); uiStore.designInPro = false; });

  it.each([
    ['stabileo.com', false], ['www.stabileo.com', false], ['tauri.localhost', false], ['staging.stabileo.com.example.org', false],
    ['staging.stabileo.com', true], ['localhost', true], ['127.0.0.1', true],
  ])('%s: %s', (host, offered) => {
    at(host);
    expect(designStageOffered()).toBe(offered);
  });

  it('on stabileo.com nothing turns it on: the setting, a link\'s answer, the desk or the assistant', () => {
    at('stabileo.com');
    uiStore.designInPro = true;
    expect(uiStore.designInPro).toBe(false);
    enableDesignForLink();
    expect(uiStore.designInPro).toBe(false);
    openDeskAt('plan');
    expect(deskUi.open).toBe(false);
    expect(stages()).toEqual(['model', 'analyse']);
    const ids = aiIds();
    expect(ids).toContain('check_steel');
    expect(ids).toContain('rcSheets');
    expect(ids).toContain('design_concrete');
    for (const id of ['design', 'detailing', 'rebar3d', 'connections']) expect(ids).not.toContain(id);
  });

  it('on staging the setting and the assistant still reach it', () => {
    at('staging.stabileo.com');
    uiStore.designInPro = true;
    expect(uiStore.designInPro).toBe(true);
    expect(stages()).toContain('design');
    expect(aiIds()).toEqual(expect.arrayContaining(['design_concrete', 'design', 'detailing', 'connections']));
  });

  it.each([['design', 'rcSheets'], ['desk', 'rcSheets'], ['steel', 'steelSheets'], ['connections', 'steelSheets']])(
    'on stabileo.com a link to %s opens %s, asking nothing', (tab, sheets) => {
      at('stabileo.com');
      const before = uiStore.toasts.length;
      openProTabFromQuery(new URLSearchParams(`proTab=${tab}`));
      expect(uiStore.proActiveTab).toBe(sheets);
      expect(uiStore.toasts.length).toBe(before);
    });

  it('a project with the module\'s reinforcement is told it is kept, with nothing to turn on', () => {
    at('stabileo.com');
    modelStore.model.name = 'designed before';
    const e = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(5, 0, 0));
    modelStore.updateElement(e, { reinforcement: { kind: 'beam' } } as never);
    noteDesignHeldIfOff('pro');
    const said = uiStore.toasts.at(-1)!;
    expect(said.actionId).toBeUndefined();
    expect(said.message).toMatch(/no longer offered|ya no se ofrece/);
    expect((modelStore.elements.get(e) as { reinforcement?: unknown }).reinforcement).toBeTruthy();
  });
});

it('a browser that had it on starts with it off on stabileo.com, and on again on staging', async () => {
  vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'stabileo-design-in-pro' ? '1' : null), setItem: () => {}, removeItem: () => {} });
  for (const [host, on] of [['stabileo.com', false], ['staging.stabileo.com', true]] as const) {
    at(host);
    vi.resetModules();
    const { uiStore: fresh } = await import('../../store/ui.svelte');
    expect(fresh.designInPro, host).toBe(on);
  }
  vi.unstubAllGlobals();
});
