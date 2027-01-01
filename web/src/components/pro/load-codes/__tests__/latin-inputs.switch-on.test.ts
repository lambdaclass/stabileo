import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { setLocale } from '../../../../lib/i18n';
import { codeInputStatus } from '../nav-status';
import EcBasisInput from '../eurocode/EcBasisInput.svelte';
import NecWindInput from '../ecuador/NecWindInput.svelte';
import NecHailInput from '../ecuador/NecHailInput.svelte';
import NecSeismicInput from '../ecuador/NecSeismicInput.svelte';
import NbrBasisInput from '../brazil/NbrBasisInput.svelte';
import NbrWindInput from '../brazil/NbrWindInput.svelte';
import NbrSeismicInput from '../brazil/NbrSeismicInput.svelte';
import NtcBasisInput from '../mexico/NtcBasisInput.svelte';
import NtcWindInput from '../mexico/NtcWindInput.svelte';
import NtcHailInput from '../mexico/NtcHailInput.svelte';
import NtcSeismicInput from '../mexico/NtcSeismicInput.svelte';
import NsrBasisInput from '../colombia/NsrBasisInput.svelte';
import NsrWindInput from '../colombia/NsrWindInput.svelte';
import NsrHailInput from '../colombia/NsrHailInput.svelte';
import NsrSeismicInput from '../colombia/NsrSeismicInput.svelte';
import IsWindInput from '../india/IsWindInput.svelte';
import IsSeismicInput from '../india/IsSeismicInput.svelte';
import PeBasisInput from '../peru/PeBasisInput.svelte';
import PeWindInput from '../peru/PeWindInput.svelte';
import PeSnowInput from '../peru/PeSnowInput.svelte';
import PeSeismicInput from '../peru/PeSeismicInput.svelte';
import BdBasisInput from '../bangladesh/BdBasisInput.svelte';
import BdWindInput from '../bangladesh/BdWindInput.svelte';
import BdSeismicInput from '../bangladesh/BdSeismicInput.svelte';
import PkBasisInput from '../pakistan/PkBasisInput.svelte';
import PkWindInput from '../pakistan/PkWindInput.svelte';
import PkSeismicInput from '../pakistan/PkSeismicInput.svelte';
import IdBasisInput from '../indonesia/IdBasisInput.svelte';
import IdWindInput from '../indonesia/IdWindInput.svelte';
import IdSeismicInput from '../indonesia/IdSeismicInput.svelte';
import ClBasisInput from '../chile/ClBasisInput.svelte';
import ClWindInput from '../chile/ClWindInput.svelte';
import ClSnowInput from '../chile/ClSnowInput.svelte';
import ClIndustrialInput from '../chile/ClIndustrialInput.svelte';
import ClSeismicInput from '../chile/ClSeismicInput.svelte';
import BoBasisInput from '../bolivia/BoBasisInput.svelte';
import BoWindInput from '../bolivia/BoWindInput.svelte';
import BoSeismicInput from '../bolivia/BoSeismicInput.svelte';
import VnBasisInput from '../vietnam/VnBasisInput.svelte';
import VnWindInput from '../vietnam/VnWindInput.svelte';
import VnSeismicInput from '../vietnam/VnSeismicInput.svelte';

