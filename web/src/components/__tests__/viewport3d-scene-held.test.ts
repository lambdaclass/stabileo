import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = readFileSync(fileURLToPath(new URL('../Viewport3D.svelte', import.meta.url)), 'utf8');
const modelSync = /\b(syncNodes|syncElements|syncSupports|syncLoads|syncShells|syncLocalAxes|syncMemberOffsets|syncShellOffsets|syncLabels3D)\(/;

function effects(): Array<{ line: number; first: string; body: string }> {
  const lines = source.split('\n');
  const out: Array<{ line: number; first: string; body: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^(\s*)\$effect(\.pre)?\(\(\) => \{\s*$/.exec(lines[i]!);
    if (!open) continue;
    const close = `${open[1]}});`;
    let j = i + 1;
    while (j < lines.length && lines[j] !== close) j++;
    expect(j, `effect at line ${i + 1} closes`).toBeLessThan(lines.length);
    out.push({ line: i + 1, first: lines[i + 1]!.trim(), body: lines.slice(i + 1, j).join('\n') });
    i = j;
  }
  return out;
}

describe('the 3D view while a plate mesh is going in', () => {
  it('rebuilds nothing from the model in any effect until the run ends', () => {
    const rebuilding = effects().filter((e) => modelSync.test(e.body));
    expect(rebuilding.length).toBeGreaterThanOrEqual(13);
    expect(rebuilding.filter((e) => e.first !== 'if (sceneHeld()) return;').map((e) => e.line)).toEqual([]);
  });

  it('holds the scene only with plates unified and a run in progress', () => {
    expect(source).toContain('const sceneHeld = () => __PUBLIC_FEATURES__.proPlatesUnified && meshRunning();');
  });
});
