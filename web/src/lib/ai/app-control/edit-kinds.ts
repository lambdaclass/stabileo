import { t } from '../../i18n';
import { norm, type Vec3 } from '../../model/edit/affine';
import type { SupportTransformRefusal } from '../../model/edit/support-transform-refusal';
import { modelStore } from '../../store';
import { type Kind, list, num } from '../capabilities/changes/kinds';
import { AiActionError } from '../capabilities/limits';
import type { CommandEnd } from './types';
import { membersWhere } from './where';

const point = list(num(), { exact: 3 }) as unknown as Kind<Vec3>;
export const vector = (doc: string): Kind<Vec3> => ({ doc: `[x, y, z], ${doc}`, read: point.read });
const AXES: Readonly<Record<string, Vec3>> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
export const axis = (doc: string): Kind<Vec3> => ({
  doc: `"x", "y", "z" or a vector: ${doc}`,
  read: (v, at) => {
    const u = typeof v === 'string' && Object.hasOwn(AXES, v.toLowerCase()) ? AXES[v.toLowerCase()]! : point.read(v, at);
    if (!(norm(u) > 1e-9)) throw new AiActionError(`${at} has no direction`);
    return u;
  },
});

export const refusedBy = (r: SupportTransformRefusal): CommandEnd => ({ ok: false, error: t(`edit.refused.${r}`) });
export const nothing = (): CommandEnd => ({ ok: false, error: t('ai.app.nothingThere') });
/** The members where picks, or all of them without it. */
export const scope = (where: unknown): number[] => (where === undefined ? [...modelStore.elements.keys()] : membersWhere(where));
