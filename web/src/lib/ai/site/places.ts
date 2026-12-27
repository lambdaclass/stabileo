import { CITY_SPEED } from '../../codes/india/is-wind';
import { TOWNS } from '../../codes/india/is-spectrum';
import { DEPARTMENTS as CO_DEPARTMENTS, municipalitiesOf } from '../../codes/colombia/nsr-municipios';
import { DEPARTMENTS as PE_DEPARTMENTS, districtKey, districtsOf, provincesOf } from '../../codes/peru/e030-districts';
import { seismicPlaces, windPlaces, type BdPlace } from '../../codes/bangladesh/places';
import { DEPARTMENTS as BO_DEPARTMENTS, townKey as boTownKey, townsOf as boTownsOf } from '../../codes/bolivia/nbds-towns';
import { CITIES as BO_CITIES } from '../../codes/bolivia/nb-wind';
import { REGIONS as CL_REGIONS, comunaKey, comunasOf } from '../../codes/chile/nch433-comunas';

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
