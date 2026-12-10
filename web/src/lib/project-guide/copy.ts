import { i18n } from '../i18n';

const en = {
  title: 'Project guide', subtitle: 'From commission brief to calculation and delivery',
  start: 'Guided project', brief: 'Commission brief', briefHint: 'Paste the client’s commission. Include use, location, geometry, materials, loads and applicable code when available.',
  briefPlaceholder: 'Example: I need a two-storey office building in Madrid, with two 6 m bays, 3.5 m storey height, steel frames, 5 kN/m permanent load and 3 kN/m live load…',
  analyze: 'Analyze brief with AI', manual: 'Complete manually', analyzing: 'Analyzing commission…',
  aiRequired: 'Configure an AI key to analyze the brief, or continue manually.',
  project: 'Project', structure: 'Structure', loads: 'Loads and code', review: 'Review', delivery: 'Delivery',
  next: 'Continue', back: 'Back', close: 'Close', required: 'Required field',
  projectName: 'Project name', client: 'Client', location: 'Location / climate zone', code: 'Design code',
  structureType: 'Structure type', beam: 'Simply supported beam', portal: 'Portal frame', truss: 'Truss', multiStory: 'Multi-storey frame',
  materialGrade: 'Material', beamSection: 'Beam section', columnSection: 'Column section', pattern: 'Truss pattern',
  span: 'Span (m)', height: 'Height (m)', bays: 'Bays', floors: 'Storeys', bayWidth: 'Bay width (m)', floorHeight: 'Storey height (m)', panels: 'Panels',
  deadLoad: 'Permanent load (kN/m)', liveLoad: 'Live load (kN/m)', snowLoad: 'Snow load (kN/m)', windLoad: 'Wind horizontal resultant (kN)', seismicLoad: 'Seismic horizontal resultant (kN)',
  loadHint: 'Enter each action explicitly. Zero is allowed when that action does not apply. Lateral loads are not generated from climate zones in this version.',
  combinations: 'Initial combinations are proposals and must be checked against the selected code and national annexes.',
  assumptions: 'Assumptions declared by the assistant', questions: 'Questions to confirm', noQuestions: 'No additional questions.',
  reviewHint: 'Review the extracted values and every assumption. Nothing is calculated until you confirm them.',
  reviewed: 'I have checked the data, combinations, assumptions and open questions.',
  create: 'Create model and calculate', calculating: 'Creating model and solving…',
  validation: 'Complete the required fields before continuing.',
  calculated: 'Model created and calculated', calculateError: 'The model was created but the solver returned an error.',
  modelStats: 'Model summary', nodes: 'Nodes', elements: 'Members', cases: 'Load cases', combinationsLabel: 'Combinations',
  report: 'Calculation report', drawings: 'Drawings and diagrams', results: 'Results workbook', viewResults: 'View results',
  pendingCode: 'Code verification is still required. This guide does not certify compliance, reinforcement, connections, foundations or construction details.',
  reportHint: 'The report includes the commission, assumptions, open questions, model, loads and results.',
  previousBrief: 'Original commission', editData: 'Edit project data', newProject: 'Start another guide',
  stepOf: 'Step {n} of 6', error: 'The request could not be completed.',
} as const;

const es: Record<keyof typeof en, string> = {
  title: 'Guía de proyecto', subtitle: 'De la ficha de encargo al cálculo y la entrega',
  start: 'Proyecto guiado', brief: 'Ficha de encargo', briefHint: 'Pega el encargo del cliente. Incluye uso, ubicación, geometría, materiales, cargas y normativa cuando los tengas.',
  briefPlaceholder: 'Ejemplo: Edificio de oficinas de dos plantas en Madrid, dos vanos de 6 m, altura de planta 3,5 m, pórticos de acero, carga permanente 5 kN/m y variable 3 kN/m…',
  analyze: 'Analizar ficha con IA', manual: 'Completar manualmente', analyzing: 'Analizando encargo…',
  aiRequired: 'Configura una clave de IA para analizar la ficha o continúa manualmente.',
  project: 'Proyecto', structure: 'Estructura', loads: 'Cargas y normativa', review: 'Revisión', delivery: 'Entrega',
  next: 'Continuar', back: 'Volver', close: 'Cerrar', required: 'Campo obligatorio',
  projectName: 'Nombre del proyecto', client: 'Cliente', location: 'Ubicación / zona climática', code: 'Normativa de partida',
  structureType: 'Tipo de estructura', beam: 'Viga biapoyada', portal: 'Pórtico simple', truss: 'Celosía', multiStory: 'Pórtico de varias plantas',
  materialGrade: 'Material', beamSection: 'Sección de vigas', columnSection: 'Sección de columnas', pattern: 'Configuración de celosía',
  span: 'Vano (m)', height: 'Altura (m)', bays: 'Vanos', floors: 'Plantas', bayWidth: 'Ancho de vano (m)', floorHeight: 'Altura de planta (m)', panels: 'Paneles',
  deadLoad: 'Carga permanente (kN/m)', liveLoad: 'Carga variable (kN/m)', snowLoad: 'Carga de nieve (kN/m)', windLoad: 'Resultante horizontal de viento (kN)', seismicLoad: 'Resultante horizontal de sismo (kN)',
  loadHint: 'Introduce cada acción explícitamente. Puedes usar cero cuando no aplique. Esta versión no genera cargas climáticas a partir de la ubicación.',
  combinations: 'Las combinaciones iniciales son una propuesta y deben revisarse con la normativa y los anexos nacionales.',
  assumptions: 'Supuestos declarados por el asistente', questions: 'Cuestiones por confirmar', noQuestions: 'No hay cuestiones adicionales.',
  reviewHint: 'Revisa los valores extraídos y todos los supuestos. No se calcula nada hasta que los confirmes.',
  reviewed: 'He revisado los datos, combinaciones, supuestos y cuestiones pendientes.',
  create: 'Crear modelo y calcular', calculating: 'Creando modelo y calculando…',
  validation: 'Completa los campos obligatorios antes de continuar.',
  calculated: 'Modelo creado y calculado', calculateError: 'El modelo se creó, pero el solver devolvió un error.',
  modelStats: 'Resumen del modelo', nodes: 'Nodos', elements: 'Barras', cases: 'Casos de carga', combinationsLabel: 'Combinaciones',
  report: 'Memoria de cálculo', drawings: 'Planos y diagramas', results: 'Resultados en Excel', viewResults: 'Ver resultados',
  pendingCode: 'La comprobación normativa sigue siendo necesaria. Esta guía no certifica cumplimiento, armaduras, uniones, cimentación ni detalles constructivos.',
  reportHint: 'La memoria incluye encargo, supuestos, cuestiones, modelo, cargas y resultados.',
  previousBrief: 'Encargo original', editData: 'Editar datos del proyecto', newProject: 'Iniciar otra guía',
  stepOf: 'Paso {n} de 6', error: 'No se pudo completar la solicitud.',
};

export function gt(key: keyof typeof en, params: Record<string, string | number> = {}): string {
  let text: string = (i18n.locale === 'es' ? es : en)[key];
  for (const [name, value] of Object.entries(params)) text = text.replace(`{${name}}`, String(value));
  return text;
}
