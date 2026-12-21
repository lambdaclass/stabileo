import { SHOWN_PRO_EXAMPLES, type ProExample } from '../../data/pro-examples';
import { DESIGN_CARDS } from './design';

export const COLLECTIONS = ['edif', 'ind', 'cub', 'pue', 'tor', 'cab', 'fun', 'tq', 'est', 'mad', 'ver'] as const;
export type CollectionId = (typeof COLLECTIONS)[number];

export type LibraryMaterial = 'rc' | 'steel' | 'mixed' | 'cable' | 'timber' | 'masonry';

/** The model each variant of the approved library opens, once it has one; a variant without one is not offered yet. */
export const BUILT: Readonly<Record<string, string>> = {
  'edificio-entre-medianeras-con-ascensor-y-escalera': 'pro-rc-party-wall',
  'vivienda-de-h-a-de-dos-plantas': 'pro-rc-house',
  'edificio-de-acero-con-losas-y-nucleo': 'pro-steel-building-slabs',
  'dos-torres-sobre-basamento-comun': 'pro-twin-towers',
  'cochera-de-cuatro-niveles-con-rampas': 'pro-car-park',
  'losa-sin-vigas-con-abacos-y-capiteles': 'pro-flat-slab-drops',
  'losa-nervurada-en-una-direccion': 'pro-ribbed-slab',
  'losa-casetonada-waffle': 'pro-waffle-slab',
  'losa-con-prelosas-o-viguetas-pretensadas': 'pro-precast-joists',
  'escalera-helicoidal-de-h-a': 'pro-helical-stair',
  'escalera-en-mensula-desde-tabique': 'pro-cantilever-stair',
  'escalera-metalica-de-zancas': 'pro-steel-stair',
  'vigas-compuestas-con-losa-colaborante': 'pro-composite-beams',
  'galpon-simple': 'pro-simple-shed',
  'nave-de-alma-llena-con-cartelas': 'pro-shed-portal',
  'nave-con-cabriadas-pratt-sobre-columnas-reticuladas': 'pro-shed-pratt-lattice',
  'nave-a-un-agua-adosada': 'pro-shed-lean-to',
  'galpon-de-conformados-en-frio': 'pro-shed-cold-formed',
  'deposito-con-muros-de-hormigon': 'pro-concrete-wall-storehouse',
  'hangar-con-puente-grua': 'pro-crane-hangar',
  'nave-con-dos-puentes-grua-en-paralelo': 'pro-two-crane-shed',
  'nave-multi-vano-de-4-25-m': 'pro-four-span-shed',
  'nave-de-dientes-de-sierra': 'pro-sawtooth-shed',
  'carport-solar': 'pro-solar-carport',
  'mesas-de-parque-solar': 'pro-solar-tables',
  'comparador-de-12-tipologias-de-cercha': 'pro-truss-comparator',
  'hangar-de-aviones-con-viga-reticulada-de-60-m': 'pro-aircraft-hangar',
  'malla-cuadrada-desfasada-piramidal': 'pro-space-grid-square',
  'malla-espacial-sobre-cuatro-columnas': 'pro-space-grid-four-columns',
  'malla-espacial-con-voladizo-de-acceso': 'pro-space-grid-cantilever',
  'malla-de-hangar-con-porton-libre': 'pro-space-grid-hangar',
  'malla-triangular-de-doble-capa': 'pro-space-grid-triangle',
  'malla-hexagonal-nido-de-abeja': 'pro-space-grid-hexagon',
  'marquesina-de-estacion-de-servicio': 'pro-canopy-fuel',
  'marquesina-de-peaje': 'pro-canopy-toll',
  'marquesina-colgada-con-tensores': 'pro-canopy-hung',
  'boveda-de-canon-reticulada': 'pro-barrel-vault-double',
  'boveda-de-una-capa-con-tensores': 'pro-barrel-vault-tied',
  'cubierta-silla-de-montar-reticulada-paraboloide-hiperbolico': 'pro-lattice-hypar',
  'cubierta-ondulada-de-forma-libre': 'pro-lattice-wave',
  'conoide-reticulado': 'pro-lattice-conoid',
  'cubierta-toroidal-de-estacion-de-servicio': 'pro-lattice-torus',
  'boveda-de-cruceria-reticulada': 'pro-lattice-groin',
  'pabellon-hiperboloide-reticulado': 'pro-hyperboloid-pavilion',
  'gridshell-de-una-capa-con-tensores': 'pro-gridshell-ties',
  'cubierta-de-vidrio-sobre-patio-con-malla-triangular': 'pro-gridshell-courtyard',
  'cubierta-libre-tipo-ola': 'pro-gridshell-wave',
  'cubierta-sobre-columnas-arbol': 'pro-tree-market',
  'terminal-de-aeropuerto-con-columnas-arbol': 'pro-tree-terminal',
  'cupula-schwedler': 'pro-dome-schwedler',
  'cupula-lamella-kiewitt': 'pro-dome-lamella',
  'cupula-de-costillas-con-anillo-de-compresion': 'pro-dome-ribbed',
  'paraguas-metalicos-invertidos': 'pro-umbrellas-steel',
  'domo-geodesico': 'pro-dome-geodesic',
  'cupula-de-red-de-dos-capas': 'pro-dome-double-layer',
  'tanque-elevado-metalico-sobre-patas': 'pro-elevated-steel-tank',
  'cartel-publicitario-monoposte-unipolar': 'pro-billboard-monopole',
  'cartel-en-bandera-mensula': 'pro-sign-flag',
  'cartel-espectacular-sobre-dos-torres-reticuladas': 'pro-billboard-two-towers',
  'portico-de-senalizacion-sobre-autopista': 'pro-sign-gantry',
  'grua-torre-de-obra': 'pro-tower-crane',
  'puente-reticulado-pratt-de-paso-inferior': 'pro-bridge-pratt-through',
  'puente-warren-de-paso-superior': 'pro-bridge-warren-deck',
  'puente-k': 'pro-bridge-k-truss',
  'puente-baltimore': 'pro-bridge-baltimore',
  'puente-parker-de-cordon-poligonal': 'pro-bridge-parker',
  'puente-ferroviario-reticulado-continuo': 'pro-bridge-rail-continuous',
  'pasarela-peatonal-reticulada-sobre-autopista': 'pro-pedestrian-truss-bridge',
  'arco-de-tablero-superior-de-h-a': 'pro-arch-rc-deck',
  'arco-atirantado-de-tablero-inferior-bowstring': 'pro-arch-bowstring',
  'arco-nielsen-con-pendolas-en-red-network-arch': 'pro-arch-network',
  'arco-metalico-de-tablero-superior': 'pro-arch-steel-deck',
  'arco-de-tablero-intermedio': 'pro-arch-mid-deck',
  'doble-arco-en-asa-de-canasta': 'pro-arch-basket-handle',
  'arco-asimetrico-de-un-solo-lado': 'pro-arch-one-side',
  'arco-inclinado-peatonal': 'pro-arch-inclined-footbridge',
  'puente-de-vigas-pretensadas-simplemente-apoyadas': 'pro-girder-pretensioned',
  'puente-continuo-de-tres-vanos': 'pro-girder-continuous',
  'viga-cajon-postesada': 'pro-box-post-tensioned',
  'puente-losa-sobre-pilotes': 'pro-slab-on-piles',
  'puente-integral-sin-juntas': 'pro-integral-bridge',
  'puente-curvo-en-planta': 'pro-box-curved',
  'viaducto-por-voladizos-sucesivos': 'pro-balanced-cantilever',
  'puente-atirantado-de-semiabanico-rehecho-prolijo': 'pro-stayed-semifan-h',
  'atirantado-de-un-pilono-asimetrico': 'pro-stayed-single-pylon',
  'atirantado-en-arpa': 'pro-stayed-harp',
  'atirantado-en-abanico': 'pro-stayed-fan',
  'atirantado-con-pilono-en-a': 'pro-stayed-a-pylon',
  'atirantado-con-pilono-en-y-invertida': 'pro-stayed-y-pylon',
  'atirantado-con-pilono-inclinado-sin-retenidas': 'pro-stayed-inclined-pylon',
  'puente-extradosado': 'pro-extradosed',
  'puente-colgante-de-tres-vanos': 'pro-suspension-three-span',
  'puente-colgante-autoanclado': 'pro-suspension-self-anchored',
  'base-aislada-con-planilla': 'pro-footings-isolated',
  'bases-combinadas-y-viga-de-equilibrio': 'pro-footings-strap-combined',
  'cabezal-sobre-cuatro-pilotes': 'pro-pile-cap-four',
  'grupo-de-pilotes-con-cargas-horizontales': 'pro-pile-group-lateral',
  'fundacion-de-aerogenerador': 'pro-wind-turbine-footing',
  'base-de-maquina-con-aislacion': 'pro-machine-foundation',
  'losa-sobre-terreno-de-deposito': 'pro-slab-on-grade',
  'muro-en-voladizo': 'pro-cantilever-wall',
  'muro-con-contrafuertes': 'pro-counterfort-wall',
  'tablestaca-anclada': 'pro-anchored-sheet-pile',
  'excavacion-de-subsuelos-con-muro-colado-y-puntales': 'pro-strutted-diaphragm-wall',
  'cisterna-enterrada': 'pro-buried-tank',
  'estribo-de-puente': 'pro-bridge-abutment',
  'pipe-rack': 'pipe-rack',
  'silo-metalico-de-chapa-ondulada': 'pro-steel-silo',
  'silo-de-h-a-con-tolva': 'pro-rc-silo',
  'bateria-de-silos-sobre-tolvas': 'pro-silo-battery',
  'rack-selectivo-de-pallets': 'pro-pallet-rack',
  'estanteria-en-voladizo-cantilever-rack': 'pro-cantilever-rack',
  'plataforma-de-equipos-con-vibracion': 'pro-equipment-platform',
  'torre-de-transferencia-de-mineria': 'pro-transfer-tower',
  'rack-de-canerias-con-modulos-y-bandejas': 'pro-pipe-rack-modules',
  'puente-de-canerias-sobre-calle': 'pro-pipe-bridge',
  'estructura-de-caldera-colgada': 'pro-boiler-frame',
  'galeria-de-cinta-transportadora': 'pro-conveyor-gallery',
  'portico-grua-exterior-goliat': 'pro-gantry-crane',
  'galpon-de-arco-reticulado': 'pro-shed-arch',
  'tinglado-de-cancha-de-basquet': 'pro-court-roof',
  'malla-espacial-cuadrada-sobre-cuadrada': 'space-frame',
  'paraboloide-hiperbolico-en-paraguas': 'pro-hypar-umbrellas',
  'torre-arriostrada-con-tensores': 'pro-guyed-tower',
  'tanque-de-agua-elevado-de-h-a': 'pro-elevated-tank',
  'torre-de-agua-de-fuste-de-h-a-con-copa': 'pro-intze-tower',
  'arco-articulado-3d': 'hinged-arch-3d',
  'platea-de-fundacion': 'mat-foundation',
  'tanque-cilindrico-de-h-a': 'pro-tank-rc',
  'digestor-con-cupula': 'pro-digester',
  'tanque-de-acero-de-techo-conico': 'pro-tank-steel',
  'esfera-de-gas-sobre-columnas': 'pro-gas-sphere',
  'boveda-cilindrica-larga': 'pro-barrel-shell',
  'cupula-esferica-de-h-a': 'pro-rc-dome',
  'estadio-la-bombonera': 'la-bombonera',
  'cubierta-scordelis-lo': 'pro-scordelis-lo',
  'cilindro-pellizcado': 'pro-pinched-cylinder',
  'hemisferio-con-agujero': 'pro-hemisphere-hole',
  'placa-esviada-de-morley': 'pro-morley-skew-plate',
  'viga-torcida-de-macneal-harder': 'pro-twisted-beam',
  'columna-de-euler-con-imperfeccion': 'pro-euler-column',
  'red-de-cables-en-silla-de-montar': 'pro-cable-net-saddle',
  'cubierta-colgante-cilindrica': 'pro-hanging-roof',
  'cubierta-rueda-de-bicicleta': 'pro-cable-wheel',
  'estadio-con-cubierta-de-anillo-de-cables': 'pro-stadium-cable-ring',
  'cupula-tensegrity-geiger': 'pro-geiger-dome',
  'torre-tensegrity': 'pro-tensegrity-tower',
  'estadio-completo-con-cubierta-en-voladizo': 'pro-full-stadium',
  'estadio-con-techo-retractil': 'pro-retractable-roof',
  'techo-de-tribuna-en-voladizo-reticulado': 'pro-grandstand-truss-roof',
  'tribuna-de-hipodromo-en-voladizo': 'pro-racecourse-stand',
  'arena-cubierta-con-malla-espacial': 'pro-arena-space-grid',
  'velodromo-con-cubierta-de-madera': 'pro-velodrome',
  'rueda-gigante-de-rayos-de-cables': 'pro-giant-wheel',
  'montana-rusa': 'pro-roller-coaster',
  'cabriada-de-madera-de-techo': 'pro-timber-roof-truss',
  'portico-de-madera-laminada': 'pro-glulam-portal',
  'arcos-laminados-de-gran-luz': 'pro-glulam-arches',
  'vivienda-de-entramado-de-madera': 'pro-timber-frame-house',
  'torre-de-madera-en-altura-clt': 'pro-clt-tower',
  'gridshell-de-madera-laminada': 'pro-timber-gridshell',
  'vivienda-de-mamposteria-encadenada': 'pro-confined-masonry-house',
  'edificio-de-mamposteria-portante-de-tres-pisos': 'pro-bearing-masonry',
  'boveda-tabicada-catalana': 'pro-catalan-vault',
};