const onchange = () => {};
const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'hu', 'id', 'it', 'ja', 'ko', 'nl', 'pl', 'ru', 'tr', 'vi', 'zh'] as const;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PANELS: Array<[string, any, unknown]> = [
  ['EN basis', EcBasisInput, { annex: 'NL' }],
  ['EN basis, no country', EcBasisInput, undefined],
  ['NEC wind', NecWindInput, { speed: 25, exposure: 'C' }],
  ['NEC hail', NecHailInput, { altitudeM: 2800 }],
  ['NEC seismic', NecSeismicInput, { zone: 'V', region: 'sierra', soil: 'D' }],
  ['NBR basis', NbrBasisInput, { table: 'nbr8800' }],
  ['NBR wind', NbrWindInput, { v0: 40, category: 'IV', group: 2 }],
  ['NBR seismic', NbrSeismicInput, { ag: 0.12, site: 'D', use: 'II' }],
  ['NTC basis', NtcBasisInput, { group: 'A' }],
  ['NTC wind', NtcWindInput, { vr: 36, roughness: 'R2', topography: 'T4' }],
  ['NTC hail', NtcHailInput, {}],
  ['NTC seismic', NtcSeismicInput, { zone: 'B', a0: 0.15, c: 0.45, ta: 0.5, tb: 1.5, k: 1, q: 3 }],
  ['NSR basis', NsrBasisInput, { group: 'III' }],
  ['NSR wind', NsrWindInput, { region: 4, exposure: 'C' }],
  ['NSR hail', NsrHailInput, { altitudeM: 2600 }],
  ['NSR seismic', NsrSeismicInput, { municipality: '11001', soil: 'D' }],
  ['IS wind', IsWindInput, { city: 'Chennai', terrain: 3, cyclonic: 'industrial' }],
  ['IS seismic', IsSeismicInput, { town: 'Guwahati', soil: 'III', importance: 'critical' }],
  ['RNE basis', PeBasisInput, { table: 'e090', category: 'A2' }],
  ['RNE wind', PeWindInput, { speedKmh: 100, type: 2 }],
  ['RNE snow', PeSnowInput, { qs: 0.8 }],
  ['RNE seismic', PeSeismicInput, { zone: 3, soil: 'S3', vs30: 300 }],
  ['BNBC basis', BdBasisInput, { category: 'III' }],
  ['BNBC wind', BdWindInput, { location: 'Khulna', exposure: 'C', enclosure: 'partiallyEnclosed' }],
  ['BCP basis', PkBasisInput, { riskCategory: 'IV' }],
  ['BCP wind', PkWindInput, { speedRegion: 'site', V: 55, exposure: 'D', groundElevationM: 1600 }],
  ['BCP seismic', PkSeismicInput, { ss: 1.2, s1: 0.5, siteClass: 'E', systemKey: 'steelSCBF', systemKeyY: 'concreteSMF', periodKey: 'steelEBFBRBF', tl: 6 }],
  ['SNI basis', IdBasisInput, { riskCategory: 'IV' }],
  ['SNI wind', IdWindInput, { V: 40, exposure: 'D', groundElevationM: 700 }],
  ['SNI seismic', IdSeismicInput, { ss: 1.2, s1: 0.5, siteClass: 'B', rockMeasured: true, systemKey: 'steelSCBF', systemKeyY: 'concreteSMF', periodKey: 'steelEBFBRBF', tl: 12 }],
  ['NCh basis', ClBasisInput, { category: 'IV' }],
  ['NCh wind', ClWindInput, { latitudeS: 39.8, altitudeM: 1200, exposure: 'D', useKe: true }],
  ['NCh snow', ClSnowInput, { latitudeS: 34.5, altitudeM: 2800, roof: 'curved', slippery: true }],
  ['NCh seismic', ClSeismicInput, { comuna: 'Biobío/Concepción', site: 'E', system: 'steelScbf', systemY: 'coldFormedS240', tx: 0.4 }],
  ['NCh industrial', ClIndustrialInput, { comuna: 'Biobío/Concepción', site: 'E', system: 'steelBraced', systemY: 'rcWalls', joints: 'bolted', tx: 0.4, storage: true }],
  ['NB basis', BoBasisInput, { category: 'III' }],
  ['NB wind', BoWindInput, { windCity: 'Santa Cruz', exposure: 'D', kzt: 1.2, enclosure: 'partiallyEnclosed' }],
  ['NBDS seismic', BoSeismicInput, { nbdsTown: 'Potosí/Potosí', soil: 'S4', system: 'steelScbf', systemY: 'rcLimitedWalls', structure: 'other', regular: false, topography: 1.2 }],
  ['TCVN basis', VnBasisInput, { consequence: 'C3', exceptional: true }],
  ['TCVN wind', VnWindInput, { windPlace: 'Bình Định/Huyện Vĩnh Thạnh', vnTerrain: 'A', enclosure: 'partiallyEnclosed', windT1x: 1.2 }],
  ['TCVN seismic', VnSeismicInput, { seismicPlace: 'Hà Nội/Quận Ba Đình', groundType: 'D', q: 3, importance: 'IV' }],
  ['BNBC seismic', BdSeismicInput, { location: 'Sylhet', site: 'SE', system: 'D3', systemY: 'C1', structure: 'steelFrames', damping: 3 }],
];

describe.each(PANELS)('%s', (_name, component, value) => {
  it.each(LOCALES)('%s: every label is text, none a key or a placeholder', (locale) => {
    setLocale(locale);
    for (const v of [value, undefined]) {
      const html = render(component, { props: { value: v, onchange } }).body;
      expect(html).not.toMatch(/\bloads\.(nec|nbr|ntc|nsr|is|pe|tr|bd|pk|cl|bo|vn)\.[a-zA-Z]|\{[a-z]+\}/);
    }
  });
});

