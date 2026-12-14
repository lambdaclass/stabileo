/**
 * How each country names structural and site concepts, per language. Terms come from counting each
 * candidate in the country's official documents (codes first, then public specifications and price
 * lists), in occurrences per 100,000 words; the first term in a cell is the one that dominates there.
 * `main` rows are differences a code or a drawing would show; `secondary` ones are partial or local.
 */
export type GlossaryLanguage = 'es' | 'en' | 'pt' | 'fr';

export interface GlossarySource {
  title: string;
  kind: 'code' | 'site';
}

export interface GlossaryRegion {
  region: string;
  words: number;
  sources: GlossarySource[];
}

export interface GlossaryEntry {
  id: string;
  gloss: string;
  level: 'main' | 'secondary';
  terms: Record<string, string[]>;
}

export interface RegionalGlossary {
  language: GlossaryLanguage;
  regions: GlossaryRegion[];
  entries: GlossaryEntry[];
}

const code = (title: string): GlossarySource => ({ title, kind: 'code' });
const site = (title: string): GlossarySource => ({ title, kind: 'site' });

type Row = [id: string, gloss: string, level: 'main' | 'secondary', cells: string[]];

function glossary(language: GlossaryLanguage, regions: GlossaryRegion[], rows: Row[]): RegionalGlossary {
  return {
    language,
    regions,
    entries: rows.map(([id, gloss, level, cells]) => ({
      id,
      gloss,
      level,
      terms: Object.fromEntries(regions.map((r, i) => [r.region, cells[i] ? cells[i].split(' / ') : []])),
    })),
  };
}

