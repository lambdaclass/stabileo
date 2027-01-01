import type { session } from './helpers';
import { STEEL } from './helpers';

/** A STAAD.Pro file that states its own self-weight. */
export const WEIGHED = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3
DEFINE MATERIAL START
ISOTROPIC STEEL
E 2.05e+08
POISSON 0.3
DENSITY 76.8195
END DEFINE MATERIAL
MEMBER PROPERTY AMERICAN
1 TO 3 PRIS YD 0.3 ZD 0.3
CONSTANTS
MATERIAL STEEL ALL
MEMBER RELEASE
2 BOTH MX MY MZ
SUPPORTS
1 4 FIXED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
2 UNI GY -5
PERFORM ANALYSIS
FINISH
`;

const frame = {
  name: 'Portal',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 0 }, { id: 5, x: 0, y: 5, z: 4 }, { id: 6, x: 0, y: 5, z: 0 }],
  materials: [STEEL],
  sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 300' }],
  elements: [
    { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 2, end_j: 'pinned' },
    { id: 3, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1 }, { id: 4, type: 'frame', nodeI: 2, nodeJ: 5, materialId: 1, sectionId: 2 },
    { id: 5, type: 'frame', nodeI: 6, nodeJ: 5, materialId: 1, sectionId: 1, roll_deg: 90 },
  ],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }, { nodeId: 6, type: 'fixed3d' }],
  load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'W' }],
  combinations: [{ name: 'ULS', factors: { 1: 1.2, 2: 1.6, 3: 0.5 } }],
};
const loads = {
  add_member_loads: [{ members: [2], qz: -12, case: 2 }, { members: [4], qz: -8, case: 2 }, { members: [1], qx: 3, case: 3, frame: 'global' }],
  add_nodal_loads: [{ node: 3, fy: 9, mz: 4, case: 3 }],
};

/** A space portal with every kind of load, in the session's current model. */
export async function built(s: ReturnType<typeof session>) {
  await s.call('create_model', frame);
  await s.call('edit_model', loads);
}