describe('the previews show the values the plan uses', () => {
  it('NBR 15421: Ca and Cv at 0.12 g on D, interpolated between 0.10 and 0.15 g', () => {
    setLocale('en');
    const html = render(NbrSeismicInput, { props: { value: { ag: 0.12, site: 'D' }, onchange } }).body;
    expect(html).toContain('Ca = 1.56, Cv = 2.32');
    expect(html).toContain('Zone 3');
  });
  it('NBR 15421: zones 0 and 1 hide the structural system', () => {
    setLocale('en');
    expect(render(NbrSeismicInput, { props: { value: { ag: 0.04 }, onchange } }).body).not.toContain('nbr-system');
    expect(render(NbrSeismicInput, { props: { value: { ag: 0.08 }, onchange } }).body).toContain('nbr-system');
  });
  it('NBR 6123: S2 of category IV at 10 m, class A, is 0.860', () => {
    setLocale('en');
    expect(render(NbrWindInput, { props: { value: { v0: 40, category: 'IV' }, onchange } }).body).toContain('0.860');
  });
  it("NTC-Sismo: Q' = 3 and R = 2 give Vo/Wo = 0.0750", () => {
    setLocale('en');
    expect(render(NtcSeismicInput, { props: { value: { zone: 'B', c: 0.45, k: 1, q: 3 }, onchange } }).body).toContain('0.0750');
  });
  it('NTC-Viento: the bands wait for VR', () => {
    setLocale('en');
    expect(render(NtcWindInput, { props: { value: {}, onchange } }).body).not.toContain('ntc-wind-bands');
    expect(render(NtcWindInput, { props: { value: { vr: 36, roughness: 'R2' }, onchange } }).body).toContain('0.674');
  });
  it('Mexico outside its capital: VR in km/h, the air of the site and an FT of its own', () => {
    setLocale('en');
    const html = render(NtcWindInput, { props: { value: { place: 'country', vr: 150 / 3.6, roughness: 'R3', altitudeM: 2000, minTempC: 8, ft: 1.2 }, onchange } }).body;
    expect(html).toContain('value="150"');
    expect(html).toContain('mx-wind-ft');
    expect(html).not.toContain('ntc-wind-alcaldia');
    expect(html).toContain((0.612714 * 1.44).toFixed(3));
    expect(render(NtcWindInput, { props: { value: { place: 'country' }, onchange } }).body).toContain('from the CFE map');
  });
  it('NTC-Viento: a colonia gives VR at the period of the group chosen in the combinations pane', () => {
    setLocale('en');
    const value = { colonia: { alcaldia: 'Álvaro Obregón', name: 'Corpus Christy' } };
    const html = (group: string) => render(NtcWindInput, { props: { value, onchange, codeInputs: { 'ntc23-basis': { group }, 'ntc23-wind': value } } }).body;
    expect(html('A')).toContain('value="39.53"');
    expect(html('B')).toContain('value="35.03"');
    expect(html('B')).toContain('ntc-wind-colonia-vr');
    expect(html('B')).toContain('ntc-wind-bands');
    expect(codeInputStatus('wind', value, { 'ntc23-basis': { group: 'A' } })).toEqual({ symbol: 'VR', value: 39.53, kind: 'speed' });
    expect(codeInputStatus('wind', value)).toEqual({ symbol: 'VR', value: 35.03, kind: 'speed' });
  });
});

