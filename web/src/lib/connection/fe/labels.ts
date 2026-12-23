/**
 * How the parts and checks of a joint's finite element model read on screen: a member's wall, a
 * plate of the connection, a weld between two of them, a bolt's bearing on a plate, and each
 * check's demand and capacity in the unit it is shown in.
 */
import type { FeCheck, FeCheckKind } from './types';

const WALLS = new Set(['web', 'topFlange', 'bottomFlange', 'leftWeb', 'rightWeb', 'leg', 'foot', 'plate']);
const PLATES = new Set(['concrete', 'anchors', 'seat', 'endPlate', 'tab', 'basePlate', 'stiffener', 'coverTop', 'coverBottom', 'webPlate', 'gusset', 'cleat', 'cleatB', 'haunchWeb', 'haunchFlange', 'rib']);

type Translate = (key: string) => string;

/** The name a joint gives its member `id`; the generic «member 3» when it gives none. */
export type MemberName = (id: number) => string | undefined;

function memberLabel(id: string, t: Translate, name?: MemberName): string {
  const member = /^m(\d+)$/.exec(id);
  return member ? name?.(Number(member[1])) ?? `${t('jointFe.member')} ${member[1]}` : id;
}

export function partLabel(id: string, t: Translate, name?: MemberName): string {
  const seam = id.split('#')[0]!.split('>');
  if (seam.length === 2) return `${partLabel(seam[0]!, t, name)} → ${partLabel(seam[1]!, t, name)}`;
  const bearing = id.split('@');
  if (bearing.length === 2) return `${partLabel(bearing[0]!, t, name)} · ${partLabel(bearing[1]!, t, name)}`;
  const owned = /^(.+)~(\d+)$/.exec(id);
  if (owned) return `${partLabel(owned[1]!, t, name)} (${memberLabel(`m${owned[2]}`, t, name)})`;
  const [part, wall] = id.split('/');
  if (wall !== undefined) return `${/^m\d+$/.test(part!) ? memberLabel(part!, t, name) : partLabel(part!, t, name)} · ${WALLS.has(wall) ? t(`jointFe.wall.${wall}`) : wall}`;
  const free = /^plate(\d+)$/.exec(id);
  if (free) return `${t('jointStudy.operation.freePlate')} ${free[1]}`;
  const operation = /^(stiffener|doubler)(\d+)([ab]?)$/.exec(id);
  if (operation) return `${t(`jointFe.part.${operation[1]}`)} ${operation[2]}${operation[3]}`;
  const rib = /^rib(\d?)([AB])$/.exec(id);
  if (rib) return `${t('jointFe.part.rib')} ${rib[1] ?? ''}${rib[2]}`.replace('  ', ' ');
  const numbered = /^([A-Za-z]+?)(\d+)$/.exec(id);
  if (numbered && PLATES.has(numbered[1]!)) return `${t(`jointFe.part.${numbered[1]}`)} ${numbered[2]}`;
  return PLATES.has(id) ? t(`jointFe.part.${id}`) : memberLabel(id, t, name);
}

const SHOWN: Record<FeCheckKind, { factor: number; unit: string }> = {
  plateStrain: { factor: 100, unit: '%' },
  weldStrain: { factor: 100, unit: '%' },
  weldStress: { factor: 1e-3, unit: 'MPa' },
  weldNormal: { factor: 1e-3, unit: 'MPa' },
  boltTension: { factor: 1, unit: 'kN' },
  boltShear: { factor: 1, unit: 'kN' },
  boltTensionWithShear: { factor: 1, unit: 'kN' },
  bearing: { factor: 1, unit: 'kN' },
  boltTearOut: { factor: 1, unit: 'kN' },
  concreteCrushing: { factor: 1000, unit: '‰' },
  slip: { factor: 1, unit: 'kN' },
  anchorBreakout: { factor: 1, unit: 'kN' },
  anchorPullout: { factor: 1, unit: 'kN' },
  anchorSideBlowout: { factor: 1, unit: 'kN' },
  anchorShearBreakout: { factor: 1, unit: 'kN' },
  anchorPryout: { factor: 1, unit: 'kN' },
  anchorInteraction: { factor: 1, unit: '' },
  anchorFriction: { factor: 1, unit: 'kN' },
  boltSpacing: { factor: 1000, unit: 'mm' },
  boltEdge: { factor: 1000, unit: 'mm' },
  boltEdgeMax: { factor: 1000, unit: 'mm' },
  boltSpacingMax: { factor: 1000, unit: 'mm' },
  weldSizeMin: { factor: 1000, unit: 'mm' },
  weldSizeMax: { factor: 1000, unit: 'mm' },
  boltRoot: { factor: 1000, unit: 'mm' },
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
