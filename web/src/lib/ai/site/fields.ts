import { msg, type EngineMessage } from '../../codes/message';
import { CIRSOC102_CITY_SPEED } from '../../codes/cirsoc102/cities';
import { argentineSpeed, bangladeshiSeismicTown, bangladeshiWindTown, bolivianTown, bolivianWindCity, chileanCommune, colombianMunicipality, indianCity, indianTown, peruvianDistrict, vietnameseSeismicPlace, vietnameseWindPlace } from './places';

export type SiteValue = number | string;
export type SiteRole = 'basis' | 'wind' | 'snow' | 'seismic';

/** One value a code reads off the place, and how the assistant gives it. */
export interface SiteField {
  role: SiteRole;
  /** The field of the code's own input. */
  key: string;
  /** The tool parameter; codes that read the same value share it. */
  param: string;
  /** A symbol of the code, or a word of the interface. */
  label: EngineMessage | string;
  description: string;
  options?: readonly SiteValue[];
  /** What each option is called on screen, when its value is not the code's own name: a key ending in the value. */
  optionKey?: string;
  range?: readonly [number, number];
  integer?: boolean;
  unit?: string;
  /** Read by the code when nobody gives it. */
  fallback?: SiteValue;
  /** The code cannot load the building without it. */
  required?: boolean;
  /** The code's own table of places: what it finds stands over what the assistant read. */
  find?: (place: string) => string | undefined;
  /** The values that table gives, which are then not read from the assistant. */
  gives?: readonly string[];
  /** The value the code in force has at the place for one read off an earlier edition; any other comes back as it is. */
  current?: (place: string, v: number) => number;
  /** A factor from the parameter's unit to the code's. */
  scale?: number;
}

const wind = (key: string, range: readonly [number, number], source: string, more: Partial<SiteField> = {}): SiteField => ({
  role: 'wind', key, param: 'wind_speed_m_s', label: msg('ai.site.f.windSpeed'), unit: 'm/s', range, required: true,
  description: `${source}, in m/s (never mph or km/h). The person sees it marked as your reading, to check on the map`, ...more,
});
const terrain = (key: string, options: readonly SiteValue[], fallback: SiteValue, description: string): SiteField =>
  ({ role: 'wind', key, param: 'terrain', label: msg('ai.site.f.terrain'), options, fallback, description: `${description}. Default ${fallback}` });
const altitude = (role: SiteRole, key: string, more: Partial<SiteField> = {}): SiteField =>
  ({ role, key, param: 'altitude_m', label: msg('ai.site.f.altitude'), unit: 'm', range: [0, 5500], description: 'Site altitude above sea level, m', ...more });
const latitudeS = (role: SiteRole, source: string): SiteField =>
  ({ role, key: 'latitudeS', param: 'latitude_s_deg', label: msg('ai.site.f.latitudeS'), unit: '°', range: [17, 57], required: true, description: `Latitude of the site in degrees south, positive (Santiago 33.45). ${source}` });
const groundSnow = (key: string, source: string, range: readonly [number, number] = [0, 25]): SiteField =>
  ({ role: 'snow', key, param: 'ground_snow_kn_m2', label: msg('ai.site.f.groundSnow'), unit: 'kN/m²', range, required: true, description: `${source}, kN/m² (never psf); 0 where it does not snow` });
const soil = (key: string, options: readonly SiteValue[], fallback: SiteValue, table: string): SiteField =>
  ({ role: 'seismic', key, param: 'soil', label: msg('ai.site.f.soil'), options, fallback, description: `Site class, ${table}: ${fallback} unless the soil study says otherwise. Default ${fallback}` });
const use = (role: SiteRole, key: string, options: readonly SiteValue[], fallback: SiteValue, description: string): SiteField =>
  ({ role, key, param: 'importance', label: msg('ai.site.f.importance'), options, fallback, description: `${description}. Default ${fallback}, an ordinary industrial or storage building` });
const acceleration = (key: string, param: string, label: string, description: string, range: readonly [number, number]): SiteField =>
  ({ role: 'seismic', key, param, label, unit: 'g', range, required: true, description: `${description}, in g` });