describe('BNBC 2020 panels', () => {
  it('a location fills V and the bands show qz of Eq. 6.2.17; the town sets Z and the preview its site and category', () => {
    setLocale('en');
    const wind = render(BdWindInput, { props: { value: { location: 'Dhaka', exposure: 'B' }, onchange } }).body;
    expect(wind).toContain('value="65.7"');
    expect(wind).toContain('bd-wind-bands');
    expect(wind).toContain((0.613 * 2.01 * (10 / 274.32) ** (2 / 9.5) * 0.85 * 65.7 ** 2 / 1000).toFixed(3));
    expect(render(BdWindInput, { props: { value: {}, onchange } }).body).toContain('bd-wind-missing');
    const flat = render(BdWindInput, { props: { value: { location: 'Dhaka', kzt: 0.5 }, onchange } }).body;
    expect(flat, 'V of the town stays while Kzt is refused').toMatch(/value="65\.7"/);
    expect(flat).toContain('bd-wind-missing');
    const quake = render(BdSeismicInput, { props: { value: { location: 'Chittagong', site: 'SC' }, onchange, codeInputs: { 'bnbc2020-basis': { category: 'IV' } } } }).body;
    expect(quake).toContain('Z = 0.28, I = 1.5, S = 1.15');
    expect(quake).toContain('seismic design category D');
    expect(render(BdSeismicInput, { props: { value: { site: 'S2', bnbcZone: 2 }, onchange } }).body).toContain('site-specific study');
    expect(render(BdSeismicInput, { props: { value: {}, onchange } }).body).toContain('bd-seismic-missing');
  });
  it('a stale exposure, zone or damping shows the planner\'s refusal instead of breaking the dialog', () => {
    setLocale('en');
    const wind = render(BdWindInput, { props: { value: { location: 'Dhaka', exposure: 'D' as never }, onchange } }).body;
    expect(wind).toContain('bd-wind-missing');
    expect(wind).not.toContain('bd-wind-bands');
    for (const value of [{ bnbcZone: 5 as never }, { bnbcZone: 2 as const, damping: -6 }]) {
      const quake = render(BdSeismicInput, { props: { value, onchange } }).body;
      expect(quake).toContain('bd-seismic-missing');
      expect(quake).not.toContain('NaN');
      expect(quake).not.toContain('undefined');
    }
  });
  it('the section list reads V of the location, Z of the town, or the zone typed', () => {
    expect(codeInputStatus('wind', { location: 'Barisal' })).toEqual({ symbol: 'V', value: 78.7, kind: 'speed' });
    expect(codeInputStatus('wind', { V: 50 })).toEqual({ symbol: 'V', value: 50, kind: 'speed' });
    expect(codeInputStatus('seismic', { location: 'Sylhet' })).toEqual({ symbol: 'Z', value: 0.36, kind: 'plain' });
    expect(codeInputStatus('seismic', { bnbcZone: 3 })).toEqual({ symbol: 'Z', value: 0.28, kind: 'plain' });
    expect(codeInputStatus('seismic', { zone: 3 })).toEqual({ symbol: 'Z', value: 0.35, kind: 'plain' });
  });
});

describe('BCP 2021 panels', () => {
  it('the region gives V and the bands qz of ASCE 7-16; SS, S1 and the site give Fa, Fv, SDS, SD1 and the category', () => {
    setLocale('en');
    const wind = render(PkWindInput, { props: { value: { exposure: 'C' }, onchange } }).body;
    expect(wind).toContain('value="44.7"');
    expect(wind).toContain('1.042');
    expect(render(PkWindInput, { props: { value: { speedRegion: 'site' }, onchange } }).body).toContain('pk-wind-missing');
    const quake = render(PkSeismicInput, { props: { value: { ss: 1.5, s1: 0.6, siteClass: 'C' }, onchange, codeInputs: {} } }).body;
    expect(quake).toContain('Fa = 1.20, Fv = 1.40; SDS = 1.200, SD1 = 0.560; seismic design category D');
    expect(render(PkSeismicInput, { props: { value: {}, onchange } }).body).toContain('pk-seismic-missing');
  });
  it('the section list reads V of the region and SS', () => {
    expect(codeInputStatus('wind', { speedRegion: 'coast' })).toEqual({ symbol: 'V', value: 120 * 0.44704, kind: 'speed' });
    expect(codeInputStatus('wind', { speedRegion: 'site', V: 60 })).toEqual({ symbol: 'V', value: 60, kind: 'speed' });
    expect(codeInputStatus('seismic', { ss: 1.2, s1: 0.5 })).toEqual({ symbol: 'SS', value: 1.2, kind: 'plain' });
  });
});

