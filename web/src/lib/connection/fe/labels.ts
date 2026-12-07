/**
 * How the parts and checks of a joint's finite element model read on screen: a member's wall, a
 * plate of the connection, a weld between two of them, a bolt's bearing on a plate, and each
 * check's demand and capacity in the unit it is shown in.
 */
import type { FeCheck, FeCheckKind } from './types';

const WALLS = new Set(['web', 'topFlange', 'bottomFlange', 'leftWeb', 'rightWeb', 'leg', 'foot', 'plate']);
const PLATES = new Set(['endPlate', 'tab', 'basePlate', 'stiffener', 'coverTop', 'coverBottom', 'webPlate', 'gusset']);

type Translate = (key: string) => string;

function memberLabel(id: string, t: Translate): string {
  const member = /^m(\d+)$/.exec(id);
  return member ? `${t('jointFe.member')} ${member[1]}` : id;
}

export function partLabel(id: string, t: Translate): string {
  const seam = id.split('>');
  if (seam.length === 2) return `${partLabel(seam[0]!, t)} → ${partLabel(seam[1]!, t)}`;
  const bearing = id.split('@');
  if (bearing.length === 2) return `${bearing[0]} · ${partLabel(bearing[1]!, t)}`;
  const [part, wall] = id.split('/');
  if (wall !== undefined) return `${memberLabel(part!, t)} · ${WALLS.has(wall) ? t(`jointFe.wall.${wall}`) : wall}`;
  const numbered = /^([A-Za-z]+?)(\d+)$/.exec(id);
  if (numbered && PLATES.has(numbered[1]!)) return `${t(`jointFe.part.${numbered[1]}`)} ${numbered[2]}`;
  return PLATES.has(id) ? t(`jointFe.part.${id}`) : memberLabel(id, t);
}

const SHOWN: Record<FeCheckKind, { factor: number; unit: string }> = {
  plateStrain: { factor: 100, unit: '%' },
  weldStrain: { factor: 100, unit: '%' },
  weldStress: { factor: 1e-3, unit: 'MPa' },
  boltTension: { factor: 1, unit: 'kN' },
  boltShear: { factor: 1, unit: 'kN' },
  boltTensionWithShear: { factor: 1, unit: 'kN' },
  bearing: { factor: 1, unit: 'kN' },
};

/** A check's demand and capacity in the unit it is shown in. */
export function checkShown(check: FeCheck): { demand: number; capacity: number; unit: string } {
  const { factor, unit } = SHOWN[check.kind];
  return { demand: check.demand * factor, capacity: check.capacity * factor, unit };
}

/** The checks that decide, from the most used down, then the levels only reported; the first `limit` of them. */
export function rankedChecks(checks: readonly FeCheck[], limit = Infinity): FeCheck[] {
  return [...checks].sort((a, b) => Number(b.decides) - Number(a.decides) || b.ratio - a.ratio).slice(0, limit);
}