const SPANISH = glossary('es', [
  { region: 'AR', words: 301341, sources: [code('CIRSOC 201-2005'), code('CIRSOC 501 y 501-E'), site('Especificaciones técnicas generales de obras civiles (Nación)'), site('Pliego de Malargüe')] },
  { region: 'UY', words: 43468, sources: [site('Memoria constructiva del programa Juntos (MVOT)'), site('Pliego de compras estatales'), site('Memorias del Ministerio de Turismo')] },
  { region: 'CL', words: 200737, sources: [code('OGUC (DS 47)'), site('Itemizado técnico MINVU (Res. 6624/2016)'), site('Tabla de precios DS27 Valparaíso 2026')] },
  { region: 'PE', words: 119691, sources: [code('E.060 y E.070, propuestas 2019 (SENCICO)'), site('Apunte de metrados (UNJFSC)')] },
  { region: 'CO', words: 376765, sources: [code('NSR-10, títulos C, D y E'), site('Especificaciones técnicas y glosario del Minvivienda')] },
  { region: 'MX', words: 124852, sources: [code('NTC CDMX 2017'), site('Documentos técnicos PAOT'), site('Tesis UNAM e Ibero sobre concreto')] },
  { region: 'ES', words: 702674, sources: [code('Código Estructural (RD 470/2021)'), code('CTE DB SE-C y DB SE-F'), site('Pliego de obra municipal (Valladolid)')] },
], [
  ['concrete', 'Concrete', 'main', ['hormigón', 'hormigón', 'hormigón', 'concreto', 'concreto', 'concreto', 'hormigón']],
  ['reinforced_concrete', 'Reinforced concrete', 'main', ['hormigón armado', 'hormigón armado', 'hormigón armado', 'concreto armado / concreto reforzado', 'concreto reforzado', 'concreto reforzado', 'hormigón armado']],
  ['reinforcement', 'Reinforcement (steel)', 'main', ['armadura', 'armadura', 'armadura / enfierradura', 'refuerzo / acero de refuerzo', 'refuerzo / acero de refuerzo', 'refuerzo / acero de refuerzo', 'armadura']],
  ['lap_splice', 'Lap splice', 'main', ['empalme por yuxtaposición / empalme', '', 'traslape / traslapo', 'traslape', 'traslapo / empalme', 'traslape', 'solape']],
  ['formwork', 'Formwork', 'main', ['encofrado', 'encofrado', 'moldaje', 'encofrado', 'encofrado / cimbra / formaleta', 'cimbra', 'encofrado / cimbra']],
  ['column', 'Column', 'main', ['columna', 'columna / pilar', 'pilar / columna', 'columna', 'columna', 'columna', 'pilar / columna']],
  ['shear_wall', 'Structural (shear) wall', 'main', ['tabique', '', 'pantalla / muro estructural', 'muro estructural / placa', 'muro estructural', 'muro de concreto', 'pantalla']],
  ['mat_foundation', 'Mat (raft) foundation', 'main', ['platea', 'platea', 'platea', 'losa de cimentación / platea', 'losa de cimentación', 'losa de cimentación', 'losa de cimentación']],
  ['grade_beam', 'Grade beam between footings', 'main', ['viga de fundación', 'viga de fundación / riostra', 'riostra', 'viga de cimentación', 'viga de amarre / viga de cimentación', 'contratrabe', 'viga de atado / riostra / viga centradora']],
  ['slab_on_grade', 'Slab on grade', 'main', ['contrapiso', 'contrapiso', 'radier', 'losa de piso', 'losa sobre el terreno', 'firme', 'solera']],
  ['bond_beam', 'Bond beam in masonry', 'main', ['encadenado / viga de encadenado', 'encadenado', 'cadena', 'viga solera / viga de confinamiento', 'viga de amarre / viga de confinamiento', 'dala', 'zuncho']],
  ['tie_column', 'Confining tie column', 'main', ['encadenado vertical', '', 'pilar / machón', 'columna de confinamiento', 'columna de confinamiento', 'castillo', '']],
  ['masonry', 'Masonry', 'main', ['mampostería', 'albañilería / mampostería', 'albañilería', 'albañilería', 'mampostería', 'mampostería', 'fábrica / albañilería']],
  ['plaster', 'Wall plaster (render)', 'main', ['revoque', 'revoque / revestimiento', 'estuco', 'tarrajeo', 'pañete', 'aplanado', 'enlucido / revoco']],
  ['screed', 'Floor screed', 'main', ['carpeta', 'carpeta', 'carpeta / afinado', '', 'afinado', 'firme', 'recrecido']],
  ['ceiling', 'Suspended ceiling', 'main', ['cielorraso', 'cielorraso', 'cielo falso', '', 'cielo raso', 'plafón', 'falso techo']],
  ['sidewalk', 'Sidewalk', 'main', ['vereda', 'vereda', 'vereda / acera', 'acera', 'andén', 'banqueta', 'acera']],
  ['curb', 'Curb', 'main', ['cordón', 'cordón', 'solera', 'sardinel', 'sardinel', 'guarnición', 'bordillo']],
  ['anchor_bolt', 'Anchor bolt', 'main', ['bulón', 'espárrago / bulón', 'espárrago', 'perno de anclaje', 'perno de anclaje', 'ancla', 'perno de anclaje / bulón']],
  ['stirrup', 'Stirrup (tie)', 'secondary', ['estribo', 'estribo', 'estribo', 'estribo', 'estribo', 'estribo', 'cerco / estribo']],
  ['slump', 'Slump of fresh concrete', 'secondary', ['asentamiento / consistencia', 'asentamiento', 'asentamiento', 'asentamiento', 'asentamiento', 'revenimiento / asentamiento', 'consistencia']],
  ['slab', 'Slab / floor', 'secondary', ['losa / entrepiso', 'losa', 'losa', 'losa / entrepiso', 'losa / entrepiso', 'losa / entrepiso', 'losa / forjado']],
  ['filler_block', 'Slab filler block', 'secondary', ['', '', '', 'ladrillo de techo', 'casetón', 'bovedilla', 'bovedilla / casetón']],
  ['roof', 'Roof', 'secondary', ['cubierta', 'cubierta', 'cubierta / techumbre', 'techo', 'cubierta', 'techo / cubierta', 'cubierta']],
  ['gutter', 'Gutter', 'secondary', ['canaleta', 'canalón', 'canaleta', '', '', '', 'canalón']],
  ['truss', 'Roof truss', 'secondary', ['reticulado', '', 'cercha / celosía', '', 'cercha', 'celosía', 'celosía']],
  ['purlin', 'Purlin', 'secondary', ['larguero', '', 'costanera / polín', '', 'correa', '', 'correa / larguero']],
  ['industrial_shed', 'Industrial shed', 'secondary', ['nave', '', 'bodega', '', 'bodega', 'bodega', 'nave industrial']],
  ['mixer_truck', 'Concrete mixer truck', 'secondary', ['hormigonera', '', 'betonera', 'mezcladora / mixer', 'mezcladora', '', 'hormigonera']],
]);