describe('SNI 1726 and SNI 1727 panels', () => {
  it('V is typed; SS, S1 and the site give the spectrum of Tables 6 and 7, and rock asks whether it was measured', () => {
    setLocale('en');
    expect(render(IdWindInput, { props: { value: {}, onchange } }).body).toContain('id-wind-missing');
    expect(render(IdWindInput, { props: { value: { V: 44.704, exposure: 'C' }, onchange } }).body).toContain('1.042');
    const quake = (value: object) => render(IdSeismicInput, { props: { value, onchange, codeInputs: {} } }).body;
    expect(quake({ ss: 1.5, s1: 0.6, siteClass: 'E' })).toContain('Fa = 0.80, Fv = 2.00; SDS = 0.800, SD1 = 0.800; seismic design category D');
    expect(quake({ ss: 1.5, s1: 0.6 })).toContain('Fa = 1.20');
    expect(quake({ ss: 1.5, s1: 0.6, siteClass: 'B' })).toContain('Fa = 1.00, Fv = 1.00');
    expect(quake({ ss: 1.5, s1: 0.6, siteClass: 'B', rockMeasured: true })).toContain('Fa = 0.90, Fv = 0.80');
    expect(quake({ siteClass: 'B' })).toContain('id-seismic-rock');
    expect(quake({ siteClass: 'D' })).not.toContain('id-seismic-rock');
    expect(quake({})).toContain('id-seismic-missing');
  });
});

describe('NSR-10 panels', () => {
  it('a municipality opens its department, fills Aa and Av and previews the spectrum', () => {
    setLocale('en');
    const html = render(NsrSeismicInput, { props: { value: { municipality: '11001', soil: 'D' }, onchange } }).body;
    expect(html).toContain('Bogotá D. C. · Aa 0.15 · Av 0.2');
    expect(html).toContain('placeholder="0.15"');
    expect(html).toContain('Fa = 1.50, Fv = 2.00');
    expect(html).toContain('0.563');
    expect(render(NsrSeismicInput, { props: { value: {}, onchange } }).body).toContain('nsr-seismic-missing');
  });
  it('the use group of the combinations pane sets I in the preview', () => {
    setLocale('en');
    const value = { municipality: '11001', soil: 'D' };
    const html = render(NsrSeismicInput, { props: { value, onchange, codeInputs: { 'nsr10-basis': { group: 'IV' }, 'nsr10-seismic': value } } }).body;
    expect(html).toContain('I = 1.5');
    expect(render(NsrBasisInput, { props: { value: { group: 'IV' }, onchange } }).body).toContain('I = 1.5');
  });
  it('wind region and Kz of Tabla B.6.5-3', () => {
    setLocale('en');
    const html = render(NsrWindInput, { props: { value: { region: 4, exposure: 'B' }, onchange } }).body;
    expect(html).toContain('placeholder="33"');
    expect(html).toContain('0.57');
    expect(codeInputStatus('wind', { region: 4 })).toEqual({ symbol: 'V', value: 33, kind: 'speed' });
    expect(codeInputStatus('wind', { region: 4, speed: 30 })?.value).toBe(30);
    expect(codeInputStatus('seismic', { municipality: '05001' })).toEqual({ symbol: 'Aa', value: 0.15, kind: 'plain' });
    expect(codeInputStatus('seismic', { municipality: '05001', aa: 0.3 })?.value).toBe(0.3);
  });
});

describe('the value beside wind and seismic for the Latin American families', () => {
  it('reads V of NEC-15, V0 of NBR 6123 and VR of NTC-Viento', () => {
    expect(codeInputStatus('wind', { speed: 25 })).toEqual({ symbol: 'V', value: 25, kind: 'speed' });
    expect(codeInputStatus('wind', { v0: 40, category: 'IV' })).toEqual({ symbol: 'V0', value: 40, kind: 'speed' });
    expect(codeInputStatus('wind', { vr: 36 })).toEqual({ symbol: 'VR', value: 36, kind: 'speed' });
  });
  it('reads Z of NEC-15, ag of NBR 15421 and c of NTC-Sismo', () => {
    expect(codeInputStatus('seismic', { zone: 'V', region: 'sierra' })).toMatchObject({ symbol: 'Z', value: 0.4 });
    expect(codeInputStatus('seismic', { ag: 0.12, site: 'D' })).toMatchObject({ symbol: 'ag', value: 0.12 });
    expect(codeInputStatus('seismic', { zone: 'B', c: 0.45, k: 1 })).toMatchObject({ symbol: 'c', value: 0.45 });
  });
  it('is null with nothing typed', () => {
    expect(codeInputStatus('seismic', { zone: 'B' })).toBeNull();
    expect(codeInputStatus('wind', { roughness: 'R3' })).toBeNull();
  });
});

