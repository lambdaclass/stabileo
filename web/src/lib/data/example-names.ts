/**
 * The names an example brings, in the language the app is in.
 *
 * The code examples are written in Spanish and most fixtures in English, so a gallery model
 * opened in any language showed "Galpón simple", "Cargas permanentes" or "Dead Load" in its tab,
 * its load cases, its materials, the combinations built from them, the report and the workbook.
 * The project takes the gallery's own title, and the case, material and section names the
 * examples use are read through keys. A name this table does not know is left as written.
 */
import { namesDirection } from '../axes/frame';
import { modelStore } from '../store/model.svelte';
import { t, tp } from '../i18n';

type Rename = (name: string) => string | null;

const exact = (table: Record<string, string>): Rename => (name) => (name in table ? t(table[name]!) : null);
const pattern = (re: RegExp, key: string, param: string): Rename => (name) => {
  const m = re.exec(name);
  return m ? tp(key, { [param]: m[1]! }) : null;
};
const first = (...rules: Rename[]): Rename => (name) => {
  for (const r of rules) { const v = r(name); if (v !== null) return v; }
  return null;
};

const CASE = first(
  exact({
    'Cargas permanentes': 'exData.case.dead', 'Dead Load': 'exData.case.dead',
    'Sobrecarga de uso': 'exData.case.live', 'Live Load': 'exData.case.live',
    'Sobrecarga de cubierta': 'exData.case.roofLive', 'Roof Live Load': 'exData.case.roofLive', 'Roof live load': 'exData.case.roofLive',
    'Viento X': 'exData.case.windX', 'Viento X (succión interior)': 'exData.case.windXSuction', 'Viento Y': 'exData.case.windY', 'Wind': 'exData.case.wind',
    'Wind +X': 'exData.case.windPlusX', 'Wind −X': 'exData.case.windMinusX', 'Wind +Y': 'exData.case.windPlusY',
    'Sismo X': 'exData.case.seismicX', 'Seismic +X': 'exData.case.seismicPlusX',
    'Nieve': 'exData.case.snow', 'Peso propio': 'exData.case.selfWeight', 'Crane': 'exData.case.crane',
    'Superimposed dead (screed+finish+partitions)': 'exData.case.superimposedDead',
    'Residential (living/bedroom/kitchen) 2.0 kN/m²': 'exData.case.residential',
    'Corridor & stairs 3.0 kN/m²': 'exData.case.corridors',
    'Cantilevered balcony 3.0 kN/m²': 'exData.case.balconies',
    'Roof 1.0 kN/m²': 'exData.case.roof',
    'Dead Load + Equipment': 'exData.case.deadEquipment',
    'Wind (100-yr)': 'exData.case.wind100', 'Wave + Current (100-yr)': 'exData.case.wave100',
    'Cargas permanentes (DC)': 'exData.case.bridgeDC', 'Carpeta de rodamiento (DW)': 'exData.case.bridgeDW',
    'HL-93 a centro de luz': 'exData.case.hl93Mid', 'HL-93 a centro de luz, un carril': 'exData.case.hl93MidOneLane',
    'HL-93 junto al apoyo': 'exData.case.hl93Bearing', 'HL-93 en media luz': 'exData.case.hl93Half', 'HL-93 sobre el apoyo interior': 'exData.case.hl93Pier',
    'Cargas permanentes (G)': 'exData.case.railG', 'Balasto y vía': 'exData.case.ballast',
    'LM71 en el vano central': 'exData.case.lm71Middle', 'LM71 en los vanos extremos': 'exData.case.lm71Ends', 'LM71 en dos vanos contiguos': 'exData.case.lm71Adjacent',
    'Temperatura +25 °C': 'exData.case.temperatureUp', 'Temperatura −25 °C': 'exData.case.temperatureDown',
    'Pretensado (PS)': 'exData.case.pretension', 'Postesado (PS)': 'exData.case.postTension',
    'Empuje del suelo': 'exData.case.earthPressure', 'Sobrecarga en el relleno': 'exData.case.fillSurcharge',
    'Cargas de la turbina': 'exData.case.turbine', 'Fuerza dinámica de la máquina': 'exData.case.machine',
    'Estanterías': 'exData.case.racks', 'Autoelevador': 'exData.case.forklift', 'Agua': 'exData.case.water',
    'Peso del relleno (EV)': 'exData.case.fillWeight', 'Empuje del suelo (EH)': 'exData.case.earthPressureEH', 'Carga viva y sobrecarga (LL)': 'exData.case.liveSurcharge',
    'Peso propio y cubierta': 'exData.case.selfWeightCladding', 'Pretensado de los cables': 'exData.case.cablePretension',
    'Succión de viento': 'exData.case.windSuction', 'Sobrecarga de cubierta en una mitad': 'exData.case.roofLiveHalf', 'Sobrecarga de cubierta en la otra mitad': 'exData.case.roofLiveOtherHalf', 'Público en las tribunas': 'exData.case.crowd',
    'Paños cerrados': 'exData.case.panelsClosed', 'Paños abiertos': 'exData.case.panelsOpen',
    'Sobrecarga con los paños cerrados': 'exData.case.roofLivePanelsClosed', 'Sobrecarga con los paños abiertos': 'exData.case.roofLivePanelsOpen',
    'Peso propio y cápsulas': 'exData.case.selfWeightCapsules', 'Pasajeros': 'exData.case.riders', 'Viento sobre la rueda': 'exData.case.windWheel',
    'Peso del tren en el valle': 'exData.case.trainValley', 'Peso del tren en la loma': 'exData.case.trainCrest', 'Peso del tren en la curva': 'exData.case.trainCurve',
    'Aceleración del tren en el valle (+2 g)': 'exData.case.rideValley', 'Aceleración del tren en la loma (−1,5 g)': 'exData.case.rideCrest', 'Aceleración del tren en la curva (1,5 g lateral)': 'exData.case.rideCurve',
    'Viento normal a los arcos': 'exData.case.windAcrossArches',
    'Peso propio, tejas y cielorraso': 'exData.case.selfWeightTilesCeiling', 'Peso propio y terminaciones': 'exData.case.selfWeightFinishes',
    'Viento transversal, presión interior +': 'exData.case.windAcrossPlus', 'Viento transversal, presión interior −': 'exData.case.windAcrossMinus',
    'Sismo Y': 'exData.case.seismicY', 'Peso propio, relleno y piso': 'exData.case.selfWeightFill',
    'Sobrecarga de uso en una mitad': 'exData.case.liveHalf', 'Sobrecarga de uso en la otra mitad': 'exData.case.liveOtherHalf',
    'Peso propio y cerramientos': 'exData.case.selfWeightEnclosure', 'Pallets': 'exData.case.pallets',
    'Agua en las tres cámaras': 'exData.case.waterAll', 'Agua en las cámaras extremas': 'exData.case.waterOuter', 'Agua en una cámara extrema': 'exData.case.waterOne',
    'Corredor del puente': 'exData.case.bridgeCorridor', 'Corredor del puente en media luz': 'exData.case.bridgeCorridorHalf',
    'Peatones': 'exData.case.pedestrians', 'Peatones en media luz': 'exData.case.pedestriansHalf', 'Vehículo de mantenimiento H5': 'exData.case.h5', 'Vehículo de mantenimiento H10': 'exData.case.h10',
  }),
  pattern(/^Grúa en el pórtico (\d+)$/, 'exData.case.craneAtFrame', 'n'),
  pattern(/^Viento desde el frente ([AB])$/, 'exData.case.windFront', 'k'),
  pattern(/^Viento desde atrás ([AB])$/, 'exData.case.windBack', 'k'),
);

