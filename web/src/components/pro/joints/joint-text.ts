import { t, tp } from '../../../lib/i18n';
import type { JointFinding } from '../../../lib/model/joints/find';

const cm = (m: number | undefined) => String(Math.max(1, Math.round((m ?? 0) * 100)));

/** What a joint is, in a sentence naming its members, wall, stair or slab. */
export function jointText(f: JointFinding): string {
  const [a = '', b = ''] = f.names;
  switch (f.kind) {
    case 'nodeOnBar': return tp('joints.text.nodeOnBar', { bar: a, n: f.count ?? 1 });
    case 'barsCross': return tp('joints.text.barsCross', { a, b });
    case 'freeEnd': return tp('joints.text.freeEnd', { a, b, gap: cm(f.gap) });
    case 'barToWall': return f.gap ? tp('joints.text.barToWall', { a, wall: b, gap: cm(f.gap) }) : tp('joints.text.barOnWall', { a, wall: b });
    case 'stairOnSlab': return tp('joints.text.stairOnSlab', { stair: a, slab: b });
  }
}

/** What fixing it does to the model. */
export function jointFixText(f: JointFinding): string {
  const [a = '', b = ''] = f.names;
  switch (f.kind) {
    case 'nodeOnBar': return tp('joints.fixText.nodeOnBar', { bar: a });
    case 'barsCross': return t('joints.fixText.barsCross');
    case 'freeEnd': return tp('joints.fixText.freeEnd', { b });
    case 'barToWall': return tp('joints.fixText.barToWall', { a, wall: b });
    case 'stairOnSlab': return t('joints.fixText.stairOnSlab');
  }
}

export function jointReason(key: string, f?: JointFinding): string {
  return tp(key, { wall: f?.names[1] ?? '' });
}
