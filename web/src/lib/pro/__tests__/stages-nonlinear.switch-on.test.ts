import { describe, expect, it } from 'vitest';
import { PRO_TAB_STAGE, buildProStages } from '../stages';

const ctx = { solved: false, canSolve: false, canReport: false, onSolve: () => {}, onReport: () => {}, onRebar3D: () => {}, canRebar3D: () => false, rebar3DMissingSteps: () => [], design: false };

describe('the nonlinear studies in the Analyse stage', () => {
  it('are a menu at the right of the stage, opening the ground studies in the panel', () => {
    const analyse = buildProStages(ctx).find((s) => s.id === 'analyse')!;
    const last = analyse.groups[analyse.groups.length - 1]!;
    expect(last.id).toBe('nonlinear');
    expect(last.menu).toBe(true);
    const ground = last.cmds.find((c) => c.id === 'groundFe')!;
    expect(ground.tab).toBe('groundFe');
    expect(PRO_TAB_STAGE.groundFe).toBe('analyse');
  });

  it('do not depend on the design stage being offered', () => {
    expect(buildProStages(ctx).some((s) => s.id === 'design')).toBe(false);
    expect(buildProStages(ctx).flatMap((s) => s.groups).some((g) => g.id === 'nonlinear')).toBe(true);
  });
});