const ENGLISH = glossary('en', [
  { region: 'US', words: 108882, sources: [code('FEMA P-55'), code('OSHA 29 CFR 1926, subparts L and Q')] },
  { region: 'GB', words: 19259, sources: [code('Approved Document A')] },
  { region: 'CA', words: 128225, sources: [site('CMHC Canadian Wood-Frame House Construction')] },
  { region: 'IN', words: 115281, sources: [code('IS 456:2000'), code('SP 24')] },
  { region: 'AU', words: 16371, sources: [site('QBCC Standards and Tolerances')] },
], [
  ['storey', 'Storey', 'main', ['story', 'storey', 'storey', 'storey', 'storey']],
  ['ground_floor', 'Floor at street level', 'main', ['first floor', 'ground floor', 'first floor', '', '']],
  ['strip_footing', 'Strip footing', 'main', ['', 'strip foundation / strip footing', 'wall footing / strip footing', 'strip footing', 'strip footing']],
  ['slab_on_grade', 'Slab on grade', 'main', ['slab-on-grade', '', 'slab on ground / slab-on-grade', '', '']],
  ['lintel', 'Lintel', 'main', ['', 'lintel', 'header / lintel', 'lintel', '']],
  ['plaster', 'Wall render', 'main', ['plaster / render / stucco', '', 'stucco / plaster / parging', 'plaster', 'plaster / render']],
  ['gutter', 'Gutter', 'main', ['gutter', 'gutter', 'eavestrough / gutter', '', 'gutter']],
  ['downpipe', 'Downpipe', 'main', ['', '', 'downspout', '', 'downpipe']],
  ['stirrup', 'Stirrup', 'main', ['stirrup / tie', 'tie', 'tie', 'stirrup / tie', '']],
  ['aluminium', 'Spelling: aluminium', 'main', ['aluminum', 'aluminium', 'aluminum', '', 'aluminium']],
  ['centre', 'Spelling: centre', 'main', ['center', 'centre', 'centre', 'centre', 'centre']],
  ['metre', 'Spelling: metre', 'main', ['meter', 'metre', 'metre / meter', 'metre / meter', 'metre']],
  ['colour', 'Spelling: colour', 'main', ['color', '', 'colour', 'colour', 'colour']],
  ['formwork', 'Formwork', 'secondary', ['formwork / forms', '', 'formwork / forms', 'formwork / shuttering', '']],
  ['reinforced_concrete', 'Reinforced concrete', 'secondary', ['reinforced concrete', '', 'reinforced concrete', 'reinforced concrete / RC / RCC', 'reinforced concrete']],
  ['lap_splice', 'Lap splice', 'secondary', ['splice', '', 'splice', 'splice / lap / lap splice', '']],
  ['ceiling', 'Ceiling', 'secondary', ['ceiling', 'ceiling', 'ceiling / soffit', 'soffit / ceiling', 'ceiling']],
  ['masonry', 'Masonry', 'secondary', ['masonry', 'masonry / brickwork / blockwork', 'masonry', 'masonry', 'masonry / brickwork']],
  ['analyse', 'Spelling: analyse', 'secondary', ['analyse / analyze', '', '', 'analyse / analyze', '']],
]);