describe('IS panels', () => {
  const onchange = () => {};
  it('a city fixes Vb and the bands give Vz = Vb k1 k2 k3 k4', () => {
    setLocale('en');
    const html = render(IsWindInput, { props: { value: { city: 'Chennai', terrain: 2, cyclonic: 'postCyclone' }, onchange } }).body;
    expect(html).toContain('Chennai · 50 m/s');
    expect(html).toContain('65.0');
    expect(render(IsWindInput, { props: { value: {}, onchange } }).body).toContain('is-wind-missing');
  });
  it('a town fixes the zone, the preview gives the plateau before R, and zones III to V hide the non-ductile systems', () => {
    setLocale('en');
    const html = render(IsSeismicInput, { props: { value: { town: 'Bhuj', importance: 'critical' }, onchange } }).body;
    expect(html).toContain('Z = 0.36');
    expect(html).toContain('0.675');
    expect(html).not.toContain('RC ordinary moment frame');
    expect(render(IsSeismicInput, { props: { value: { seismicZone: 'II' }, onchange } }).body).toContain('RC ordinary moment frame');
    expect(render(IsSeismicInput, { props: { value: {}, onchange } }).body).toContain('is-seismic-missing');
  });
  it('shows what the plan refuses: an unknown city or town, an importance out of Table 8, a system the zone no longer allows', () => {
    setLocale('en');
    const wind = render(IsWindInput, { props: { value: { city: 'Atlantis', zone: 44 }, onchange } }).body;
    expect(wind).toContain('is-wind-city-unknown');
    expect(wind).not.toContain('NaN');
    expect(render(IsWindInput, { props: { value: { zone: 45 as never }, onchange } }).body).not.toContain('NaN');
    expect(render(IsSeismicInput, { props: { value: { town: 'Atlantis', seismicZone: 'III' }, onchange } }).body).toContain('is-seismic-town');
    expect(render(IsSeismicInput, { props: { value: { town: 'Bhuj', iGiven: 1.2, importance: 'critical' }, onchange } }).body).toContain('is-seismic-importance');
    const stale = render(IsSeismicInput, { props: { value: { town: 'Bhuj', system: 'rcOmrf' }, onchange } }).body;
    expect(stale).toContain('RC ordinary moment frame');
    expect(stale).toContain('is-system-refused');
    expect(render(IsSeismicInput, { props: { value: { seismicZone: 'II', system: 'rcOmrf' }, onchange } }).body).not.toContain('is-system-refused');
  });
});

describe('RNE panels', () => {
  const onchange = () => {};
  it('the wind bands follow Vh = V (h/10)^0.22, and V is raised to 75 km/h', () => {
    setLocale('en');
    const html = render(PeWindInput, { props: { value: { speedKmh: 100 }, onchange } }).body;
    expect(html).toContain('116.5');
    expect(render(PeWindInput, { props: { value: { speedKmh: 50 }, onchange } }).body).toContain('0.386');
    expect(render(PeWindInput, { props: { value: {}, onchange } }).body).toContain('pe-wind-missing');
  });
  it('a speed or a Qs of zero or less shows the refusal of the plan, not a raised preview', () => {
    setLocale('en');
    const wind = render(PeWindInput, { props: { value: { speedKmh: 0 }, onchange } }).body;
    expect(wind).toContain('pe-wind-positive');
    expect(wind).not.toContain('pe-wind-bands');
    const snow = render(PeSnowInput, { props: { value: { qs: -1 }, onchange } }).body;
    expect(snow).toContain('pe-snow-positive');
    expect(snow).not.toContain('pe-snow-preview');
    expect(render(PeSnowInput, { props: { value: { qs: 0.2 }, onchange } }).body).toContain('pe-snow-preview');
  });
  it('the site preview interpolates S on V̄s30 and takes U from the category of the combinations pane', () => {
    setLocale('en');
    const value = { zone: 4, soil: 'S2', vs30: 450 };
    const html = render(PeSeismicInput, { props: { value, onchange, codeInputs: { 'e060-basis': { category: 'B' }, 'e030-seismic': value } } }).body;
    expect(html).toContain('S = 1.05');
    expect(html).toContain('U = 1.3');
    expect(render(PeSeismicInput, { props: { value: { zone: 4, soil: 'S4' }, onchange } }).body).toContain('site response');
    const cusco = render(PeSeismicInput, { props: { value: { district: 'CUSCO/CUSCO/CUSCO', soil: 'S1' }, onchange } }).body;
    expect(cusco).toContain('Z = 0.25');
    expect(cusco).toContain('WANCHAQ');
  });
});

