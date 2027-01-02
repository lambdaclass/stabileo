/**
 * A sentence that states a number with its unit, «{w} kN/m», read in the project's units: the
 * number and the unit are converted together from what the sentence itself says, so one can never
 * change without the other.
 *
 * What a design code writes stays in the code's units: its expressions carry coefficients that
 * only hold there, and its limits are quoted from its tables.
 *
 * Pure. The store that knows the units registers itself with `setTextUnits`.
 */
export type TextUnit = 'kN·m/m' | 'kN·m' | 'kN/m²' | 'kN/m³' | 'kN/m' | 'kN' | 'MPa' | 'kPa' | 'm²' | 'm³' | 'm/s' | 'm' | 'cm' | 'mm';
/** The value and the unit to write it in, or null to leave the sentence as it is. */
export type TextUnits = (value: number, unit: TextUnit) => { text: string; unit: string } | null;
type Params = Record<string, unknown>;

/** The families of sentences about the model, its loads and its results. */
const FAMILIES = new Set([
  'adv', 'ai', 'autoLoad', 'barEdit', 'building', 'cad', 'calcReport', 'caseDetails', 'designData', 'diag', 'finishes', 'floorLoad', 'floors', 'foundation', 'generator', 'geotechnical', 'joints', 'list', 'loadPlan', 'loads', 'loadTables', 'loadTarget',
  'moving', 'pieces', 'planDraw', 'planRead', 'pro', 'report', 'sel', 'senior', 'shellConv', 'slabColumnJoint', 'snow', 'solver', 'stair', 'svc', 'toast', 'underlay', 'useZones', 'verdict', 'wall', 'wind', 'writeLoad',
]);
/**
 * A code's own arithmetic and limits, whose coefficients and tabulated values hold in its units
 * (every `loads.<code>.…` but a preview of the result), and a sentence with another value whose
 * unit it leaves unsaid.
 */
const CODE_TEXT = /\.derivation\.|\.reduction|\.limit|^loadPlan\.blocked\.|^loads\.(?!surface\.)\w+\.(?!(\w+\.)*(\w*P|p)review$)|^loads\.cirsoc|^diag\.sanity\.period|^wind\.(other\.minimum|cladding\.basis)|^verdict\.hold\.shallow|^loads\.surface\.vary$|^ai\.(draft\.|bld\.(axes|levels|size)|sum\.bld\.loads)|^stair\.ui\.reactions|^building\.general\.more|^cad\.assume\.(concrete|defaultSections)$/;
/** The names of load cases and of generated models: they are kept in the file, so they say the same whatever is shown. */
const NAMES = /^autoLoad\.(\w*Case|crane)|^snow\.case\.|^moving\.(position|lane)Case|^loads\.(\w+\.)+case$|^ai\.gen\.\w*Name$/;
/** Sentences about the model in a family that otherwise belongs to the design of a member. */
const ALONE = new Set(['design.orient.horizontalGravityLoad', 'steel.panel.summary']);
export const readsInProjectUnits = (key: string): boolean => ALONE.has(key) || FAMILIES.has(key.slice(0, key.indexOf('.'))) && !CODE_TEXT.test(key) && !NAMES.test(key);

/** Japanese, Korean and Chinese write what follows a unit right against it. */
const STATED = /(\{\w+\}(?: ?[×–/·] ?\{\w+\})*)([ \u00a0\u202f]?)(kN·m\/m|kN·m|kN\/m²|kN\/m³|kN\/m|kN|MPa|kPa|m²|m³|m\/s|mm|cm|m|кН·м\/м|кН·м|кН\/м²|кН\/м³|кН\/м|кН|МПа|кПа|м²|м³|м\/с|мм|см|м)(?![\p{Script=Latin}\p{Script=Cyrillic}\p{N}²³⁴/·^])/gu;
/** Russian writes some of its units in Cyrillic. */
const LATIN: Record<string, string> = { к: 'k', Н: 'N', м: 'm', М: 'M', П: 'P', а: 'a', с: 's' };
const latin = (u: string): TextUnit => (u === 'см' ? 'cm' : u.replace(/[кНмМПас]/g, (c) => LATIN[c]!)) as TextUnit;
const PLAIN = /^[+-]?\d+(\.\d+)?$/;
const numberOf = (v: unknown): number | null => (typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'string' && PLAIN.test(v) ? Number(v) : null);
/** The assistant's cards, the review and the reading of a drawing write their numbers as the reader does, with no thousands mark, and join a list with « + ». */
const LOCAL = /^ai\.(as|sum|gen)\.|^planRead\.(stair|lv)\.|^senior\./;
const LOCAL_NUMBER = /^[+-]?\d+([.,]\d+)?$/;

let units: TextUnits | null = null, decimalMark = () => '.';
export function setTextUnits(f: TextUnits | null, mark: () => string = () => '.'): void { units = f; decimalMark = mark; }

/** A value as `LOCAL` sentences carry it, in the project's units. */
function localIn(v: unknown, unit: TextUnit, f: TextUnits): { text: string; unit: string } | null {
  if (typeof v !== 'string') return null;
  const parts = v.split(' + ');
  if (!parts.every((p) => LOCAL_NUMBER.test(p))) return null;
  const said = parts.map((p) => f(Number(p.replace(',', '.')), unit));
  return said.some((s) => s === null) ? null : { text: said.map((s) => s!.text.replace('.', decimalMark())).join(' + '), unit: said[0]!.unit };
}

/** The sentence and its values as the project reads them; the same two when nothing changes. */
export function inProjectUnits(key: string, raw: string, params: Params, f: TextUnits | null = units): { raw: string; params: Params } {
  if (!f || !readsInProjectUnits(key)) return { raw, params };
  let out: Params | null = null, n = 0;
  const text = raw.replace(STATED, (whole, run: string, gap: string, unit: string) => {
    const names = [...run.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
    // «{n} × {h} m» is n storeys of h: a count beside a measure stays a count.
    const counts = names.length > 1 && names[0] === 'n';
    const shown = names.map((name, k) => {
      if (counts && k === 0) return { text: String(params[name]), unit: '' };
      if (LOCAL.test(key) && typeof params[name] === 'string') return localIn(params[name], latin(unit), f);
      const v = numberOf(params[name]);
      return v === null ? null : f(v, latin(unit));
    });
    if (shown.some((s) => s === null)) return whole;
    out ??= { ...params };
    let i = 0;
    const said = run.replace(/\{(\w+)\}/g, (_, name: string) => {
      const at = `${name}__${n++}`, plus = typeof params[name] === 'string' && (params[name] as string).startsWith('+') ? '+' : '';
      const s = shown[i++]!.text;
      out![at] = typeof params[name] === 'number' && PLAIN.test(s) ? Number(s) : plus + s;
      return `{${at}}`;
    });
    return `${said}${gap || ' '}${shown[shown.length - 1]!.unit}`;
  });
  return out ? { raw: text, params: out } : { raw, params };
}