const PORTUGUESE = glossary('pt', [
  { region: 'BR', words: 106812, sources: [site('Caderno de encargos da Prefeitura de Belo Horizonte'), site('Caderno de especificações de Brumado (BA)')] },
  { region: 'PT', words: 48662, sources: [code('LNEC, especificações'), site('Condições técnicas de Borba')] },
], [
  ['concrete', 'Concrete', 'main', ['concreto', 'betão']],
  ['reinforced_concrete', 'Reinforced concrete', 'main', ['concreto armado', 'betão armado']],
  ['formwork', 'Formwork', 'main', ['fôrma', 'fôrma / cofragem']],
  ['rebar', 'Reinforcing bar', 'main', ['ferro / varão', 'varão / ferro']],
  ['reinforcement', 'Reinforcement', 'main', ['ferragem / armadura', 'armadura / ferragem']],
  ['screed', 'Floor screed', 'main', ['regularização / contrapiso', 'betonilha / regularização']],
  ['plaster', 'Wall render', 'main', ['emboço / reboco', 'reboco / estuque']],
  ['gutter', 'Gutter', 'main', ['calha', 'caleira']],
  ['sidewalk', 'Sidewalk', 'secondary', ['passeio / calçada', 'calçada']],
  ['shoring', 'Shoring', 'secondary', ['prumo / escoramento', 'prumo / escoramento']],
  ['mixer', 'Concrete mixer', 'secondary', ['betoneira', 'betoneira']],
  ['storey', 'Storey', 'secondary', ['piso / pavimento / andar', 'pavimento / andar / piso']],
  ['masonry', 'Masonry', 'secondary', ['alvenaria', 'alvenaria']],
  ['lintel', 'Lintel', 'secondary', ['verga', 'verga']],
]);

const FRENCH = glossary('fr', [
  { region: 'FR', words: 27600, sources: [site('CCTP de la commune d’Avrieux'), site('CCTP de la ville de Mende')] },
  { region: 'SN', words: 37593, sources: [site('Prescriptions techniques Enabel (Sénégal)')] },
  { region: 'BF', words: 58032, sources: [site('CCTP Enabel (Burkina Faso)')] },
], [
  ['masonry_block', 'Concrete block', 'main', ['agglo / brique', 'brique', 'agglo / parpaing']],
  ['gutter', 'Gutter', 'main', ['', 'gouttière', 'chéneau']],
  ['column', 'Column', 'main', ['poteau / pilier', 'poteau / colonne', 'poteau']],
  ['slab', 'Slab / floor', 'secondary', ['plancher / dalle', 'plancher / dalle', 'dalle / plancher']],
  ['purlin', 'Purlin', 'secondary', ['', 'panne', 'panne']],
  ['formwork', 'Formwork', 'secondary', ['coffrage / banche', 'coffrage', 'coffrage']],
  ['reinforcement', 'Reinforcement', 'secondary', ['armature / ferraillage', 'armature / ferraillage', 'armature / acier']],
  ['stirrup', 'Stirrup', 'secondary', ['cadre / étrier', 'cadre', 'cadre / étrier']],
  ['grade_beam', 'Grade beam', 'secondary', ['longrine', 'longrine', 'longrine']],
  ['slab_on_grade', 'Slab on grade', 'secondary', ['dallage', 'dallage / radier', 'dallage']],
  ['bond_beam', 'Bond beam', 'secondary', ['chaînage', 'chaînage / ceinture', 'chaînage']],
  ['plaster', 'Wall render', 'secondary', ['enduit', 'enduit / crépissage', 'enduit']],
  ['lean_concrete', 'Blinding concrete', 'secondary', ['béton de propreté', 'béton de propreté / béton maigre', 'béton de propreté']],
]);

export const REGIONAL_GLOSSARIES: Record<GlossaryLanguage, RegionalGlossary> = { es: SPANISH, en: ENGLISH, pt: PORTUGUESE, fr: FRENCH };

/** The term most countries put first; a cell that starts with another one is a difference. */
export function commonTerm(entry: GlossaryEntry): string | undefined {
  const tally = new Map<string, number>();
  for (const cell of Object.values(entry.terms)) if (cell[0]) tally.set(cell[0], (tally.get(cell[0]) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
}