const MATERIAL = first(
  exact({ 'Cable de acero': 'exData.mat.cable' }),
  pattern(/^Madera laminada (GL\w+)$/, 'exData.mat.glulam', 'g'),
  pattern(/^Madera (C\d+)$/, 'exData.mat.timber', 'g'),
  exact({ 'Mampostería de ladrillo macizo': 'exData.mat.brickMasonry', 'Mampostería de bloques de hormigón': 'exData.mat.blockMasonry', 'Ladrillo tabicado': 'exData.mat.thinTile' }),
  pattern(/^(?:Acero|Steel) ([A-Z].*)$/, 'exData.mat.steel', 'g'),
  pattern(/^Hormigón (H-\d+)$/, 'exData.mat.concrete', 'g'),
  (name) => { const m = /^H-?(\d+)$/.exec(name); return m ? tp('exData.mat.concrete', { g: `H-${m[1]}` }) : null; },
);

const ROLES: Record<string, string> = {
  'Leg': 'exData.sec.role.leg', 'Intermediate Leg': 'exData.sec.role.intermediateLeg', 'Horizontal': 'exData.sec.role.horizontal',
  'Brace': 'exData.sec.role.brace', 'Conductor': 'exData.sec.role.conductor', 'Secondary': 'exData.sec.role.secondary',
  'Diagrid': 'exData.sec.role.diagrid', 'Ring beam': 'exData.sec.role.ringBeam', 'Core column': 'exData.sec.role.coreColumn',
};

