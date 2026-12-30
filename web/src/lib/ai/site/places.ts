import { CIRSOC102_CITY_ALIASES, CIRSOC102_CITY_SPEED, SPEED_OVER_2005 } from '../../codes/cirsoc102/cities';
import { CITY_SPEED } from '../../codes/india/is-wind';
import { TOWNS } from '../../codes/india/is-spectrum';
import { DEPARTMENTS as CO_DEPARTMENTS, municipalitiesOf } from '../../codes/colombia/nsr-municipios';
import { DEPARTMENTS as PE_DEPARTMENTS, districtKey, districtsOf, provincesOf } from '../../codes/peru/e030-districts';
import { seismicPlaces, windPlaces, type BdPlace } from '../../codes/bangladesh/places';
import { DEPARTMENTS as BO_DEPARTMENTS, townKey as boTownKey, townsOf as boTownsOf } from '../../codes/bolivia/nbds-towns';
import { CITIES as BO_CITIES } from '../../codes/bolivia/nb-wind';
import { REGIONS as CL_REGIONS, comunaKey, comunasOf } from '../../codes/chile/nch433-comunas';
import { PROVINCES as VN_PROVINCES, districtsOf as vnDistrictsOf, placeKey as vnPlaceKey, windPlacesOf as vnWindPlacesOf } from '../../codes/vietnam/places';

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\s+/g, ' ').trim();
const parts = (place: string): string[] => place.split(/[,/;]/).map(plain).filter(Boolean);
/** A table's «Bangalore (Bengaluru)» goes by both names. */
const names = (entry: string): string[] => {
  const m = /^(.*?)\s*\((.*)\)$/.exec(entry);
  return (m ? [m[1]!, m[2]!] : [entry]).map(plain);
};
const named = (entries: readonly string[], place: string): string | undefined => {
  for (const p of parts(place)) {
    const hit = entries.find((e) => names(e).includes(p));
    if (hit) return hit;
  }
  return undefined;
};

export const indianCity = (place: string): string | undefined => named(Object.keys(CITY_SPEED), place);

/** CIRSOC 102-2025 combines its wind at 1,0: the speed of CIRSOC 102-2005 for a city of its table is taken as the 2025 one. */
export function argentineSpeed(place: string, v: number): number {
  const said = named([...Object.keys(CIRSOC102_CITY_SPEED), ...Object.keys(CIRSOC102_CITY_ALIASES)], place);
  const current = said && CIRSOC102_CITY_SPEED[CIRSOC102_CITY_ALIASES[said] ?? said]![1];
  return current && Math.abs(v * SPEED_OVER_2005 - current) < 1.25 ? current : v;
}

export const indianTown = (place: string): string | undefined => named(TOWNS, place);

/** A town of BNBC Table 6.2.8 or 6.2.15, under either table's spelling. */
const bangladeshi = (list: readonly BdPlace[], place: string): string | undefined => {
  for (const p of parts(place)) {
    const hit = list.find((x) => plain(x.name) === p || (x.seismicName !== undefined && plain(x.seismicName) === p));
    if (hit) return hit.name;
  }
  return undefined;
};
export const bangladeshiWindTown = (place: string): string | undefined => bangladeshi(windPlaces(), place);
export const bangladeshiSeismicTown = (place: string): string | undefined => bangladeshi(seismicPlaces(), place);

const BOGOTA = 'bogota';

/** The DIVIPOLA code of a municipality named with its department, or by a name only one municipality has. */
export function colombianMunicipality(place: string): string | undefined {
  const said = parts(place).map((p) => (p.startsWith(BOGOTA) ? BOGOTA : p));
  const all = CO_DEPARTMENTS.flatMap((department) => municipalitiesOf(department));
  const key = (name: string) => { const n = plain(name); return n.startsWith(BOGOTA) ? BOGOTA : n; };
  for (const p of said) {
    const hits = all.filter((m) => key(m.name) === p);
    if (hits.length === 1) return hits[0]!.code;
    const inDepartment = hits.filter((m) => said.some((q) => q !== p && key(m.department) === q));
    if (inDepartment.length === 1) return inDepartment[0]!.code;
  }
  return undefined;
}

