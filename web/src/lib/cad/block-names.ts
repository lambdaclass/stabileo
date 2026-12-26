export type OpeningKind = 'door' | 'window';

export interface BlockNameReading {
  kind: OpeningKind;
  /** The word of the name that says so. */
  word: string;
  /** `medium` when the name also says the other kind (a French window is a door). */
  confidence: 'high' | 'medium';
}

/**
 * Whole words only, after splitting the name at every non-letter and at each change from letters
 * to digits or from lower to upper case: «PUERTA80», «D-DOOR» and «DoorSingle» each give a door,
 * while «PUERTO», «VENTILACION», «DOORBELL» and «WINDOWSILL» give nothing. «PTA» is the usual
 * Spanish abbreviation of «puerta»; «VENT», «WIN» and «DR» are left out, each as often something else.
 */
const DOOR = new Set(['PUERTA', 'PUERTAS', 'PTA', 'PORTON', 'DOOR', 'DOORS', 'PORTA', 'PORTAS', 'PORTE', 'PORTES', 'TUR', 'TUER', 'TUERE', 'DEUR']);
const WINDOW = new Set(['VENTANA', 'VENTANAS', 'VENTANAL', 'VENTANILLA', 'WINDOW', 'WINDOWS', 'WDW', 'JANELA', 'JANELAS', 'FENETRE', 'FENETRES', 'FENSTER', 'FINESTRA', 'FINESTRE', 'RAAM']);
/** Words that make a door or window block something other than an opening drawn in plan. */
const NOT_IN_PLAN = new Set([
  'LEYENDA', 'LEGEND', 'SIMBOLO', 'SYMBOL', 'REFERENCIA', 'REFERENCIAS', 'TAG', 'ETIQUETA', 'LABEL', 'MARCA', 'TITULO', 'TITLE',
  'ELEV', 'ELEVACION', 'ELEVATION', 'VISTA', 'VIEW', 'CORTE', 'SECCION', 'SECTION', 'DETALLE', 'DETAIL', 'FACHADA', 'FACADE', 'ALZADO',
]);

/** The words of a block name or attribute, upper case, accents dropped. */
export function nameWords(name: string): string[] {
  return name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

/**
 * What a block's name, and its attributes' tags and values, say it is: a door, a window, or nothing.
 * An anonymous block (`*U12`, a dimension's `*D3`) says nothing; nor does a name that also calls
 * itself a legend, a label or a view other than the plan. The number in «PUERTA 80» is not read:
 * a width comes from the drawing, never from the name.
 */
export function readBlockName(name: string, attributes: ReadonlyArray<{ tag: string; value: string }> = []): BlockNameReading | null {
  if (!name || name.startsWith('*')) return null;
  const words = [name, ...attributes.flatMap((a) => [a.tag, a.value])].flatMap(nameWords);
  if (words.some((w) => NOT_IN_PLAN.has(w))) return null;
  const door = words.find((w) => DOOR.has(w));
  const window = words.find((w) => WINDOW.has(w));
  if (door && window) return { kind: 'door', word: `${door}+${window}`, confidence: 'medium' };
  if (door) return { kind: 'door', word: door, confidence: 'high' };
  if (window) return { kind: 'window', word: window, confidence: 'high' };
  return null;
}

/** Furniture and fixtures, by whole words of a block or layer name: their arcs are not door swings. */
const FURNISHING = new Set([
  'MESA', 'MESAS', 'SILLA', 'SILLAS', 'SILLON', 'SOFA', 'CAMA', 'CAMAS', 'MUEBLE', 'MUEBLES', 'MOBILIARIO', 'MOBILIARIOS', 'EQUIPAMIENTO',
  'SANITARIO', 'SANITARIOS', 'INODORO', 'BIDET', 'LAVATORIO', 'BANERA', 'DUCHA', 'ARTEFACTOS',
  'TABLE', 'TABLES', 'CHAIR', 'CHAIRS', 'BED', 'BEDS', 'COUCH', 'FURNITURE', 'FURN', 'FIXTURE', 'FIXTURES', 'TOILET', 'WC', 'SINK', 'BATH', 'BATHTUB', 'SHOWER',
  'MOVEIS', 'MOBILIA', 'CADEIRA', 'VASO', 'PIA', 'CHUVEIRO',
]);

const furnishingSeen = new Map<string, boolean>();
export function isFurnishing(name: string): boolean {
  let v = furnishingSeen.get(name);
  if (v === undefined) {
    v = nameWords(name).some((w) => FURNISHING.has(w));
    if (furnishingSeen.size > 4096) furnishingSeen.clear();
    furnishingSeen.set(name, v);
  }
  return v;
}
