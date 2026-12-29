import { describe, expect, it } from 'vitest';
import { floorPlanGuidance } from '../prompts';
import { buildSystemPrompt } from '../capabilities/build-model';

describe('floor plan guidance', () => {
  const g = floorPlanGuidance();

  it('lays out a grid of columns first and runs the beams from column to column, not under every wall', () => {
    expect(g).toMatch(/grid of columns, then beams from column to column/);
    expect(g).toMatch(/do not follow every wall/);
    expect(g).not.toMatch(/under the walls of the floor above/);
    expect(g).not.toMatch(/along the main walls' axes and every slab edge/);
  });

  it('takes about 6 m as a reference span and weighs alternatives before adding columns', () => {
    expect(g).toMatch(/about 6 m between columns is a good reference, not a hard limit/);
    for (const option of ['shift a grid line', 'deeper', 'secondary beam', "turn the slab's span", 'flat slab']) expect(g).toContain(option);
    expect(g).not.toMatch(/add an intermediate axis where a span would exceed/);
  });

  it('treats transfers as the exception and slabs as rectangular panels, never narrow strips', () => {
    expect(g).toMatch(/Transfers .* are the exception, never the rule/);
    expect(g).toMatch(/Never a row of narrow slabs/);
    expect(g).not.toMatch(/one per room/);
    expect(g).not.toMatch(/stands on a column, a beam or a wall below it/);
  });

  it('models the stair, a lift only when drawn, and closes the roof over the stair and the lift overrun', () => {
    expect(g).toMatch(/Model the stair/);
    expect(g).toMatch(/lift only when the plan draws one/);
    expect(g).toMatch(/plan shows no lift/);
    expect(g).toMatch(/roof is closed/);
    expect(g).toMatch(/overrun rises above the roof and is closed by its own slab/);
    expect(g).not.toMatch(/Lift shafts and stair cores as concrete walls/);
  });

  it('puts concrete walls only where the architecture gives them a place; otherwise the frames are the bracing', () => {
    expect(g).toMatch(/Concrete walls \(tabiques\) only where the architecture gives them a clear place/);
    expect(g).toMatch(/the frames take the lateral load/);
  });

  it('reaches the PRO 3D system prompt only', () => {
    expect(buildSystemPrompt('en', '3d', undefined, undefined, undefined, true)).toContain('grid of columns, then beams from column to column');
    expect(buildSystemPrompt('en', '3d')).not.toContain('grid of columns');
  });
});