/** A district of Annex II named with its province or department, or by a name only one district has. */
export function peruvianDistrict(place: string): string | undefined {
  const said = parts(place);
  const all = PE_DEPARTMENTS.flatMap((d) => provincesOf(d).flatMap((p) => districtsOf(d, p).map((name) => ({ d, p, name }))));
  const [first, ...rest] = said;
  if (!first) return undefined;
  const hits = all.filter((x) => plain(x.name) === first);
  const near = rest.length ? hits.filter((x) => rest.every((q) => [plain(x.p), plain(x.d), 'peru'].includes(q))) : hits;
  const pick = near.length === 1 ? near[0] : near.find((x) => plain(x.p) === first && plain(x.d) === first) ?? near.find((x) => plain(x.p) === first);
  return pick ? districtKey(pick.d, pick.p, pick.name) : undefined;
}

/** A commune of NCh 433 Table 1, named alone or with its region; no two communes share a name. */
export function chileanCommune(place: string): string | undefined {
  const all = CL_REGIONS.flatMap((region) => comunasOf(region).map((name) => ({ region, name })));
  const named = parts(place), regions = new Set(CL_REGIONS.map(plain));
  // Valparaíso, Los Lagos and three more name a region and a commune: the part that is only a commune says which.
  for (const p of [...named.filter((x) => !regions.has(x)), ...named]) {
    const hit = all.find((x) => plain(x.name) === p);
    if (hit) return comunaKey(hit.region, hit.name);
  }
  return undefined;
}

const BO_NAMES: Readonly<Record<string, string>> = {
  'la paz': 'Nuestra Señora de La Paz', trinidad: 'Santísima Trinidad', 'santa cruz': 'Santa Cruz de la Sierra', guayaramerin: 'Ciudad Guayaramerín', sacaba: 'Ciudad Sacaba',
};

/** A town of NBDS Annex I, named alone where only one department has it, or with its department. */
export function bolivianTown(place: string): string | undefined {
  const [first, ...rest] = parts(place);
  if (!first) return undefined;
  const wanted = Object.hasOwn(BO_NAMES, first) ? plain(BO_NAMES[first]!) : first;
  const hits = BO_DEPARTMENTS.flatMap((d) => boTownsOf(d).filter((t) => plain(t) === wanted).map((t) => ({ d, t })));
  const near = hits.length > 1 ? hits.filter((h) => rest.includes(plain(h.d))) : hits;
  return near.length === 1 ? boTownKey(near[0]!.d, near[0]!.t) : undefined;
}

/** A city of APNB 1225003-1 Table 5.3. */
export function bolivianWindCity(place: string): string | undefined {
  const [first] = parts(place);
  return first === undefined ? undefined : BO_CITIES.find((c) => plain(c) === first || plain(BO_NAMES[plain(c)] ?? c) === first);
}