const ARGENTINE_SPEEDS = Object.entries(CIRSOC102_CITY_SPEED).map(([city, [, v]]) => `${city.replace(/ \(.*/, '')} ${v}`).join(', ');

const RISK = ['I', 'II', 'III', 'IV'] as const;
const ASCE_RISK = 'Risk Category, Table 1.5-1: II ordinary, III large occupancies, IV essential';

export const SITE_FIELDS: Readonly<Record<string, readonly SiteField[]>> = {
  'cirsoc102-2025': [
    wind('basicSpeed', [20, 90], `Basic wind speed V of CIRSOC 102-2025, Figuras 1.5-1 A to D, never the one of CIRSOC 102-2005, which is lower (Buenos Aires 45). Risk Category II: ${ARGENTINE_SPEEDS}. Elsewhere, read Figura 1.5-1A, which is 1.225 times the 2005 speed. Category I takes 0.933 of it, III and IV 1.073`, { current: argentineSpeed }),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Terrain exposure, §1.6.3: B urban or wooded with closely spaced obstructions; C open terrain with scattered obstructions (the usual industrial park or rural site); D flat unobstructed coast. Default C' },
    altitude('wind', 'siteAltitudeM', { fallback: 0, description: 'Site altitude above sea level, m (K_e, §1.12). Default 0' }),
  ],
  'cirsoc104-2005': [{ ...groundSnow('pg', 'Ground snow load pg from CIRSOC 104-2005 Tablas 1.1 to 1.15 for the place (Patagonia and the Andes; most of the country has none)'), required: false, fallback: 0 }],
  'inpres103-2018': [
    { role: 'seismic', key: 'zone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: [0, 1, 2, 3, 4], integer: true, required: true, description: 'INPRES-CIRSOC 103 zone of the department, Anexo A (e.g. Buenos Aires 0, Mendoza and San Juan 4). The person sees it marked as your reading' },
    soil('site', ['SA', 'SB', 'SC', 'SD', 'SE'], 'SD', 'Tabla 2.2'),
    { role: 'seismic', key: 'destinationGroup', param: 'group', label: msg('ai.site.f.importance'), options: ['Ao', 'A', 'B', 'C'], fallback: 'B', description: 'Destination group, §2.4: B for an industrial or storage building (default), A for essential or crowded buildings' },
  ],
  'asce7-22-wind': [
    wind('V', [35, 95], 'Basic wind speed V from ASCE 7-22 Figure 26.5-1 for the place and Risk Category (115 mph is 51 m/s)'),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure category, §26.7: B urban, suburban or wooded; C open terrain with scattered obstructions; D flat unobstructed coast. Default C' },
    altitude('wind', 'groundElevationM', { fallback: 0, description: 'Ground elevation above sea level, m (Ke, §26.9). Default 0' }),
    use('wind', 'riskCategory', RISK, 'II', ASCE_RISK),
  ],
  'asce7-22-snow': [groundSnow('pg', 'Ground snow load pg from ASCE 7-22 Figure 7.2-1 for the place and Risk Category'), use('snow', 'riskCategory', RISK, 'II', ASCE_RISK)],
  'asce7-22-seismic': [
    acceleration('sds', 'sds_g', 'S_DS', 'Design spectral acceleration SDS at short periods for the place and site class (ASCE Hazard Tool)', [0, 3]),
    acceleration('sd1', 'sd1_g', 'S_D1', 'Design spectral acceleration SD1 at 1 s for the place and site class', [0, 3]),
    acceleration('s1', 's1_g', 'S₁', 'Mapped MCER acceleration S1 at 1 s', [0, 3]),
    { role: 'seismic', key: 'tl', param: 'tl_s', label: 'T_L', unit: 's', range: [2, 20], required: true, description: 'Long-period transition period TL, s, from the maps of Chapter 22 (4 to 16)' },
    soil('siteClass', ['A', 'B', 'BC', 'C', 'CD', 'D', 'DE', 'E'], 'D', 'Table 20.2-1'),
    use('seismic', 'riskCategory', RISK, 'II', ASCE_RISK),
  ],
  'en1991-1-4': [
    wind('vb0', [18, 60], 'Fundamental basic wind velocity vb,0 from the National Annex map of the country for the place'),
    terrain('terrain', ['0', 'I', 'II', 'III', 'IV'], 'II', 'Terrain category, EN 1991-1-4 Table 4.1: 0 open sea coast, I flat without obstacles, II low vegetation and isolated obstacles, III suburbs, villages or forest, IV city centres'),
  ],
  'en1991-1-3': [groundSnow('sk', 'Characteristic ground snow load sk from the National Annex map of the country, for the place and its altitude'), altitude('snow', 'altitude', { fallback: 0 })],
  'en1998-1': [
    acceleration('agR', 'ground_acceleration_g', 'a_gR', 'Reference peak ground acceleration agR on rock from the national map for the place; 0 where the country asks for no seismic design', [0, 0.8]),
    soil('groundType', ['A', 'B', 'C', 'D', 'E'], 'C', 'EN 1998-1 Table 3.1'),
    { role: 'seismic', key: 'spectrumType', param: 'spectrum_type', label: msg('ai.site.f.spectrumType'), options: [1, 2], integer: true, fallback: 1, description: 'Elastic spectrum: 1, or 2 where the earthquakes that govern the hazard have a surface magnitude up to 5.5. Default 1' },
    use('seismic', 'importance', ['I', 'II', 'III', 'IV'], 'II', 'Importance class, EN 1998-1 Table 4.3'),
  ],
  'en1991-1-4-uk': [
    wind('vbMap', [18, 40], 'vb,map from Figure NA.1 of the UK National Annex for the place (21 to 31), before the altitude factor'),
    altitude('wind', 'altitude', { required: true, description: 'Site altitude above sea level, m: it raises the wind speed (NA.2.5) and the snow' }),
    terrain('terrain', ['0', 'I', 'II', 'III', 'IV'], 'II', 'Terrain category, EN 1991-1-4 Table 4.1: 0 sea, I and II country, III suburbs, IV town centres'),
  ],
  'en1991-1-3-uk': [
    { role: 'snow', key: 'zone', param: 'snow_zone', label: msg('ai.site.f.snowZone'), range: [1, 7], required: true, description: 'Snow zone number Z for the place, Figure NA.1 of the UK National Annex to EN 1991-1-3' },
    altitude('snow', 'altitude', { required: true }),
  ],
  'ts498-1997-snow': [
    { role: 'snow', key: 'zone', param: 'snow_zone', label: msg('ai.site.f.snowZone'), options: ['I', 'II', 'III', 'IV'], required: true, description: 'Snow zone of the province, TS 498 Çizelge 4' },
    altitude('snow', 'altitudeM', { required: true }),
  ],
  tbdy2018: [
    acceleration('ss', 'ss_g', 'S_S', 'Short-period map spectral acceleration SS for the place, ground motion level DD-2 (AFAD map)', [0, 4]),
    acceleration('s1', 's1_g', 'S₁', 'Map spectral acceleration S1 at 1 s for the place, DD-2 (AFAD map)', [0, 2]),
    soil('soil', ['ZA', 'ZB', 'ZC', 'ZD', 'ZE'], 'ZD', 'TBDY 2018 Tablo 16.1'),
    { role: 'seismic', key: 'bks', param: 'importance', label: msg('ai.site.f.importance'), options: [1, 2, 3], integer: true, fallback: 3, description: 'Building use class BKS, TBDY Tablo 3.1: 1 essential, 2 crowded, 3 the others. Default 3' },
  ],
  'nec15-wind': [
    wind('speed', [21, 60], 'Instantaneous maximum wind speed for the place, NEC-SE-CG §3.2.4, not below 21', { fallback: 21, required: false }),
    { ...terrain('exposure', ['A', 'B', 'C'], 'A', 'Terrain, NEC-SE-CG Tabla 5: A open, rural or facing the sea; B suburban with low obstructions; C urban with tall buildings') },
  ],
  'nec15-hail': [altitude('snow', 'altitudeM', { required: true, description: 'Site altitude, m above sea level: it sets the hail load of the highlands and the roof live load' })],
  'nec15-seismic': [
    { role: 'seismic', key: 'zone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: ['I', 'II', 'III', 'IV', 'V', 'VI'], required: true, description: 'Seismic zone of the canton, NEC-SE-DS Figura 1 and its table (Quito V, Guayaquil V, Esmeraldas VI)' },
    { role: 'seismic', key: 'region', param: 'region', label: msg('ai.site.f.region'), options: ['coast', 'sierra', 'east'], optionKey: 'loads.nec.seismic.region.', required: true, description: 'Region of the spectrum amplification: coast (except Esmeraldas), sierra (with Esmeraldas and Galápagos), east (Oriente)' },
    soil('soil', ['A', 'B', 'C', 'D', 'E'], 'D', 'NEC-SE-DS Tabla 2'),
    { role: 'seismic', key: 'importance', param: 'importance', label: msg('ai.site.f.importance'), options: [1, 1.3, 1.5], fallback: 1, description: 'Importance factor, NEC-SE-DS Tabla 6: 1.5 essential, 1.3 special occupancy, 1 the others. Default 1' },
  ],
  'nbr6123-wind': [
    wind('v0', [30, 55], 'Basic wind speed V0 from the isopleth map of NBR 6123 for the place (São Paulo 40, Porto Alegre 45, Salvador 30)'),
    terrain('category', ['I', 'II', 'III', 'IV', 'V'], 'II', 'Terrain category, NBR 6123: I sea or lakes, II open flat terrain, III farmland with hedges and low buildings, IV suburbs and industrial areas densely built, V city centres'),
    { role: 'wind', key: 'group', param: 'importance', label: msg('ai.site.f.importance'), options: [1, 2, 3, 4], integer: true, fallback: 3, description: 'Statistical group of S3, NBR 6123 Tabela 4: 1 essential, 2 crowded, 3 houses, commerce and industry, 4 without people. Default 3' },
  ],
  'nbr15421-seismic': [
    acceleration('ag', 'ground_acceleration_g', 'a_g', 'Horizontal characteristic acceleration ag from the map of NBR 15421 for the place (0.025 or less in zone 0, most of the country)', [0, 0.2]),
    soil('site', ['A', 'B', 'C', 'D', 'E'], 'D', 'NBR 15421 Tabela 2'),
  ],
  'ntc23-wind': [
    { role: 'wind', key: 'place', param: 'wind_region', label: msg('ai.site.f.region'), options: ['cdmx', 'country'], optionKey: 'loads.ntc.wind.place.', fallback: 'cdmx', required: true, description: 'cdmx: Mexico City, by NTC-Viento 2023; country: anywhere else in Mexico, by the CFE method as INIFED prints it' },
    wind('vr', [15, 90], 'Regional 3 s gust speed VR for the place. Mexico City: NTC-Viento 2023, 50-year return period, about 30 to 36. Elsewhere: the CFE map, 200-year return period (it prints km/h: divide by 3.6)'),
    altitude('wind', 'altitudeM'),
    { ...terrain('roughness', ['R1', 'R2', 'R3', 'R4'], 'R2', 'Roughness, NTC-Viento Tabla 3.1.3.1: R1 open flat, R2 farmland with few obstructions, R3 suburbs, R4 centres of large cities') },
  ],
  'ntc23-seismic': [
    { role: 'seismic', key: 'zone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: ['A', 'B', 'C'], required: true, description: 'Geotechnical zone of Mexico City the spectrum is of: A hills, B transition, C lake' },
    acceleration('a0', 'a0_g', 'a₀', 'Ground acceleration a0 of the design spectrum at the site (SASID)', [0, 1]),
    acceleration('c', 'c_g', 'c', 'Plateau c of the design spectrum at the site (SASID)', [0, 2.5]),
    { role: 'seismic', key: 'ta', param: 'ta_s', label: 'T_a', unit: 's', range: [0.05, 4], required: true, description: 'Start of the spectrum plateau Ta, s' },
    { role: 'seismic', key: 'tb', param: 'tb_s', label: 'T_b', unit: 's', range: [0.1, 6], required: true, description: 'End of the spectrum plateau Tb, s' },
    { role: 'seismic', key: 'k', param: 'k_spectrum', label: 'k', range: [0.1, 1.5], required: true, description: 'Spectrum parameter k at the site (SASID)' },
  ],
  'ntc23-basis': [{ role: 'basis', key: 'group', param: 'importance', label: msg('ai.site.f.importance'), options: ['A', 'B'], fallback: 'B', description: 'Group of the building, RCDF: A essential or crowded, B the others. Default B' }],
  'is875-3-wind': [
    { ...wind('zone', [33, 55], 'Basic wind speed Vb, IS 875 Part 3 Figure 1: one of 33, 39, 44, 47, 50 or 55'), options: [33, 39, 44, 47, 50, 55] },
    { role: 'wind', key: 'city', param: 'place', label: msg('ai.site.f.city'), description: '', find: indianCity, gives: ['zone'] },
    terrain('terrain', [1, 2, 3, 4], 2, 'Terrain category, IS 875 Part 3 §6.3.2.1: 1 open sea coast or flat plains, 2 open terrain with scattered obstructions, 3 towns and wooded areas, 4 large city centres'),
    { role: 'wind', key: 'structureClass', param: 'wind_class', label: msg('ai.site.f.importance'), options: ['general', 'important', 'lowHazard'], optionKey: 'loads.is.wind.class.', fallback: 'general', description: 'Class of structure for k1, Table 1. Default general' },
  ],
  'is1893-seismic': [
    { role: 'seismic', key: 'seismicZone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: ['II', 'III', 'IV', 'V'], required: true, description: 'Seismic zone of the place, IS 1893 Part 1 Figure 1 and Annex E' },
    { role: 'seismic', key: 'town', param: 'place', label: msg('ai.site.f.city'), description: '', find: indianTown, gives: ['seismicZone'] },
    soil('soil', ['I', 'II', 'III'], 'II', 'IS 1893 Table 4 (I rock or hard, II medium, III soft)'),
    { ...use('seismic', 'importance', ['critical', 'crowded', 'other'], 'other', 'Importance, IS 1893 Table 8'), optionKey: 'loads.is.seismic.importance.' },
  ],
  'nsr10-basis': [use('basis', 'group', ['I', 'II', 'III', 'IV'], 'I', 'Use group, NSR-10 A.2.5: IV indispensable, III community service, II special occupancy, I normal')],
  'nsr10-wind': [
    { role: 'wind', key: 'region', param: 'wind_region', label: msg('ai.site.f.windRegion'), options: [1, 2, 3, 4, 5], integer: true, required: true, description: 'Wind region of the place, NSR-10 Figura B.6.4-1: 1 is 17 m/s, 2 is 22, 3 is 28, 4 is 33 and 5 is 36' },
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure, NSR-10 B.6.5.6: B urban or wooded, C open terrain with scattered obstructions, D flat unobstructed coast. Default C' },
  ],
  'nsr10-hail': [altitude('snow', 'altitudeM', { required: true, description: 'Site altitude, m above sea level: above 2000 m the roof carries hail' })],
  'nsr10-seismic': [
    { role: 'seismic', key: 'municipality', param: 'place', label: msg('ai.site.f.city'), description: '', find: colombianMunicipality, gives: ['aa', 'av'] },
    acceleration('aa', 'aa_g', 'A_a', 'Aa of the municipality, NSR-10 Apéndice A-4 (the app reads its own table when it finds the municipality)', [0.05, 0.5]),
    acceleration('av', 'av_g', 'A_v', 'Av of the municipality, NSR-10 Apéndice A-4', [0.05, 0.5]),
    soil('soil', ['A', 'B', 'C', 'D', 'E'], 'D', 'NSR-10 Tabla A.2.4-1'),
  ],
  'e060-basis': [{ role: 'basis', key: 'category', param: 'importance', label: msg('ai.site.f.importance'), options: ['A2', 'B', 'C'], fallback: 'C', description: 'Category of the building, E.030 Tabla 7: A2 essential, B important, C common. Default C' }],
  'e020-wind': [wind('speedKmh', [15, 55], 'Wind speed at 10 m for the place from the wind map of E.020 Annex 2, converted from km/h to m/s, not below 20.8 (75 km/h)', { scale: 3.6 })],
  'e020-snow': [{ ...groundSnow('qs', 'Basic ground snow load Qs, E.020 §11.2, at least 0.4 where it snows (the high Andes)'), required: false, fallback: 0 }],
  'e030-seismic': [
    { role: 'seismic', key: 'zone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: [1, 2, 3, 4], integer: true, required: true, description: 'Seismic zone of the district, E.030 Annex II (the coast is 4)' },
    { role: 'seismic', key: 'district', param: 'place', label: msg('ai.site.f.city'), description: '', find: peruvianDistrict, gives: ['zone'] },
    soil('soil', ['S0', 'S1', 'S2', 'S3'], 'S2', 'E.030 §12'),
  ],
  'bnbc2020-basis': [use('basis', 'category', ['I', 'II', 'III', 'IV'], 'II', 'Occupancy category, BNBC 2020 Table 6.1.1: I low hazard, II ordinary, III assembly, schools and health care, IV essential')],
  'bnbc2020-wind': [
    { role: 'wind', key: 'location', param: 'place', label: msg('ai.site.f.city'), description: '', find: bangladeshiWindTown, gives: ['V'] },
    wind('V', [38, 85], 'Basic wind speed V of the place, BNBC 2020 Table 6.2.8 or Figure 6.2.1 (e.g. Dhaka 65.7)'),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['A', 'B', 'C'], fallback: 'B', description: 'Exposure, BNBC Sec 2.4.6.3: A urban and suburban, B open terrain (the usual industrial site, and water in cyclone-prone regions), C flat unobstructed areas. Default B' },
  ],
  'bnbc2020-seismic': [
    { role: 'seismic', key: 'location', param: 'place', label: msg('ai.site.f.city'), description: '', find: bangladeshiSeismicTown, gives: ['bnbcZone'] },
    { role: 'seismic', key: 'bnbcZone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: [1, 2, 3, 4], integer: true, required: true, description: 'Seismic zone of the place, BNBC 2020 Figure 6.2.24 and Table 6.2.15: 1 is Z = 0.12, 2 is 0.20 (Dhaka), 3 is 0.28 (Chittagong), 4 is 0.36 (Sylhet)' },
    soil('site', ['SA', 'SB', 'SC', 'SD', 'SE'], 'SD', 'BNBC Table 6.2.13'),
  ],
  'bcp2021-basis': [use('basis', 'riskCategory', RISK, 'II', ASCE_RISK)],
  'bcp2021-wind': [
    { role: 'wind', key: 'speedRegion', param: 'wind_region', label: msg('ai.site.f.windRegion'), options: ['interior', 'coast', 'site'], fallback: 'interior', description: 'BCP 2021 Section 1609.3: interior parts of Pakistan take 100 mph, the coastline 120 mph; site only for mountainous terrain and gorges, with the site value in wind_speed_m_s. Default interior' },
    { ...wind('V', [30, 85], 'Basic wind speed of a mountainous or gorge site (wind_region site only), from site-specific data'), required: false },
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure, ASCE 7-16 Section 26.7: B urban or wooded, C open terrain with scattered obstructions, D flat unobstructed coast. Default C' },
    altitude('wind', 'groundElevationM', { fallback: 0, description: 'Ground elevation above sea level, m (Ke, ASCE 7-16 Table 26.9-1). Default 0' }),
  ],
  'bcp2021-seismic': [
    acceleration('ss', 'ss_g', 'S_S', 'SS of the place from BCP 2021 Figure 1613.2.1(1), 2 % in 50 years', [0, 3]),
    acceleration('s1', 's1_g', 'S_1', 'S1 of the place from BCP 2021 Figure 1613.2.1(2)', [0, 1.5]),
    soil('siteClass', ['A', 'B', 'C', 'D', 'E'], 'D', 'ASCE 7-16 Chapter 20 (BCP 2021 Section 1613.2.2)'),
  ],
  'sni1726-basis': [use('basis', 'riskCategory', RISK, 'II', 'Risk Category, SNI 1726:2019 Tabel 3: II ordinary, III large occupancies, IV essential')],
  'sni1727-wind': [
    wind('V', [20, 85], "Basic wind speed of the place for the building's Risk Category. SNI 1727:2020 prints no map: it comes from the Indonesian wind map book or the local authority"),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure, SNI 1727:2020 Section 26.7: B urban or wooded, C open terrain with scattered obstructions, D flat unobstructed coast. Default C' },
    altitude('wind', 'groundElevationM', { fallback: 0, description: 'Ground elevation above sea level, m (Ke, SNI 1727:2020 Tabel 26.9-1). Default 0' }),
  ],
  'sni1726-seismic': [
    acceleration('ss', 'ss_g', 'S_S', 'SS of the place from SNI 1726:2019 Gambar 15 or rsa.ciptakarya.pu.go.id', [0, 3]),
    acceleration('s1', 's1_g', 'S_1', 'S1 of the place from SNI 1726:2019 Gambar 16', [0, 1.5]),
    { role: 'seismic', key: 'tl', param: 'tl_s', label: 'T_L', unit: 's', range: [6, 20], fallback: 20, description: 'Long-period transition period TL, s, from SNI 1726:2019 Gambar 20 (6 to 20; Java 20). Default 20, the largest' },
    soil('siteClass', ['A', 'B', 'C', 'D', 'E'], 'E', 'SNI 1726:2019 Tabel 5 without the S (SD is D)'),
  ],
  'nch3171-basis': [use('basis', 'category', RISK, 'II', 'Occupancy category, NCh 433:2026 Tabla 3: II ordinary, III schools, prisons and crowds, IV hospitals and emergency services')],
  'nch432-wind': [
    latitudeS('wind', 'NCh 432:2025 Tabla 1 reads V from it and the altitude'),
    altitude('wind', 'altitudeM', { required: true }),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure, NCh 432:2025 5.5.3: B urban, suburban or wooded, C open terrain with scattered obstructions, D flat unobstructed terrain and water. Default C' },
  ],
  'nch431-snow': [
    latitudeS('snow', 'NCh 431:2010 Tabla 1 reads the ground snow from it and the altitude'),
    altitude('snow', 'altitudeM', { required: true }),
    { ...groundSnow('pg', 'Ground snow of a site study. Leave it out: NCh 431 Tabla 1 gives it from latitude and altitude, except high in the Andes where it prints no value'), required: false },
  ],
  'nch433-seismic': [
    { role: 'seismic', key: 'nchZone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: [1, 2, 3], integer: true, required: true, description: 'Seismic zone of the commune, NCh 433:2026 Tabla 1 (the coast is mostly 3, the Andes 1 or 2)' },
    { role: 'seismic', key: 'comuna', param: 'place', label: msg('ai.site.f.city'), description: '', find: chileanCommune, gives: ['nchZone'] },
    soil('site', ['A', 'B', 'C', 'D', 'E'], 'D', 'NCh 433:2026 Tabla 2'),
  ],
  'nch2369-seismic': [
    { role: 'seismic', key: 'nchZone', param: 'seismic_zone', label: msg('ai.site.f.seismicZone'), options: [1, 2, 3], integer: true, required: true, description: 'Seismic zone of the commune, NCh 2369:2025 Tabla 2 (the coast is mostly 3, the Andes 1 or 2)' },
    { role: 'seismic', key: 'comuna', param: 'place', label: msg('ai.site.f.city'), description: '', find: chileanCommune, gives: ['nchZone'] },
    soil('site', ['A', 'B', 'C', 'D', 'E'], 'D', 'NCh 2369:2025 Tabla 4'),
  ],
  'nb1225002-basis': [use('basis', 'category', RISK, 'II', 'Structure type, NBDS 2023 Artículo 8: II ordinary, III schools, crowds and public services, IV hospitals and emergency services')],
  'nb1225003-wind': [
    { role: 'wind', key: 'windCity', param: 'place', label: msg('ai.site.f.city'), description: '', find: bolivianWindCity, gives: ['V'] },
    wind('V', [20, 60], 'Basic wind speed V, 3 s gust of 50 years. APNB 1225003-1 Tabla 5.3 gives Cochabamba 44.3, La Paz 29.5, Oruro 29.4, Potosí 30.2, Santa Cruz 42.6, Sucre 32.4, Tarija 24, Trinidad 40 and Cobija 26.5; elsewhere take the nearest of them'),
    { role: 'wind', key: 'exposure', param: 'exposure', label: msg('autoLoad.windExposure'), options: ['B', 'C', 'D'], fallback: 'C', description: 'Exposure, APNB 1225003-1 5.5.1: B urban, suburban or wooded, C open terrain with scattered obstructions, D flat and unobstructed facing open water. Default C' },
  ],
  'nbds2023-seismic': [
    { role: 'seismic', key: 'nbdsTown', param: 'place', label: msg('ai.site.f.city'), description: '', find: bolivianTown, gives: ['s0'] },
    acceleration('s0', 's0_g', 'S_0', 'Peak ground acceleration S0 of the place, 475 years, NBDS 2023 Figura 3 (the app reads its own table when it finds the town; Cochabamba 0.224)', [0.01, 0.6]),
    soil('soil', ['S0', 'S1', 'S2', 'S3', 'S4'], 'S3', 'NBDS 2023 Tabla 2'),
  ],
  'tcvn2737-basis': [use('basis', 'consequence', ['C1', 'C2', 'C3'], 'C2', 'Consequence class of the building, QCVN 03:2022: C1 low (sheds, small stores), C2 ordinary, C3 high (hospitals, crowds, very tall buildings)')],
  'tcvn2737-wind': [
    { role: 'wind', key: 'windPlace', param: 'place', label: msg('ai.site.f.city'), description: '', find: vietnameseWindPlace, gives: ['w0'] },
    { role: 'wind', key: 'w0', param: 'wind_pressure_kn_m2', label: 'W₀', unit: 'kN/m²', range: [0.4, 2.5], required: true, description: 'Basic wind pressure W0, kN/m², of the wind zone of the district, QCVN 02:2022 Table 5.1 (the app reads its own table when it finds the district): zone I 0.65, II 0.95 (Hà Nội, TP Hồ Chí Minh), III 1.25 (Đà Nẵng), IV 1.55, V 1.85' },
    terrain('vnTerrain', ['A', 'B', 'C'], 'B', 'Terrain, TCVN 2737:2023 Table 8: A open (sea shore, lakes, flat land without obstacles), B fairly open (villages, sparse woods, obstacles up to 10 m), C sheltered (city, dense forest)'),
  ],
  'tcvn9386-seismic': [
    { role: 'seismic', key: 'seismicPlace', param: 'place', label: msg('ai.site.f.city'), description: '', find: vietnameseSeismicPlace, gives: ['agR', 'spectrumType'] },
    acceleration('agR', 'ground_acceleration_g', 'a_gR', 'Reference peak ground acceleration agR on ground type A, QCVN 02:2022 Table 6.1, for the district (the app reads its own table when it finds it; Hà Nội 0.08 to 0.12, TP Hồ Chí Minh 0.06)', [0, 0.4]),
    { role: 'seismic', key: 'spectrumType', param: 'spectrum_type', label: msg('ai.site.f.spectrumType'), options: [1, 2], integer: true, fallback: 1, description: 'TCVN 9386-1 Annex E: 1 in the northern and central provinces, 2 from Đắk Lắk and Khánh Hòa to the south. Default 1' },
    soil('groundType', ['A', 'B', 'C', 'D', 'E'], 'C', 'TCVN 9386-1 Table 3.1'),
  ],
};
