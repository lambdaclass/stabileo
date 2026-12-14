import { EngineMessageError, msg } from '../codes/message';
import type { WallReinforcement } from '../design-contract/reinforcement';

function governingBars(bars: WallReinforcement) {
  const opening = bars.openings && bars.openings.count > 0 ? bars.openings.diameter : 0;
  const boundary = bars.boundary && bars.boundary.count > 0 ? bars.boundary.diameter : 0;
  return { vertical: Math.max(bars.vertical.diameter, boundary, opening), horizontal: Math.max(bars.horizontal.diameter, opening) };
}

/** Whether the crossing bars of every curtain fit between the covers. */
export function wallCurtainFits(thickness: number, cover: number, bars: WallReinforcement): boolean {
  const { vertical, horizontal } = governingBars(bars);
  const room = thickness * 1000 - 2 * (cover * 1000);
  return cover >= 0 && Number.isFinite(room) && bars.vertical.diameter > 0 && bars.horizontal.diameter > 0
    && (bars.curtains === 1 || bars.curtains === 2) && room >= bars.curtains * (vertical + horizontal);
}

/** `a` with one mesh's bar grown to `diameter`, or `a` as it was when the grown bar would not fit between the covers. */
export function grownWallMesh<T extends WallReinforcement>(thickness: number, cover: number, a: T, mesh: 'vertical' | 'horizontal', diameter: number): T {
  const grown = { ...a, [mesh]: { ...a[mesh], diameter } };
  return wallCurtainFits(thickness, cover, grown) ? grown : a;
}

export function wallCurtainLayout(thickness: number, cover: number, bars: WallReinforcement) {
  if (!wallCurtainFits(thickness, cover, bars)) throw new EngineMessageError(msg('wall.curtainCover'));
  const { vertical, horizontal } = governingBars(bars);
  const outer = thickness / 2 - cover - horizontal / 2000;
  const preferred = (bars.vertical.diameter + horizontal) / 2000;
  const minimum = -outer + vertical / 1000;
  const single = Math.min(outer, Math.max(minimum, preferred));
  const horizontalCentres = bars.curtains === 2 ? [-outer, outer] : [single];
  const verticalAt = (diameter: number) => horizontalCentres.map((y, i) =>
    y + (bars.curtains === 2 && i === 0 ? 1 : -1) * (diameter + horizontal) / 2000);
  const fromFace = bars.curtains === 2 ? [cover + horizontal / 2000, thickness - cover - horizontal / 2000] : [thickness / 2 + single];
  return { vertical: verticalAt(bars.vertical.diameter), horizontal: horizontalCentres, fromFace, verticalAt };
}

export function wallStripDepth(thickness: number, centres: number[]): number {
  return thickness / 2 + Math.min(Math.max(...centres), -Math.min(...centres));
}