const vn = (s: string) => plain(s.replace(/[đĐ]/g, 'd').replace(/–/g, '-')).replace(/\s*-\s*/g, ' ');
const VN_NAMES: Readonly<Record<string, string>> = {
  'ho chi minh city': 'ho chi minh', 'tp ho chi minh': 'ho chi minh', 'tp hcm': 'ho chi minh', hcmc: 'ho chi minh', saigon: 'ho chi minh', 'sai gon': 'ho chi minh',
  hanoi: 'ha noi', danang: 'da nang', haiphong: 'hai phong', 'vung tau city': 'vung tau',
};
const VN_CITY_WORDS = ['thanh pho', 'tp', 'city of'];
const VN_KINDS = [...VN_CITY_WORDS, 'quan', 'huyen', 'thi xa', 'tx', 'district'];
const kindOf = (s: string, kinds: readonly string[]) => kinds.find((k) => s.startsWith(k + ' '));
const kindless = (s: string) => s.slice(kindOf(s, VN_KINDS)?.length ?? 0).trim();
const vnParts = (place: string): string[] => place.split(/[,/;]/).map(vn).filter(Boolean).map((p) => VN_NAMES[p] ?? p);
/** The district of the capital, where it does not carry the province's name. */
const VN_CENTRE: Readonly<Record<string, string>> = {
  'Hà Nội': 'Quận Hoàn Kiếm', 'Đà Nẵng': 'Quận Hải Châu', 'Hải Phòng': 'Quận Hồng Bàng', 'Cần Thơ': 'Quận Ninh Kiều', 'Hồ Chí Minh': 'Quận 1',
  'An Giang': 'Long Xuyên', 'Bà Rịa – Vũng Tàu': 'Bà Rịa', 'Bình Dương': 'Thủ Dầu Một', 'Bình Định': 'Quy Nhơn', 'Bình Phước': 'Đồng Xoài', 'Bình Thuận': 'Phan Thiết',
  'Đắk Lắk': 'Buôn Ma Thuột', 'Đắk Nông': 'Gia Nghĩa', 'Điện Biên': 'Điện Biên Phủ', 'Đồng Nai': 'Biên Hòa', 'Đồng Tháp': 'Cao Lãnh', 'Gia Lai': 'Pleiku', 'Hà Nam': 'Phủ Lý',
  'Hậu Giang': 'Vị Thanh', 'Khánh Hòa': 'Nha Trang', 'Kiên Giang': 'Rạch Giá', 'Lâm Đồng': 'Đà Lạt', 'Long An': 'Tân An', 'Nghệ An': 'Vinh', 'Ninh Thuận': 'Phan Rang–Tháp Chàm',
  'Phú Thọ': 'Việt Trì', 'Phú Yên': 'Tuy Hòa', 'Quảng Bình': 'Đồng Hới', 'Quảng Nam': 'Tam Kỳ', 'Quảng Ninh': 'Hạ Long', 'Quảng Trị': 'Đông Hà', 'Thừa Thiên Huế': 'Huế',
  'Tiền Giang': 'Mỹ Tho', 'Vĩnh Phúc': 'Vĩnh Yên',
};
const VN_RURAL = ['huyen'];
const VN_ALL = 'tat ca', VN_EXCEPT = 'khong bao gom';

/** The province and district a place names; the capital's district for a province alone. */
function vietnamese(place: string): { province: string; district: string } | undefined {
  const said = vnParts(place);
  const bare = (s: string) => kindless(vn(s));
  const isProvince = (p: string, s: string) => s === vn(p) || (kindOf(s, VN_CITY_WORDS) !== undefined && !vnDistrictsOf(p).some((d) => vn(d) === s) && bare(s) === vn(p));
  const inProvince = VN_PROVINCES.filter((p) => said.some((s) => isProvince(p, s)));
  const rest = inProvince.length ? said.filter((s, i) => said.indexOf(s) !== i || !inProvince.some((p) => isProvince(p, s))) : said;
  const all = (inProvince.length ? inProvince : VN_PROVINCES).flatMap((province) => vnDistrictsOf(province).map((district) => ({ province, district })));
  const exact = all.filter((h) => rest.includes(vn(h.district)));
  const hits = exact.length ? exact : all.filter((h) => rest.some((s) => bare(s) === bare(h.district)));
  const cities = hits.filter((h) => kindOf(vn(h.district), VN_RURAL) === undefined);
  if (hits.length === 1) return hits[0];
  if (hits.length) return cities.length === 1 ? cities[0] : undefined;
  if (inProvince.length !== 1) return undefined;
  const province = inProvince[0]!, centre = VN_CENTRE[province] ?? province;
  const district = vnDistrictsOf(province).find((d) => d === centre || d === `Thành phố ${centre}`);
  return district ? { province, district } : undefined;
}

/** A district of QCVN 02 Table 6.1. */
export function vietnameseSeismicPlace(place: string): string | undefined {
  const at = vietnamese(place);
  return at && vnPlaceKey(at.province, at.district);
}

/** The row of QCVN 02 Table 5.1 a district falls in. One split by commune is left for the person to pick, as the communes are not known. */
export function vietnameseWindPlace(place: string): string | undefined {
  const at = vietnamese(place);
  if (!at) return undefined;
  const rows = vnWindPlacesOf(at.province), own = rows.filter((r) => vn(r.split(' (')[0]!) === vn(at.district));
  if (own.length > 1) return undefined;
  const name = kindless(vn(at.district));
  const rest = rows.find((r) => vn(r).startsWith(VN_ALL) && !(vn(r).split(VN_EXCEPT)[1] ?? '').includes(name));
  const row = own[0] ?? rest;
  return row && vnPlaceKey(at.province, row);
}