const SECTION = first(
  pattern(/^(?:Viga|Beam|VR?) (\d+×\d+)$/, 'exData.sec.beam', 'd'),
  pattern(/^(?:Col|C) (\d+×\d+)$/, 'exData.sec.column', 'd'),
  pattern(/^RC Rib (\d+×\d+)$/, 'exData.sec.rib', 'd'),
  pattern(/^Cajón (\d+×\d+)$/, 'exData.sec.box', 'd'),
  pattern(/^Arco (\d+×\d+)$/, 'exData.sec.arch', 'd'),
  pattern(/^Listones (.+)$/, 'exData.sec.laths', 'd'),
  pattern(/^Cable (\d+ cm²)$/, 'exData.sec.cable', 'a'),
  pattern(/^Péndola (\d+ cm²)$/, 'exData.sec.hanger', 'a'),
  (name) => (name === 'Diafragma' ? t('exData.sec.diaphragm') : null),
  (name) => { const m = /^(.+?) — (.+)$/.exec(name); return m && ROLES[m[1]!] ? `${t(ROLES[m[1]!]!)} — ${m[2]}` : null; },
);

const GROUP = exact({
  'Correas': 'exData.group.purlins', 'Correas de alero': 'exData.group.eavePurlins', 'Largueros': 'exData.group.girts', 'Tensores': 'exData.group.guys',
});

const LEVEL: Rename = first(
  exact({ 'PB': 'exData.level.ground', 'Planta alta': 'exData.level.upper', 'Azotea': 'exData.level.roof', 'Sobre-recorrido': 'exData.level.overrun' }),
  (name) => { const m = /^(\d+)º piso$/.exec(name); return m ? tp('exData.level.floor', { n: m[1]! }) : null; },
);

const PLATE_PART = exact({ '(arriba)': 'exData.part.top', '(abajo)': 'exData.part.bottom', '(junto a la puerta)': 'exData.part.byDoor' });

const PLATE_KIND: Rename = first(
  exact({
    'Losa de sobre-recorrido': 'exData.plate.overrunSlab', 'Tabique escalera frente': 'exData.plate.stairFront',
    'Tabique ascensor frente': 'exData.plate.liftFront', 'Descanso': 'exData.plate.landing', 'Descanso de piso': 'exData.plate.floorLanding',
  }),
  pattern(/^Losa (.+)$/, 'exData.plate.slab', 'id'),
  pattern(/^Tabique escalera (\d+)$/, 'exData.plate.stairWall', 'k'),
  pattern(/^Tabique ascensor (\d+)$/, 'exData.plate.liftWall', 'k'),
  pattern(/^Tabique caja (\d+)$/, 'exData.plate.shaftWall', 'k'),
  pattern(/^Tramo (\d+)$/, 'exData.plate.flight', 'k'),
  pattern(/^Voladizo ochava ([AB])$/, 'exData.plate.chamferCantilever', 'k'),
  pattern(/^Punta de ochava ([AB])$/, 'exData.plate.chamferTip', 'k'),
  pattern(/^Voladizo calle ([AB]\d)$/, 'exData.plate.streetCantilever', 'k'),
);

/** "Losa 1A–2B · 1º piso (arriba)": the member, its level and a part of it, each renamed; null unless all of them are known. */
function plateName(name: string): string | null {
  const m = /^(.+?) · (.+?)(?: (\([^)]+\)))?$/.exec(name);
  if (!m) return null;
  const kind = PLATE_KIND(m[1]!), level = LEVEL(m[2]!), part = m[3] ? PLATE_PART(m[3]) : '';
  return kind !== null && level !== null && part !== null ? `${kind} · ${level}${part ? ` ${part}` : ''}` : null;
}

/** Rename the loaded example's project, cases, materials and sections into the app's language. */
export function localiseExampleNames(nameKey: string): void {
  modelStore.model.name = t(nameKey);
  for (const c of modelStore.model.loadCases) {
    const v = CASE(c.name);
    if (v !== null && v !== c.name) modelStore.updateLoadCase(c.id, v);
    if (v !== null && namesDirection(v)) c.axisNamed = true;
  }
  for (const m of modelStore.materials.values()) {
    const v = MATERIAL(m.name);
    if (v !== null && v !== m.name) modelStore.updateMaterial(m.id, { name: v });
  }
  for (const s of modelStore.sections.values()) {
    const v = SECTION(s.name);
    if (v !== null && v !== s.name) modelStore.updateSection(s.id, { name: v });
  }
  for (const g of [...modelStore.model.groups.values()]) {
    const v = g.kind === 'physicalMember' ? plateName(g.name) ?? PLATE_KIND(g.name) : GROUP(g.name);
    if (v !== null && v !== g.name) modelStore.renameGroup(g.id, v);
  }
  for (const c of [...modelStore.combinations]) {
    const v = c.name.replace(/(\d),(\d)/g, '$1.$2').replace(/Grúa (\d+)/g, (_, n: string) => tp('exData.combo.crane', { n }));
    if (v !== c.name) modelStore.updateCombination(c.id, { name: v });
  }
  const grid = modelStore.grid;
  if (grid?.levels?.some((l) => { const v = LEVEL(l.name); return v !== null && v !== l.name; })) {
    modelStore.setGrid({ ...grid, levels: grid.levels.map((l) => ({ ...l, name: LEVEL(l.name) ?? l.name })) });
  }
}
