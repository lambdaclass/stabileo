import type { BeamDemand } from './beam-row';

/**
 * Where along a span torsion asks the longitudinal steel its peak was designed for. `none`, the
 * torsion the code neglects, kN·m, with the shear `v`, kN, where it screens the two together;
 * `full`, the torsion that works all of that steel; without it, any that is not neglected does.
 * `beside`, where the code weighs the torque against the moment instead of giving it bars of the
 * faces: it counts on all of the side bars' yield, and leaves the faces less moment.
 */
export interface TwistAlong { none: number; v?: number; full?: number; beside?: true }

/** How much of the span's torsion steel the section `x` m along it asks, 0 to 1: the most any section within `run` m of it does, since the bars go on that far past where the analysis stops asking them. */
export function twistShare(env: BeamDemand['env'], twist: TwistAlong | undefined, x: number, run: number): number {
  if (!twist || !env?.length || env.some((e) => e.t === undefined)) return 1;
  const near = env.filter((e) => Math.abs(e.x - x) <= run + 1e-9);
  if (!near.length) return 1;
  return Math.max(...near.map((e) => {
    const t = Math.abs(e.t!), neglected = twist.v === undefined ? t <= twist.none + 1e-9 : t / twist.none + Math.abs(e.v) / twist.v <= 1 + 1e-9;
    if (neglected || t <= 1e-9) return 0;
    return twist.full === undefined ? 1 : Math.min(1, t / twist.full);
  }));
}
