import { governingOf, type CheckLine } from './types';

/** The strength checks by what they resist, which is the short name a table gives them; a name with parts (`flexPos.span`) goes by its first. */
const TOPICS: Record<string, string> = {
  'rcSheets.gov.flexure': 'lineEnvelope ribFlexPos ribFlexNeg ribFlexSolid stairFlexure footFlexureX footFlexureY footTop footLiftedX footLiftedY footStripBottom footStripTop footStrapBeam flexPos flexNeg slab',
  'rcSheets.v.shear': 'wallShear wallShearMax shear shearX shearY shearMax vrd2 flangeJoint lineShear couplingLimit couplingDiagonal seisBeamVe seisColVe slabShearX slabShearY ribShear stairShear footShearX footShearY footStripShear',
  'rcSheets.gov.shearTorsion': 'stirrupsVT torsionSection',
  'rcSheets.gov.axialFlexure': 'biaxial pierPM wallPM lintel pileSection',
  'rcSheets.gov.axial': 'axialOnly axialLimit',
  'rcSheets.gov.outOfPlane': 'wallOut',
  'rcSheets.v.punching': 'punching punchingStirrups punchingOpening punchingMax punchingCrush punchingSteel footPunching footPunchCage footPunchOuter footPunchCeiling footPunchDrop footPunchDropEdge pilePunching',
  'rcSheets.gov.soil': 'footBearing footWinklerPressure footTieSlide',
  'rcSheets.gov.bearing': 'footBearingStrength',
  'rcSheets.gov.uplift': 'footUplift footStands footStrapPull footTiePull',
  'rcSheets.gov.tie': 'footTie capStmTieX capStmTieY',
  'rcSheets.gov.strut': 'capStmNodeColumn capStmNodePile capStmStrut',
  'rcSheets.gov.pile': 'pileLoad pileTension pileGroup',
  'rcSheets.gov.strongColumn': 'seisColMn seisScwb',
  'rcSheets.gov.joint': 'seisJoint',
};
const TOPIC_OF = new Map(Object.entries(TOPICS).flatMap(([topic, names]) => names.split(' ').map((name) => [name, topic] as const)));

/** `rcSheets.<code>.v.<name>.<part>` without the code: the same check under every code. */
export const checkName = (label: string): string => label.replace(/^rcSheets\.(?:(?:ec2|ts500|is456|nbr6118)\.)?[vu]\./, '');

const topicOf = (label: string): string | undefined => TOPIC_OF.get(checkName(label).split('.')[0]!);

/** Whether a check compares a force with what the member resists; the rest are minima, spacings, lengths and scope. */
export const isStrength = (label: string): boolean => topicOf(label) !== undefined;

/** The i18n key a table names a check by: what it resists, or the check itself where it is not a strength. */
export const shortName = (label: string): string => topicOf(label) ?? label;

/** Every combination on a beam repeats its own checks, the minimum stirrups among them: it is a strength only where it fails. */
const readsStrength = (c: CheckLine): boolean => isStrength(c.label) || (!c.ok && checkName(c.label) === 'everyCombo');

export interface Governing { check: CheckLine; /** The span it was read in, of a line with several. */ member?: string }

export interface RowReading {
  /** The largest strength demand over capacity; null where no strength was read. */
  ratio: number | null;
  /** What decides the row: its worst failing check, or the strength check the ratio comes from. */
  governs: Governing | null;
  /** The tightest of the rest: a minimum, an anchorage, a spacing. */
  detailing: Governing | null;
}

const size = (c: CheckLine): number => governingOf([c.ratio ?? 0]);
const larger = (a: Governing, b: Governing): Governing => (size(b.check) > size(a.check) ? b : a);

export function readChecks(parts: ReadonlyArray<{ member?: string; lines: readonly CheckLine[] }>): RowReading {
  const all: Governing[] = parts.flatMap((p) => p.lines.map((check) => ({ check, ...(p.member ? { member: p.member } : {}) })));
  const strength = all.filter((x) => x.check.ratio !== undefined && readsStrength(x.check));
  const ratio = strength.length ? governingOf(strength.map((x) => x.check.ratio!)) : null;
  const failing = all.filter((x) => !x.check.ok);
  const failingStrength = failing.filter((x) => readsStrength(x.check));
  const pool = failingStrength.length ? failingStrength : failing.length ? failing : strength;
  const rest = all.filter((x) => x.check.ratio !== undefined && !readsStrength(x.check) && checkName(x.check.label) !== 'everyCombo');
  return { ratio, governs: pool.length ? pool.reduce(larger) : null, detailing: rest.length ? rest.reduce(larger) : null };
}

/** A continuous beam reads its own checks and those of its spans, where shear with torsion is checked. */
export const readLine = (line: { verifications: readonly CheckLine[] }, spans: ReadonlyArray<{ name: string; verifications: readonly CheckLine[] }>): RowReading =>
  readChecks([{ lines: line.verifications }, ...spans.map((s) => ({ ...(spans.length > 1 ? { member: s.name } : {}), lines: s.verifications }))]);

export const readRow = (row: { verifications: readonly CheckLine[] }): RowReading => readChecks([{ lines: row.verifications }]);