describe('NCh panels', () => {
  it('the place gives V and the bands of Kd qz; without it the panel asks for latitude and altitude', () => {
    setLocale('en');
    const wind = render(ClWindInput, { props: { value: { latitudeS: 33.45, altitudeM: 570, exposure: 'C' }, onchange } }).body;
    expect(wind).toContain('zone III-A: V = 34 m/s');
    expect(wind).toMatch(/>10<\/td><td[^>]*>0\.601<\/td>/);
    const empty = render(ClWindInput, { props: { value: {}, onchange } }).body;
    expect(empty).toContain('cl-wind-missing');
    expect(empty).not.toContain('cl-wind-bands');
  });
  it('the snow reads the place of the wind and shows pg and pf; a site study wins; a blank cell of Table 1 asks for one', () => {
    setLocale('en');
    const codeInputs = { 'nch432-wind': { latitudeS: 33.45, altitudeM: 570 }, 'nch3171-basis': { category: 'III' } };
    const body = (value: object) => render(ClSnowInput, { props: { value, onchange, codeInputs } }).body;
    expect(body({})).toContain('0.7 · 1 · 1 · 1.1 · 0.25 = 0.193');
    expect(body({})).toContain('placeholder="33.45"');
    expect(body({ pg: 2 })).toContain('· 2 = 1.54');
    expect(body({ latitudeS: 34.5, altitudeM: 2800 })).toContain('prints no value for 34.5° south at 2800 m');
  });
  it('region and commune give the zone, and the zone A₀ and Q₀/P; Freirina has none printed and takes it from the map', () => {
    setLocale('en');
    const body = (value: object) => render(ClSeismicInput, { props: { value, onchange, codeInputs: {} } }).body;
    expect(body({ comuna: 'Valparaíso/Valparaíso', site: 'C' })).toContain('A₀ = 0.4 g, S = 1.05, I = 1: Q₀/P = 0.1470 in X and 0.1470 in Y.');
    expect(body({})).toContain('cl-seismic-missing');
    expect(body({ nchZone: 1, site: 'F' })).not.toContain('cl-seismic-preview');
    expect(body({ nchZone: 3, site: 'B', systemY: 'confinedMasonry' })).toContain('cl-seismic-preview');
  });
  it('NCh 2369: the commune gives Aᵣ and both coefficients, and the joints are asked of steel alone', () => {
    setLocale('en');
    const body = (value: object) => render(ClIndustrialInput, { props: { value, onchange, codeInputs: {} } }).body;
    expect(body({ comuna: 'Biobío/Concepción', site: 'C' })).toContain('Aᵣ = 0.56 g, S = 1.05, I = 1: Q₀/P = 0.5832 in X and 0.5832 in Y; vertical Cᵥ = 0.7056.');
    expect(body({})).toContain('cl-ind-missing');
    expect(body({ nchZone: 1, site: 'F' })).not.toContain('cl-ind-preview');
    expect(body({ nchZone: 1 })).toContain('cl-ind-joints');
    expect(body({ nchZone: 1, system: 'rcWalls' })).not.toContain('cl-ind-joints');
    expect(body({ nchZone: 1, system: 'invertedPendulum' })).not.toContain('cl-ind-uncapped');
  });
  it('the section list reads V of the place and A₀ of the commune', () => {
    const industrial = { comuna: 'Metropolitana de Santiago/Santiago' };
    expect(codeInputStatus('seismic', industrial, { 'nch2369-seismic': industrial })).toEqual({ symbol: 'Ar', value: 0.42, kind: 'plain' });
    expect(codeInputStatus('wind', { latitudeS: 53.16, altitudeM: 30 })).toEqual({ symbol: 'V', value: 44, kind: 'speed' });
    const wind = { exposure: 'B' };
    expect(codeInputStatus('wind', wind, { 'nch432-wind': wind, 'nch431-snow': { latitudeS: 53.16, altitudeM: 30 } }), 'the place typed for the snow').toMatchObject({ value: 44 });
    expect(codeInputStatus('wind', { exposure: 'B' }, { 'nch431-snow': { latitudeS: 53.16, altitudeM: 30 } }), 'the wind of another family').toBeNull();
    expect(codeInputStatus('wind', { place: 'easterIsland' })).toEqual({ symbol: 'V', value: 32, kind: 'speed' });
    expect(codeInputStatus('seismic', { comuna: 'Metropolitana de Santiago/Santiago' })).toMatchObject({ value: 0.3 });
    expect(codeInputStatus('seismic', { nchZone: 1 })).toMatchObject({ value: 0.2 });
  });
});

