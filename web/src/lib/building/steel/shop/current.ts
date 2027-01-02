import { strToU8, zipSync } from 'fflate';
import { i18n, t } from '../../../i18n';
import { modelStore } from '../../../store/model.svelte';
import { architecture } from '../../../store/architecture';
import { toQ, unitQ } from '../../../store/display-units.svelte';
import { massUnit, pipeUnit, plateSize, toMass } from '../../format';
import { commitArchitecture } from '../../project';
import { csv } from '../../quantities';
import type { SteelModel } from '../types';
import { marked, marksOf, newSince, type Letters } from './marks';
import { ncFile, ncPiece } from './nc';
import { shopOf, type ShopModel, type Single, type Unit } from './units';

export const SHOP_LISTS = ['units', 'singles', 'bolts'] as const;
export type ShopList = (typeof SHOP_LISTS)[number];

const letters = (): Letters => { const [column, beam, brace, light, single] = t('bim.shop.letters').split(' ') as [string, string, string, string, string]; return { column, beam, brace, light, loose: single, single }; };
/** What the shop makes of a model, each piece with the mark it left with or the next one free. */
export const currentShop = (m: SteelModel): ShopModel => marked(shopOf(m), letters(), architecture().steelMarks);
/** The marks that no list or file has taken out yet; none before the first time, when all are. */
export function freshMarks(s: ShopModel): Set<string> {
  const kept = architecture().steelMarks;
  if (!kept) return new Set();
  const n = newSince(s, kept);
  return new Set([...n.units, ...n.singles].map((x) => x.mark));
}
/** Keeps the marks as they are from here on: what leaves for the shop is cut with them on it. */
export function keepMarks(s: ShopModel): void {
  const kept = architecture().steelMarks, n = kept ? newSince(s, kept) : null;
  if (!n || n.units.length || n.singles.length) commitArchitecture({ steelMarks: marksOf(s, kept) });
}

export const kilos = (kN: number): number => toMass((kN * 1000) / 9.80665);
export const gradeOf = (materialId: number): string => modelStore.materials.get(materialId)?.name ?? '';
export const nameOf = (s: Single): string => (s.flat ? `${t('bim.shop.plate')} ${plateSize(s.t)} × ${plateSize(s.width)} ${pipeUnit()}` : s.name);
export const mainOf = (u: Unit): string => (u.main ? [...new Set([u.main.profile.name, u.main.end.name])].join(' → ') : nameOf(u.parts[0]!.single));
/** The longest bar that is bought as it comes, m. */
export const STOCK = 12;
export const hasFile = (s: Single): boolean => ncPiece(s) !== null;

const r = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;
export function shopCsv(s: ShopModel, which: ShopList): string {
  const L = `${t('bim.length')} (${unitQ('length')})`, W = `${t('bim.weight')} (${massUnit()})`, all = `${t('bim.shop.totalWeight')} (${massUnit()})`, len = (v: number) => r(toQ(v, 'length'), 3), mark = t('bim.mark'), n = t('bim.count');
  const [head, rows] = which === 'units'
    ? [[mark, t('bim.shop.use'), n, t('bim.shop.profile'), L, W, all, `${t('bim.shop.paint')} (${unitQ('planArea')})`, t('bim.shop.parts')], s.units.map((u) => [u.mark, t(`bim.shop.use.${u.use}`), u.places.length, mainOf(u), len(u.length), r(kilos(u.weight), 1), r(kilos(u.weight) * u.places.length, 1), r(toQ(u.paint * u.places.length, 'planArea'), 2), u.parts.map((p) => `${p.count} ${p.single.mark}`).join(' + ')])]
    : which === 'singles'
      ? [[mark, t('bim.shop.profile'), t('bim.material'), n, L, W, all, t('bim.shop.file')], s.singles.map((x) => [x.mark, nameOf(x), gradeOf(x.materialId), x.count, len(x.length), r(kilos(x.weight), 2), r(kilos(x.weight) * x.count, 1), hasFile(x) ? `${x.mark}.nc1` : ''])]
      : [[t('bim.shop.bolt'), `${t('bim.length')} (mm)`, t('bim.shop.grade'), n, t('bim.shop.washers')], s.bolts.map((b) => [`${b.anchor ? `${t('bim.shop.anchor')} ` : ''}M${b.d}`, b.length, b.grade, b.count, b.anchor ? b.count : 2 * b.count])];
  return csv(head as string[], rows as (string | number)[][], i18n.locale);
}
/** The lists and a file for each piece that has one, to send in one go. */
export function shopZip(s: ShopModel, project: string): { bytes: Uint8Array<ArrayBuffer>; files: number } {
  const out: Record<string, Uint8Array> = {};
  for (const x of s.singles) { const text = ncFile(x, { project, grade: gradeOf(x.materialId) }); if (text) out[`nc1/${x.mark}.nc1`] = strToU8(text); }
  const files = Object.keys(out).length;
  for (const l of SHOP_LISTS) out[`${t(`bim.shop.${l}`)}.csv`] = strToU8(shopCsv(s, l));
  return { bytes: zipSync(out) as Uint8Array<ArrayBuffer>, files };
}
