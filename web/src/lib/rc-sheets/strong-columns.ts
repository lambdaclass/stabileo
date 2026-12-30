import { columnLeastMn } from '../engine/design/seismic/frame-checks';
import type { BeamRow } from './beam-row';
import type { ColumnRow } from './column-row';
import { columnJointSection, frameJoints, type JointContext } from './joints';

type Nodes = Parameters<typeof frameJoints>[2];
type AnyJoint = ReturnType<typeof frameJoints>['joints'][number];
type Joint = Exclude<AnyJoint, { missingColumns: number[] }>;
type Design = (minMn: ReadonlyMap<string, number>) => ColumnRow[];

const ROUNDS = 6, MARGIN = 1.01;

const ruled = (j: AnyJoint): j is Joint => !j.missingColumns && !j.strongColumn.roof && j.strongColumn.sumColumns > 1e-9;
const short = (joints: readonly Joint[]): number => joints.filter((j) => !j.strongColumn.ok).length;
const failing = (rows: readonly ColumnRow[]): ColumnRow[] => rows.filter((r) => !r.isAdopted && r.status === 'fail');

/**
 * The columns grown, joint by joint, until the strong-column rule holds (§18.7.3.2) with the beams'
 * bars framing in, as the joint check reads both: each column at a joint short of it is asked for its
 * share of what is missing, and those adopted are left as they are. The rule is of the joint's sum, so
 * a column that cannot take its share is then asked only for what the others there leave.
 */
export function strongColumns(columns: ColumnRow[], beams: BeamRow[], nodes: Nodes, c: JointContext, design: Design): ColumnRow[] {
  const minMn = new Map<string, number>();
  const leastMn = (r: ColumnRow): number | null => {
    const own = columnJointSection(r, c.fc(r), c.fy, c.cover(r));
    return own.axial ? columnLeastMn(own.section, c.fc(r), c.fy, own.axial) : null;
  };
  const jointsOf = (rows: ColumnRow[]) => {
    const { joints, columnId } = frameJoints(rows, beams, nodes, c);
    return { joints: joints.filter(ruled), columnId, byId: new Map([...columnId].map(([r, id]) => [id, r])) };
  };
  let rows = columns;
  for (let round = 0; round < ROUNDS; round++) {
    const { joints, byId } = jointsOf(rows);
    let grown = false;
    for (const { strongColumn: sc, columns: ids } of joints) {
      if (sc.ok) continue;
      for (const id of ids) {
        const r = byId.get(id), own = r && !r.isAdopted ? leastMn(r) : null;
        if (!r || own === null) continue;
        const want = own * (sc.required / sc.sumColumns) * MARGIN;
        if (want > (minMn.get(r.key) ?? 0) + 1e-3) { minMn.set(r.key, want); grown = true; }
      }
    }
    if (!grown) break;
    rows = design(minMn);
  }
  const stuck = failing(rows).filter((r) => minMn.has(r.key));
  if (!stuck.length) return rows;
  const { joints, columnId, byId } = jointsOf(rows), less = new Map(minMn);
  for (const r of stuck) {
    const id = columnId.get(r), mine = joints.filter((j) => id !== undefined && j.columns.includes(id));
    const left = mine.map((j) => j.strongColumn.required - j.columns.reduce((t, x) => t + (x === id ? 0 : leastMn(byId.get(x)!) ?? 0), 0));
    less.set(r.key, Math.min(minMn.get(r.key)!, Math.max(0, ...left) * MARGIN));
  }
  const next = design(less);
  return failing(next).length < failing(rows).length && short(jointsOf(next).joints) <= short(joints) ? next : design(minMn);
}