describe('NB panels', () => {
  it('the city gives V and the bands of qz; without it the panel asks for one', () => {
    setLocale('en');
    const wind = render(BoWindInput, { props: { value: { windCity: 'Cochabamba' }, onchange } }).body;
    expect(wind).toContain('value="44.3"');
    expect(wind).toMatch(/>10<\/td><td[^>]*>1\.02\d<\/td>/);
    const empty = render(BoWindInput, { props: { value: {}, onchange } }).body;
    expect(empty).toContain('bo-wind-missing');
    expect(empty).not.toContain('bo-wind-bands');
  });
  it('department and town give S₀, the soil its Fa and Fv, and the type Ie', () => {
    setLocale('en');
    const body = (value: object, codeInputs = {}) => render(BoSeismicInput, { props: { value, onchange, codeInputs } }).body;
    expect(body({ s0: 0.2, soil: 'S3' }, { 'nb1225002-basis': { category: 'IV' } })).toContain('Fa = 1.20, Fv = 1.92, Ts = 0.80 s: plateau of 0.600 g; Ie = 1.5, seismic design category D.');
    expect(body({ nbdsTown: 'Cochabamba/Cochabamba' })).toContain('bo-seismic-preview');
    expect(body({})).toContain('bo-seismic-missing');
    expect(body({ s0: 0.2, soil: 'S5' })).not.toContain('bo-seismic-preview');
  });
  it('the section list reads V of the city and S₀ of the town', () => {
    expect(codeInputStatus('wind', { windCity: 'Trinidad' })).toEqual({ symbol: 'V', value: 40, kind: 'speed' });
    expect(codeInputStatus('seismic', { nbdsTown: 'Cochabamba/Cochabamba' })).toMatchObject({ symbol: 'S0' });
    expect(codeInputStatus('seismic', { s0: 0.15 })).toMatchObject({ symbol: 'S0', value: 0.15 });
  });
});

describe('TCVN panels', () => {
  it('the class gives γn, and an exceptional building at least 1.2', () => {
    setLocale('en');
    const body = (value: object) => render(VnBasisInput, { props: { value, onchange } }).body;
    expect(body({ consequence: 'C1' })).toContain('γn = 0.87 (Annex H)');
    expect(body({ exceptional: true })).toContain('γn = 1.2 (Annex H)');
  });
  it('the district gives W₀ and V of its zone; without a place or W₀ the panel asks for them', () => {
    setLocale('en');
    const wind = (value: object) => render(VnWindInput, { props: { value, onchange } }).body;
    const row = 'Hà Nội/Huyện Phú Xuyên (các địa danh hành chính còn lại)';
    expect(wind({ windPlace: row })).toContain('value="1.25"');
    expect(wind({ windPlace: row })).toContain('value="50"');
    expect(wind({ w0: 0.95 })).toMatch(/>10<\/td><td[^>]*>1\.00<\/td><td[^>]*>0\.8\d\d<\/td>/);
    expect(wind({})).toContain('vn-wind-missing');
    expect(wind({})).not.toContain('vn-wind-bands');
  });
  it('the district gives agR, the class γI and the ground its plateau', () => {
    setLocale('en');
    const body = (value: object, codeInputs = {}) => render(VnSeismicInput, { props: { value, onchange, codeInputs } }).body;
    expect(body({ seismicPlace: 'Hà Nội/Quận Ba Đình', groundType: 'C', q: 3 }, { 'tcvn2737-basis': { consequence: 'C3' } }))
      .toContain('ag = 0.120 g; S = 1.15, TB = 0.2 s, TC = 0.6 s, TD = 2 s: design plateau of 0.115 g.');
    expect(body({})).toContain('vn-seismic-missing');
    expect(body({ agR: 0.1, groundType: 'C' })).toContain('vn-seismic-missing');
  });
  it('the section list reads the gust and agR of the district', () => {
    expect(codeInputStatus('wind', { windPlace: 'Hà Nội/Huyện Phú Xuyên (các địa danh hành chính còn lại)' })).toEqual({ symbol: 'V3s,50', value: 50, kind: 'speed' });
    expect(codeInputStatus('wind', { w0: 0.95 })).toMatchObject({ symbol: 'W0', value: 0.95 });
    expect(codeInputStatus('seismic', { seismicPlace: 'Hà Nội/Quận Ba Đình' })).toMatchObject({ symbol: 'agR', value: 0.1 });
  });
});
