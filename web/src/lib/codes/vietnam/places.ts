import windTable from './qcvn-wind-places.json';
import seismicTable from './qcvn-seismic-places.json';

export type WindZone = 'I' | 'II' | 'III' | 'IV' | 'V';
interface ZoneRow { zone: WindZone; w0: number; v3s50: number }
/** QCVN 02:2022 Table 5.1: W0 in kN/m² and the 3 s gust of 50 years in m/s. The table prints 55 and 56 m/s in zone IV. */
export const ZONES: Readonly<Record<string, ZoneRow>> = {
  I: { zone: 'I', w0: 0.65, v3s50: 36 }, II: { zone: 'II', w0: 0.95, v3s50: 44 }, III: { zone: 'III', w0: 1.25, v3s50: 50 },
  IV: { zone: 'IV', w0: 1.55, v3s50: 55 }, IVb: { zone: 'IV', w0: 1.55, v3s50: 56 }, V: { zone: 'V', w0: 1.85, v3s50: 61 },
};

type Tree<T> = Readonly<Record<string, Readonly<Record<string, T>>>>;
const WIND = windTable as Tree<string>;
const SEISMIC = seismicTable as Tree<number>;

export const PROVINCES: readonly string[] = Object.keys(WIND).sort((a, b) => a.localeCompare(b, 'vi'));
export const placeKey = (province: string, place: string): string => `${province}/${place}`;
const rowsOf = <T>(tree: Tree<T>, province: string): readonly string[] => (Object.hasOwn(tree, province) ? Object.keys(tree[province]!) : []);
export const windPlacesOf = (province: string): readonly string[] => rowsOf(WIND, province);
export const districtsOf = (province: string): readonly string[] => rowsOf(SEISMIC, province);

function find<T>(tree: Tree<T>, key: string | undefined): { province: string; place: string; value: T } | undefined {
  if (typeof key !== 'string') return undefined;
  const cut = key.indexOf('/');
  const province = key.slice(0, cut), place = key.slice(cut + 1);
  if (cut < 1 || !Object.hasOwn(tree, province) || !Object.hasOwn(tree[province]!, place)) return undefined;
  return { province, place, value: tree[province]![place]! };
}

export interface WindPlace extends ZoneRow { province: string; place: string }
export function windPlaceOf(key: string | undefined): WindPlace | undefined {
  const row = find(WIND, key);
  return row && { province: row.province, place: row.place, ...ZONES[row.value]! };
}

/** TCVN 9386-1 Annex E: the provinces with the type 2 spectrum; the others take type 1. */
const TYPE_2: ReadonlySet<string> = new Set([
  'Đắk Lắk', 'Đắk Nông', 'Khánh Hòa', 'Lâm Đồng', 'Bình Thuận', 'Ninh Thuận', 'Đồng Nai', 'Bà Rịa – Vũng Tàu', 'Bình Dương', 'Bình Phước', 'Hồ Chí Minh', 'Tây Ninh',
  'Long An', 'Tiền Giang', 'Đồng Tháp', 'Bến Tre', 'Vĩnh Long', 'Trà Vinh', 'An Giang', 'Cần Thơ', 'Hậu Giang', 'Sóc Trăng', 'Bạc Liêu', 'Kiên Giang', 'Cà Mau',
]);
export const spectrumTypeOf = (province: string): 1 | 2 => (TYPE_2.has(province) ? 2 : 1);

export interface SeismicPlace { province: string; district: string; agR: number; spectrumType: 1 | 2 }
/** QCVN 02:2022 Table 6.1: agR on ground type A, 500 years. */
export function seismicPlaceOf(key: string | undefined): SeismicPlace | undefined {
  const row = find(SEISMIC, key);
  return row && { province: row.province, district: row.place, agR: row.value / 100, spectrumType: spectrumTypeOf(row.province) };
}