export interface LibraryVariant { slug: string; example: string; labelKey: string; featured: boolean }
export interface LibraryCard { id: string; titleKey: string; collections: CollectionId[]; materials: LibraryMaterial[]; variants: LibraryVariant[] }

/** The approved library, in its order, each card with the variants that have a model. */
export const LIBRARY_CARDS: readonly LibraryCard[] = DESIGN_CARDS.map(([id, collections, variants]) => ({
  id, titleKey: `library.card.${id}`, collections,
  materials: [...new Set(variants.map((v) => v[1]))],
  variants: variants.filter(([slug]) => BUILT[slug]).map(([slug, , featured]) => ({ slug, example: BUILT[slug]!, labelKey: `library.variant.${BUILT[slug]!}`, featured: !!featured })),
}));

export interface ShownCard extends LibraryCard { examples: ProExample[] }

export function shownCards(offered: readonly ProExample[] = SHOWN_PRO_EXAMPLES): ShownCard[] {
  const byId = new Map(offered.map((e) => [e.id, e]));
  return LIBRARY_CARDS.flatMap((c) => {
    const variants = c.variants.filter((v) => byId.has(v.example));
    return variants.length ? [{ ...c, variants, examples: variants.map((v) => byId.get(v.example)!) }] : [];
  });
}

/** Offered examples the approved library does not list: none may be. */
export function uncarded(offered: readonly ProExample[] = SHOWN_PRO_EXAMPLES): string[] {
  const listed = new Set(Object.values(BUILT));
  return offered.filter((e) => !listed.has(e.id)).map((e) => e.id);
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function cardMatches(words: string, text: string): boolean {
  const hay = fold(text);
  return fold(words).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
