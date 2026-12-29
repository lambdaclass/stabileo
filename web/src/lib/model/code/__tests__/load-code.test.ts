import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import '../../../store/index';
import { loadsToCode } from '../load-code';
import { addLoadsFromCode } from '../../../store/load-ops';

describe('loads as model code', () => {
  let member = 0;
  beforeEach(() => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    member = modelStore.addElement(a, b, 'frame');
    modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0);
  });

  it('copies only load lines, and pastes them back as new loads of the same model', () => {
    const before = modelStore.loads.length;
    const code = loadsToCode(modelStore.snapshot(), new Set(modelStore.loads.map((l) => l.data.id)));
    expect(code.split('\n').every((l) => /^(frame|load) /.test(l))).toBe(true);
    const r = addLoadsFromCode(code);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(modelStore.loads).toHaveLength(before * 2);
    const [orig, copy] = [modelStore.loads[0]!, modelStore.loads.at(-1)!];
    expect(copy.data.id).not.toBe(orig.data.id);
    expect({ ...copy.data, id: 0 }).toEqual({ ...orig.data, id: 0 });
  });

  it('adds a line written by hand on a member of the model', () => {
    const r = addLoadsFromCode(`load distributed3d 99 elementId=${member} qYI=0 qYJ=0 qZI=-5 qZJ=-5 caseId=1`);
    expect(r.ok).toBe(true);
    expect(modelStore.loads.at(-1)).toMatchObject({ type: 'distributed3d', data: { elementId: member, qZI: -5 } });
  });

  it('refuses, with the line, a node the model does not have, a case it does not have, or anything but loads', () => {
    const n = modelStore.loads.length;
    for (const [text, line, message] of [
      ['# mine\nload nodal3d 1 nodeId=999 fx=1 fy=0 fz=0 mx=0 my=0 mz=0', 2, /node 999/],
      ['load nodal3d 1 nodeId=1 fx=1 fy=0 fz=0 mx=0 my=0 mz=0 caseId=77', 1, /case 77/],
      ['node 9 0 0 0', 1, /only load lines/],
    ] as const) {
      const r = addLoadsFromCode(text);
      if (r.ok) throw new Error(`accepted: ${text}`);
      expect(r.errors[0]).toMatchObject({ line, message: expect.stringMatching(message) });
    }
    expect(modelStore.loads).toHaveLength(n);
    const both = addLoadsFromCode('load nodal3d 1 nodeId=999 fx=1 fy=0 fz=0 mx=0 my=0 mz=0\nnode 5 0 0 0');
    expect(both.ok ? [] : both.errors.map((e) => e.line)).toEqual([1, 2]);
  });
});
