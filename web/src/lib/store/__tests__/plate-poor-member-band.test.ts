/**
 * A strip of cells along a member, no wider than half its section, is in the member's band: its
 * proportions are the member's, and the poor-mesh warning leaves it out. Any other sliver is named.
 */
import { describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { platesFromShells } from '../plates-from-shells';
import { physicalPlates } from '../physical-plates';
import { plateDiagnostics } from '../plate-diagnostics';
import { t } from '../../i18n';

function panel(xs: number[], beamAt: number | null): void {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  const bottom = xs.map((x) => modelStore.addNode(x, 0, 3)), top = xs.map((x) => modelStore.addNode(x, 1, 3));
  const keys = xs.slice(1).map((_, i) => `q${modelStore.addQuad([bottom[i]!, bottom[i + 1]!, top[i + 1]!, top[i]!], 1, 0.15)}`);
  if (beamAt !== null) {
    const k = xs.indexOf(beamAt);
    const beam = modelStore.addElement(bottom[k]!, top[k]!, 'frame');
    const sec = modelStore.addSection({ name: 'Viga 20×40', shape: 'rect', a: 0.08, iy: 0.001, iz: 0.0003, j: 0.0005, b: 0.2, h: 0.4 });
    modelStore.updateElementSection(beam, sec);
  }
  platesFromShells(keys, { size: 1 });
}

const poor = () => plateDiagnostics(t).filter((d) => d.code === 'PLATE_MESH_POOR');

describe('the poor-mesh warning', () => {
  it('leaves out a strip along a beam no wider than half the beam', () => {
    panel([0, 0.1, 1, 2], 0);
    expect(physicalPlates()[0]!.surface.meshed?.quality?.poor).toBe(1);
    expect(poor()).toEqual([]);
  });

  it('names a sliver in the middle of the slab, along no member', () => {
    panel([0, 1, 1.1, 2], null);
    expect(poor()).toHaveLength(1);
  });
});
