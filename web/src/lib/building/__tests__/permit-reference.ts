/** The same articles written a second time, as plain conditions from the official texts, without reading the rules of the product. Each answers whether the case complies. */
type N = Record<string, number | string | boolean>;
const tall = (u: unknown) => ['ca', 'cm', 'usaa', 'usam'].includes(String(u));
const maximum: Record<string, number> = { ca: 38, cm: 31.2, usaa: 22.8, usam: 17.2, usab2: 14.6, usab1: 12, usab0: 9 };

export const REFERENCE: Record<string, (f: N) => boolean> = {
  height: (f) => +f.top! <= maximum[String(f.unit)]!,
  firstSetback: (f) => +f.top! <= maximum[String(f.unit)]! + 3,
  limitPlane: (f) => +f.top! <= maximum[String(f.unit)]! + 7,
  overLimit: (f) => +f.top! <= (tall(f.unit) ? maximum[String(f.unit)]! + 7 + 3.25 : maximum[String(f.unit)]! + 2.5),
  groundLevel: (f) => +f.base! >= 0,
  street: (f) => +f.front! >= 0,
  rear: (f) => {
    const quarter = +f.blockDepth! / 4, third = +f.blockDepth! / 3, depth = +f.lotDepth!, band = Math.max(quarter, 16);
    const to = quarter < depth ? (depth - band < 3 ? depth - 3 : band) : depth - (f.unit === 'ca' || f.unit === 'cm' ? 8 : tall(f.unit) ? 6 : 4);
    if (+f.rear! <= to) return true;
    return (f.unit === 'ca' || f.unit === 'cm') && +f.top! <= 6 && +f.rear! <= (third < depth ? third : depth - 4);
  },
  basement: (f) => +f.rear! <= +f.blockDepth! / 3,
  sides: (f) => +f.left! === 0 && +f.right! === 0,
  court: (f) => +f.side! >= 4 && +f.area! >= (tall(f.unit) ? 26 : 20),
  frontBalcony: (f) => +f.toSide! >= 0.3 && +f.reach! <= +f.street! / 12 && +f.reach! <= (+f.street! >= 30 ? 2 : 1.5),
  roomHeight: (f) => {
    if (+f.underBeams! < 2.1) return false;
    const h = +f.height!, a = +f.area!;
    switch (f.class) { case '1': return h >= 2.6; case '2': return h >= (a > 3 ? 2.3 : 2.1); case '3': return h >= (a > 16 ? 2.6 : 2.4); default: return h >= (a > 30 ? 2.6 : a > 16 ? 2.3 : 2.1); }
  },
  needs: (f) => +f.firstRooms! > 0 && +f.kitchens! > 0 && +f.baths! > 0,
  onlyRoom: (f) => +f.permanent! >= 18 && +f.firstSide! >= 2.8,
  rooms: (f) => {
    const sides = +f.firstSide! >= 2.8 && +f.thirdSide! >= 2.5 && +f.permanent! >= +f.firstRooms! * 9 + +f.thirdRooms! * 7.5;
    const areas = +f.firstArea! >= 9 && +f.thirdArea! >= 7.5 && +f.thirdSide! >= 2.5 * 0.9 && +f.firstSide! >= 2.8;
    return sides || areas;
  },
  minimalRooms: (f) => +f.permanent! >= 18 && +f.firstArea! >= 9 && +f.firstSide! >= 2.8 && +f.thirdArea! >= 7.5 && +f.thirdSide! >= 2.5,
  expansion: (f) => +f.openArea! >= 1.5 && +f.openSide! >= 1.2,
  minimalShare: (f) => +f.minimalDwellings! / +f.dwellings! <= 0.5,
  storage: (f) => +f.storageArea! >= 1 && +f.storageSide! >= 0.6,
  kitchen: (f) => +f.area! >= 3 && +f.side! >= 1.5,
  firstLight: (f) => {
    const r = +f.ratio!, x = f.minimal || r > 2 ? 4.5 : 5, a = r > 2 && f.litFromShortSide ? +f.area! * (r - 1) : +f.area!;
    return +f.litOpen! + +f.litCovered! + (+f.base! >= maximum[String(f.unit)]! ? +f.litCourt! : 0) >= a / x && +f.overhang! <= +f.height! * 1.5;
  },
  air: (f) => +f.airOpen! + (f.class === '3' || +f.base! >= maximum[String(f.unit)]! ? +f.airCourt! : 0) >= +f.area! * 0.05,
  door: (f) => +f.clearWidth! >= 0.8 && +f.clearHeight! >= 2,
  corridor: (f) => {
    const p = +f.persons!;
    let w = p <= 30 ? 1.1 : 1.2;
    for (let q = p; q > 50; q -= 50) w += 0.15;
    return +f.width! >= w - (+f.lotWidth! <= 8.66 ? 0.1 : 0);
  },
  passage: (f) => +f.width! >= 1 || (+f.lotWidth! <= 8.66 && +f.width! >= 0.95 && +f.doorsClear! >= 0.85),
  stairWidth: (f) => +f.width! >= (f.within === 'dwelling' ? 0.9 : +f.dwellings! <= 4 ? 1 : +f.lotWidth! <= 8.66 ? 1.1 : 1.2),
  steps: (f) => {
    const a = +f.riserHigh!, p = +f.treadLong!;
    return a >= 0.15 && a <= 0.18 && p >= 0.26 && p <= 0.3 && 2 * a + p >= 0.6 && 2 * a + p <= 0.63 && +f.flightRisers! <= (+f.storeysOver! <= 3 ? 21 : 16);
  },
};
