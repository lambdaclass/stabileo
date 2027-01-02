import { t } from '../../../i18n';
import type { DrawingInput } from '../../../sheets/compose';
import { drawTable } from '../../../sheets/plans/table';
import { massUnit, pipeUnit, plateSize } from '../../format';
import { cross, dot, sub, type Vec3 } from '../../solids';
import { flip, plate, standsAt, type Plate } from '../fab';
import { gradeOf, kilos, mainOf, nameOf } from './current';
import type { ShopModel, Single, Unit } from './units';
import { ROOM, readView, shopDrawing, type Shown } from './view';

const row = (v: number, d: number) => kilos(v).toFixed(d);
const shownOf = (u: Unit): Shown[] => { const own = new Set(u.main ? [u.main] : []); return u.placed.map((p) => ({ mark: p.single.mark, ...(p.plate ? { plate: p.plate } : { bar: p.bar! }), main: p.bar ? own.has(p.bar) : !!p.plate && 'role' in p.plate })); };

/** The sheet of a unit: from the front and from above, from each end that has a plate, and what it is made of. */
export function unitSheet(u: Unit): DrawingInput[] {
  const b = u.main;
  if (!b) return [];
  const o = standsAt(b), group = `${u.mark} × ${u.places.length}`, shown = shownOf(u), key = (v: string) => `steel:u:${u.key}:${v}`, [W, H] = ROOM, grade = [...new Set(u.parts.map((p) => gradeOf(p.single.materialId)))].join(', ');
  const front = readView(shown, { look: { o, x: b.x, y: b.z, d: cross(b.x, b.z) }, name: t('bim.shop.view.front'), marks: true }), told = new Set(front.named.map((n) => n.mark)), top = { look: { o, x: b.x, y: b.y, d: b.z }, name: t('bim.shop.view.top'), marks: true, skip: told }, first = readView(shown, top), rest = new Set(shown.map((s) => s.mark).filter((m) => !told.has(m) && !first.named.some((n) => n.mark === m))), above = rest.size ? readView(shown, { ...top, behind: rest }) : first;
  const whole = shopDrawing([front, above], { key: key('whole'), title: group, group, says: [t(`bim.shop.use.${u.use}`), mainOf(u), grade, `${row(u.weight, 1)} ${massUnit()}`, pipeUnit()].join(' · '), room: [W, H * 0.58] });
  const at = (p: Plate) => dot(sub(p.o, o), b.x), faced = shown.filter((s) => s.plate && !s.main && Math.abs(dot(s.plate.n, b.x)) > 0.8), mid = b.length / 2;
  const ends = ([[-1, 'left'], [1, 'right']] as const).flatMap(([way, name]) => {
    const near = faced.filter((s) => (at(s.plate!) - mid) * way > mid - 0.25);
    if (!near.length) return [];
    const d: Vec3 = way > 0 ? b.x : flip(b.x), last = near.reduce((m, s) => ((at(s.plate!) - at(m.plate!)) * way > 0 ? s : m)), only = near.filter((s) => Math.abs(at(s.plate!) - at(last.plate!)) < 0.03);
    return [shopDrawing([readView(only, { look: { o, x: cross(b.z, d), y: b.z, d }, marks: true, upright: true })], { key: key(name), title: t(`bim.shop.view.${name}`), group, room: [W * 0.29, H * 0.36] })];
  });
  const columns = [{ label: t('bim.mark'), width: 14 }, { label: t('bim.count'), width: 18, align: 'right' as const }, { label: t('bim.shop.profile'), width: 50 }, { label: `${t('bim.length')} (${pipeUnit()})`, width: 30, align: 'right' as const }, { label: `${t('bim.weight')} (${massUnit()})`, width: 26, align: 'right' as const }];
  const list = drawTable({ columns, rows: [...u.parts.map((p) => [p.single.mark, String(p.count), nameOf(p.single), plateSize(p.single.length), row(p.single.weight * p.count, 1)]), ['', '', t('bim.total'), '', row(u.weight, 1)]], rowHeight: 4.6, textHeight: 2.3 });
  return [whole, ...ends, { key: key('list'), title: t('bim.shop.singles'), group, primitives: list.primitives, width: list.width, height: list.height, origin: { x: 0, y: 0 }, paper: true, format: 'A3' }];
}
/** The drawing of a piece: a plate laid flat, or a bar from the front and from above. */
export function singleSheet(s: Single): DrawingInput {
  const [W, H] = ROOM, holes = s.flat ? s.flat.bores : s.bar!.bores, sizes = [...new Set(holes.map((b) => plateSize(b.d)))].map((d) => (s.flat ? `${holes.filter((b) => plateSize(b.d) === d).length} Ø${d}` : `Ø${d}`));
  const o = { key: `steel:p:${s.key}`, title: `${s.mark} × ${s.count}`, group: t('bim.shop.singles'), says: [nameOf(s), gradeOf(s.materialId), `${row(s.weight, 1)} ${massUnit()}`, ...sizes].join(' · '), room: [s.flat && s.length < 1.5 ? W * 0.48 : W, s.flat ? H * 0.45 : H * 0.9] as [number, number] };
  if (s.flat) return shopDrawing([readView([{ mark: s.mark, plate: { ...plate([0, 0, 0], [1, 0, 0], [0, 1, 0], s.flat.t, s.flat.outline), bores: s.flat.bores }, main: true }], { look: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], d: [0, 0, 1] }, upright: true })], o);
  const b = s.bar!, p = standsAt(b), shown: Shown[] = [{ mark: s.mark, bar: b, main: true }];
  return shopDrawing([readView(shown, { look: { o: p, x: b.x, y: b.z, d: cross(b.x, b.z) }, name: t('bim.shop.view.front'), upright: true }), readView(shown, { look: { o: p, x: b.x, y: b.y, d: b.z }, name: t('bim.shop.view.top'), upright: true })], o);
}
export const unitSheets = (s: ShopModel): DrawingInput[] => s.units.flatMap(unitSheet);
export const singleSheets = (s: ShopModel): DrawingInput[] => s.singles.map(singleSheet);
