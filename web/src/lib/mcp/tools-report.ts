/** The calculation memo as a PDF: model, loads, combinations, results with their certificates, figures, review and provenance. */
import { modelStore } from '../store/model.svelte';
import { physicalPlates } from '../store/physical-plates';
import { plateRegions } from './plate-regions';
import { hasPlates, plateRow } from './plates';
import { keyOf, plateExtremes, type PlateQuantity } from './plate-results';
import { figureSvg, figureViewOf, resultFigure, viewShowing, casesOfCombination } from './figures';
import { placeFigure } from './pdf-figure';
import { memberCurves } from '../export/member-curves';
import { resultsStore } from '../store/results.svelte';
import { buildIdentity } from '../provenance/build-identity';
import { modelFingerprint } from './fingerprint';
import type { AnalysisResults3D } from '../engine/types-3d';
import { findings, structureWeightKg, resultsSummary } from './results';
import { caseOrComboOf, scopeLabel, type Scope } from './scope';
import { selfWeightPlan } from './answers';
import { writeInRoot } from './files';
import { ToolRefusal } from './refusal';
import { runBuckling, runModal } from './tools-analysis';
import { linkFor } from './tools-interop';
import { MODEL_ARG, SERVER_VERSION, type McpTool } from './tool';
import { Pdf } from './pdf';
import { setViewBudget } from './view';
import { i18n } from '../i18n';

type Lang = 'es' | 'en' | 'pt';
const T: Record<Lang, Record<string, string>> = {
  en: {
    title: 'Calculation report', model: 'Model', loads: 'Load cases and combinations', results: 'Static results', reactions: 'Reactions', dynamics: 'Further analyses', review: 'Model check (the app\'s Diagnostics)', trust: 'Verification and provenance', limits: 'Scope of this report',
    nodes: 'nodes', members: 'members', supports: 'supports', extent: 'Extent', partial: 'The first {n} of {total} are shown; the others are in the model.', steel: 'Weight', plate: 'Plate', plates: 'plates', thickness: 'Thickness [cm]', area: 'Area [m²]', mesh: 'Mesh [m]', figPlates: 'Map of the plates under', plateNote: 'Extremes at the centres of the elements of the mesh, in the axes of each plate, positive moments with tension on the bottom face.', material: 'Material', section: 'Section', count: 'Members', weight: 'kg', case: 'Case', type: 'Type', loadsN: 'Loads', combination: 'Combination', factors: 'Factors',
    largest: 'Largest displacement', vertical: 'Vertical reaction', maxN: 'Max. axial', maxM: 'Max. moment', certificate: 'Certificate', certified: 'certified', uncertified: 'not certified', notConverged: 'NO EQUILIBRIUM', certScope: 'The Certificate column refers to the displacement bound of each result; reactions and forces have bounds of their own (verify_result, member_results).', noModeMissed: 'Certified: no mode was missed below', completenessNot: 'That no mode was missed is not certified.', firstFactorCert: 'First factor certified between', othersComputed: 'The other factors are computed, not certified.', node: 'Node', member: 'Member',
    figure: 'Figure', figModel: 'The model and its supports.', figLoads: 'Loads of case', figReactions: 'Loads and reactions under', figMoment: 'Bending moments under', figShear: 'Shear forces under', figAxial: 'Axial forces under', figDeformed: 'Deformed shape (exaggerated) under', figMode: 'Mode shape', figBuckling: 'Buckling mode under', exaggeratedNote: 'The shape is exaggerated; its amplitude is arbitrary.', tension: 'tension', compression: 'compression', red: 'red', blue: 'blue',
    modal: 'Natural frequencies (dead loads as mass)', buckling: 'Linear buckling factors under', mode: 'Mode', freq: 'Frequency', dir: 'Direction',
    trustText: 'The Certificate column says, for each result, whether the engine proved a bound on its error ("certified") or not. {n} of {total} static results above are certified; the others are computed results without that proof. The numbers below identify the engine build and the model exactly, so the analysis can be run again and compared bit for bit (export_bundle, replay_bundle).',
    limitsText: 'This report covers the structural analysis only: geometry, loads as given, combinations with the factors given, and the results of the engine. It contains no design code checks (member resistance, connections, foundations) and no code-generated wind or earthquake loads; those must be verified separately by the engineer in charge.',
    simplified: 'These results are of the model with the simplifications below, accepted on import, not of the project as Stabileo PRO solves it.', projectSettings: 'Settings of the project the results follow:', generated: 'Generated', unitWeight: 'Unit weight', selfWeight: 'self-weight', engine: 'Engine', wasm: 'WASM SHA-256', modelHash: 'Model SHA-256', open: 'Open the model',
  },
  es: {
    title: 'Memoria de cálculo', model: 'Modelo', loads: 'Casos de carga y combinaciones', results: 'Resultados estáticos', reactions: 'Reacciones', dynamics: 'Otros análisis', review: 'Revisión del modelo (Diagnósticos de la app)', trust: 'Verificación y procedencia', limits: 'Alcance de esta memoria',
    nodes: 'nudos', members: 'barras', supports: 'apoyos', extent: 'Dimensiones', partial: 'Se muestran los primeros {n} de {total}; el resto está en el modelo.', steel: 'Peso', plate: 'Placa', plates: 'placas', thickness: 'Espesor [cm]', area: 'Área [m²]', mesh: 'Malla [m]', figPlates: 'Mapa de las placas con', plateNote: 'Extremos en el centro de los elementos de la malla, en los ejes de cada placa; momento positivo con tracción en la cara inferior.', material: 'Material', section: 'Sección', count: 'Barras', weight: 'kg', case: 'Caso', type: 'Tipo', loadsN: 'Cargas', combination: 'Combinación', factors: 'Factores',
    largest: 'Mayor desplazamiento', vertical: 'Reacción vertical', maxN: 'Axil máx.', maxM: 'Momento máx.', certificate: 'Certificado', certified: 'certificado', uncertified: 'sin certificar', notConverged: 'SIN EQUILIBRIO', certScope: 'La columna Certificado se refiere a la cota de desplazamientos de cada resultado; reacciones y esfuerzos tienen cotas propias (verify_result, member_results).', noModeMissed: 'Certificado: no falta ningún modo por debajo de', completenessNot: 'No está certificado que no falte ningún modo.', firstFactorCert: 'Primer factor certificado entre', othersComputed: 'Los demás factores están calculados, no certificados.', node: 'Nudo', member: 'Barra',
    figure: 'Figura', figModel: 'El modelo y sus apoyos.', figLoads: 'Cargas del caso', figReactions: 'Cargas y reacciones con', figMoment: 'Momentos flectores con', figShear: 'Esfuerzos de corte con', figAxial: 'Esfuerzos axiles con', figDeformed: 'Deformada (exagerada) con', figMode: 'Forma modal', figBuckling: 'Modo de pandeo con', exaggeratedNote: 'La forma está exagerada; su amplitud es arbitraria.', tension: 'tracción', compression: 'compresión', red: 'rojo', blue: 'azul',
    modal: 'Frecuencias propias (cargas permanentes como masa)', buckling: 'Factores de pandeo lineal con', mode: 'Modo', freq: 'Frecuencia', dir: 'Dirección',
    trustText: 'La columna Certificado indica, para cada resultado, si el motor demostró una cota de su error («certificado») o no. {n} de los {total} resultados estáticos de arriba están certificados; los demás son resultados calculados sin esa demostración. Los datos de abajo identifican exactamente la versión del motor y el modelo, para volver a correr el análisis y compararlo bit a bit (export_bundle, replay_bundle).',
    limitsText: 'Esta memoria cubre el análisis estructural: geometría, cargas tal como se dieron, combinaciones con los factores dados y los resultados del motor. No contiene verificaciones de diseño según reglamento (resistencia de barras, uniones, fundaciones) ni cargas de viento o sismo generadas por reglamento; el ingeniero a cargo debe verificarlas aparte.',
    simplified: 'Estos resultados son del modelo con las simplificaciones de abajo, aceptadas al importarlo, no del proyecto como lo resuelve Stabileo PRO.', projectSettings: 'Ajustes del proyecto que siguen los resultados:', generated: 'Generada', unitWeight: 'Peso específico', selfWeight: 'peso propio', engine: 'Motor', wasm: 'SHA-256 del WASM', modelHash: 'SHA-256 del modelo', open: 'Abrir el modelo',
  },
  pt: {
    title: 'Memória de cálculo', model: 'Modelo', loads: 'Casos de carga e combinações', results: 'Resultados estáticos', reactions: 'Reações', dynamics: 'Outras análises', review: 'Revisão do modelo (Diagnósticos do app)', trust: 'Verificação e procedência', limits: 'Alcance desta memória',
    nodes: 'nós', members: 'barras', supports: 'apoios', extent: 'Dimensões', partial: 'Mostram-se os primeiros {n} de {total}; os demais estão no modelo.', steel: 'Peso', plate: 'Placa', plates: 'placas', thickness: 'Espessura [cm]', area: 'Área [m²]', mesh: 'Malha [m]', figPlates: 'Mapa das placas com', plateNote: 'Extremos no centro dos elementos da malha, nos eixos de cada placa; momento positivo com tração na face inferior.', material: 'Material', section: 'Seção', count: 'Barras', weight: 'kg', case: 'Caso', type: 'Tipo', loadsN: 'Cargas', combination: 'Combinação', factors: 'Fatores',
    largest: 'Maior deslocamento', vertical: 'Reação vertical', maxN: 'Axial máx.', maxM: 'Momento máx.', certificate: 'Certificado', certified: 'certificado', uncertified: 'não certificado', notConverged: 'SEM EQUILÍBRIO', certScope: 'A coluna Certificado se refere ao limite de deslocamentos de cada resultado; reações e esforços têm limites próprios (verify_result, member_results).', noModeMissed: 'Certificado: nenhum modo falta abaixo de', completenessNot: 'Não está certificado que nenhum modo falte.', firstFactorCert: 'Primeiro fator certificado entre', othersComputed: 'Os demais fatores são calculados, não certificados.', node: 'Nó', member: 'Barra',
    figure: 'Figura', figModel: 'O modelo e seus apoios.', figLoads: 'Cargas do caso', figReactions: 'Cargas e reações com', figMoment: 'Momentos fletores com', figShear: 'Esforços cortantes com', figAxial: 'Esforços axiais com', figDeformed: 'Deformada (exagerada) com', figMode: 'Forma modal', figBuckling: 'Modo de flambagem com', exaggeratedNote: 'A forma está exagerada; sua amplitude é arbitrária.', tension: 'tração', compression: 'compressão', red: 'vermelho', blue: 'azul',
    modal: 'Frequências naturais (cargas permanentes como massa)', buckling: 'Fatores de flambagem linear com', mode: 'Modo', freq: 'Frequência', dir: 'Direção',
    trustText: 'A coluna Certificado indica, para cada resultado, se o motor demonstrou um limite do seu erro («certificado») ou não. {n} dos {total} resultados estáticos acima estão certificados; os demais são resultados calculados sem essa demonstração. Os dados abaixo identificam exatamente a versão do motor e o modelo, para refazer a análise e compará-la bit a bit (export_bundle, replay_bundle).',
    limitsText: 'Esta memória cobre a análise estrutural: geometria, cargas como dadas, combinações com os fatores dados e os resultados do motor. Não contém verificações de dimensionamento por norma (resistência de barras, ligações, fundações) nem cargas de vento ou sismo geradas por norma; o engenheiro responsável deve verificá-las à parte.',
    simplified: 'Estes resultados são do modelo com as simplificações abaixo, aceitas na importação, não do projeto como o Stabileo PRO o resolve.', projectSettings: 'Ajustes do projeto que os resultados seguem:', generated: 'Gerada', unitWeight: 'Peso específico', selfWeight: 'peso próprio', engine: 'Motor', wasm: 'SHA-256 do WASM', modelHash: 'SHA-256 do modelo', open: 'Abrir o modelo',
  },
};

const fmt = (v: number, d = 2, lang: Lang = 'en') => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString(lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-BR' : 'es-AR', { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** The largest displacement of a result, at a node or between nodes on a member, whichever is larger. */
function largestCell(x: { largest_displacement: { total_mm: number; node: number } | null; largest_displacement_between_nodes?: { total_mm: number; member: number; at_m: number } }, t: Record<string, string>, lang: Lang): string {
  const between = x.largest_displacement_between_nodes;
  if (between && (!x.largest_displacement || between.total_mm > x.largest_displacement.total_mm)) return `${fmt(between.total_mm, 1, lang)} mm (${t.member!.toLowerCase()} ${between.member}, ${fmt(between.at_m, 2, lang)} m)`;
  return x.largest_displacement ? `${fmt(x.largest_displacement.total_mm, 1, lang)} mm (${t.node!.toLowerCase()} ${x.largest_displacement.node})` : '';
}

/** The case or combination that moves the structure most, at its nodes or between them: the one the report draws. */
function governing(): { key: string; name: string; r: AnalysisResults3D; cases: number[]; scope: Scope } | null {
  const pick = (list: Array<[number, unknown]>, kind: 'combo' | 'case') => list.map(([id, r]) => {
    const res = r as AnalysisResults3D;
    let top = 0;
    for (const c of memberCurves(res, false)) c.p0.forEach((p, k) => { top = Math.max(top, Math.hypot(c.p1[k]!.x - p.x, c.p1[k]!.y - p.y, (c.p1[k]!.z ?? 0) - (p.z ?? 0))); });
    const name = kind === 'combo' ? modelStore.combinations.find((c) => c.id === id)?.name : modelStore.model.loadCases.find((c) => c.id === id)?.name;
    for (const d of res.displacements) top = Math.max(top, Math.hypot(d.ux, d.uy, d.uz));
    return { scope: { kind, id } as Scope, key: `${kind}${id}`, name: name ?? String(id), r: res, top, cases: kind === 'combo' ? casesOfCombination(id) : [id] };
  }).sort((a, b) => b.top - a.top)[0] ?? null;
  return pick([...resultsStore.perCombo3D], 'combo') ?? pick([...resultsStore.perCase3D], 'case');
}

const report: McpTool = {
  name: 'report',
  title: 'Calculation report (PDF)',
  description: 'A calculation memo of a model as a PDF in the server\'s folder: the model and its sections, load cases and combinations, static results per case and combination with whether each is certified, the app\'s figures (the model, each load case\'s loads, and for the case or combination that moves it most the reactions, bending moments, shear and axial forces with their values and the deformed shape), optional modal results with their mode shapes and buckling under a named combination, the model check, the provenance that lets it be reproduced, and the scope (no design checks). An existing file is not replaced unless overwrite is true.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      file: { type: 'string', description: 'File name ending in .pdf, in the server\'s folder' },
      overwrite: { type: 'boolean' },
      buckling_combination: { type: 'string', description: 'With include buckling: the combination (or case) whose loads it is run under' },
      include_link: { type: 'boolean', description: 'Print the link that opens the model in Stabileo (it carries the whole model). Default false' },
      language: { type: 'string', enum: ['es', 'en', 'pt'], description: 'Default: the server\'s language' },
      title: { type: 'string', description: 'Project title for the cover' },
      author: { type: 'string', description: 'Engineer or firm, for the cover' },
      include: { type: 'array', items: { type: 'string', enum: ['modal', 'buckling', 'review'] }, description: 'Default ["review"]' },
    },
    required: ['file'],
  },
  annotations: { destructiveHint: true },
  run: async (args, ws) => {
    const lang: Lang = (['es', 'en', 'pt'] as const).includes(args.language as Lang) ? args.language as Lang : (['es', 'en', 'pt'] as const).find((l) => l === i18n.locale) ?? 'en';
    const t = T[lang];
    const partial = (n: number, total: number) => t.partial!.replace('{n}', String(n)).replace('{total}', String(total));
    const include = new Set((args.include as string[] | undefined) ?? ['review']);
    setViewBudget('full');
    const m = ws.use(args.model);
    if (include.has('buckling') && args.buckling_combination === undefined) throw new ToolRefusal('Buckling in the report needs buckling_combination: the combination whose loads it is run under.');
    await ws.solved(m);
    const summary = resultsSummary();
    const pdf = new Pdf();
    const nodes = [...modelStore.nodes.values()];
    const span = (k: 'x' | 'y' | 'z') => Math.max(...nodes.map((p) => p[k] ?? 0)) - Math.min(...nodes.map((p) => p[k] ?? 0));

    pdf.text(t.title, pdf.margin, pdf.y - 24, 24, { bold: true, color: [0.75, 0.22, 0.1] });
    pdf.y -= 40;
    pdf.paragraph(typeof args.title === 'string' && args.title ? args.title : m.name, 15, { bold: true });
    if (typeof args.author === 'string' && args.author) pdf.paragraph(args.author, 11);
    pdf.paragraph(`${t.generated}: ${new Date().toISOString().slice(0, 10)} · Stabileo MCP ${SERVER_VERSION} · ${t.engine} ${buildIdentity().engineVersion}`, 9, { color: [0.4, 0.4, 0.45] });

    const differs = m.differences ?? [];
    if (differs.length) {
      pdf.paragraph(differs.some((x) => x.kind === 'simplified') ? t.simplified : t.projectSettings, 10, { bold: true, color: [0.7, 0.35, 0.0] });
      for (const x of differs) pdf.paragraph(`• ${x.detail}`, 9);
    }

    pdf.heading(`1. ${t.model}`);
    pdf.paragraph(`${modelStore.nodes.size} ${t.nodes}, ${modelStore.elements.size} ${t.members}, ${physicalPlates().length ? `${physicalPlates().length} ${t.plates}, ` : ''}${modelStore.supports.size} ${t.supports}. ${t.extent}: ${fmt(span('x'), 2, lang)} × ${fmt(span('y'), 2, lang)} × ${fmt(span('z'), 2, lang)} m. ${t.steel}: ${fmt(structureWeightKg(), 0, lang)} kg.`);
    const shownAs = figureViewOf();
    let figNo = 0;
    const caption = (text: string) => `${t.figure} ${++figNo}. ${text}`;
    placeFigure(pdf, figureSvg('model', { view: shownAs, titles: false, loadCases: [] }), caption(t.figModel), 260);
    const weightOf = (sid: number) => [...modelStore.elements.values()].filter((e) => e.sectionId === sid).reduce((s, e) => {
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const sec = modelStore.sections.get(sid)!, mat = modelStore.materials.get(e.materialId);
      return s + Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) * sec.a * ((mat?.rho ?? 0) / 9.80665) * 1000;
    }, 0);
    const used = [...modelStore.sections.values()].filter((s) => [...modelStore.elements.values()].some((e) => e.sectionId === s.id));
    pdf.table([t.section, t.count, 'A [cm²]', 'Iy [cm⁴]', 'Iz [cm⁴]', t.weight], used.map((s) => [s.name, String([...modelStore.elements.values()].filter((e) => e.sectionId === s.id).length), fmt(s.a * 1e4, 1, lang), fmt((s.iy ?? 0) * 1e8, 0, lang), fmt(s.iz * 1e8, 0, lang), fmt(weightOf(s.id), 0, lang)]), [3, 1, 1.2, 1.4, 1.4, 1.2]);
    pdf.table([t.material, 'E [MPa]', 'Poisson', `${t.unitWeight} [kN/m³]`, 'fy [MPa]'], [...modelStore.materials.values()].filter((mt) => [...modelStore.elements.values()].some((e) => e.materialId === mt.id) || physicalPlates().some((p) => p.surface.materialId === mt.id)).map((mt) => [mt.name, fmt(mt.e, 0, lang), String(mt.nu ?? ''), fmt(mt.rho ?? 0, 2, lang), mt.fy ? fmt(mt.fy, 0, lang) : '']), [3, 1.4, 1, 1.4, 1.2]);

    if (physicalPlates().length) {
      const rows = physicalPlates().map(plateRow) as Array<Record<string, any>>;
      pdf.table([t.plate, t.material, t.thickness, t.area, t.mesh], rows.slice(0, 60).map((p) => [p.name, String(p.material), fmt(p.thickness_m * 100, 1, lang), fmt(p.area_m2, 2, lang), fmt(p.mesh_m, 2, lang)]), [2.4, 2, 1.4, 1.2, 1.2]);
      if (rows.length > 60) pdf.paragraph(partial(60, rows.length), 8.5);
    }

    pdf.heading(`2. ${t.loads}`);
    const loadCount = (id: number) => modelStore.loads.filter((l) => ((l.data as { caseId?: number }).caseId ?? 1) === id).length;
    const weighted = new Set(selfWeightPlan(m.selfWeight).cases);
    const shown = modelStore.model.loadCases.filter((c) => loadCount(c.id) > 0 || weighted.has(c.id) || modelStore.combinations.some((k) => k.factors.some((f) => f.caseId === c.id && f.factor !== 0)));
    pdf.table([t.case, t.type, t.loadsN], shown.map((c) => [c.name, String(c.type), `${loadCount(c.id)}${weighted.has(c.id) ? ` + ${t.selfWeight}` : ''}`]), [3, 1, 1.4]);
    for (const c of shown.filter((x) => loadCount(x.id) > 0).slice(0, 8)) {
      placeFigure(pdf, figureSvg('model', { view: shownAs, titles: false, loadCases: [c.id] }), caption(`${t.figLoads} ${c.name}.`), 240);
    }
    const drawable = shown.filter((x) => loadCount(x.id) > 0).length;
    if (drawable > 8) pdf.paragraph(partial(8, drawable), 8.5);
    if (modelStore.combinations.length) {
      const caseName = (id: number) => modelStore.model.loadCases.find((c) => c.id === id)?.name ?? String(id);
      pdf.table([t.combination, t.factors], modelStore.combinations.map((c) => [c.name, c.factors.map((f) => `${fmt(f.factor, 3, lang)} × ${caseName(f.caseId)}`).join(' + ')]), [2, 4]);
    }

    pdf.heading(`3. ${t.results}`);
    const rows = [...summary.combinations, ...summary.cases].map((x) => [
      x.name, largestCell(x, t, lang), `${fmt(x.reactions_sum_kN.fz, 1, lang)} kN`,
      x.governing_forces.N_kN ? `${fmt(x.governing_forces.N_kN.value, 1, lang)} kN` : '', (() => { const a = x.governing_forces.My_kNm, b = x.governing_forces.Mz_kNm; const g = !a ? b : !b ? a : Math.abs(a.value) >= Math.abs(b.value) ? a : b; return g ? `${fmt(g.value, 1, lang)} kN·m` : ''; })(),
      !x.valid ? t.notConverged : x.verification.status === 'certified' ? t.certified : `${t.uncertified}`,
    ]);
    pdf.table([`${t.case} / ${t.combination}`, t.largest, t.vertical, t.maxN, t.maxM, t.certificate], rows, [2.6, 2.2, 1.5, 1.4, 1.5, 1.3], 8);
    for (const x of [...summary.combinations, ...summary.cases]) {
      if (!x.valid) pdf.paragraph(`${x.name}: ${t.notConverged}. ${(x as { warning?: string }).warning ?? ''}`, 8.5, { color: [0.7, 0.1, 0.1] });
    }
    pdf.paragraph(t.certScope, 8, { color: [0.4, 0.4, 0.45] });
    const g = governing();
    if (g) {
      const view = viewShowing(shownAs, g.r.displacements);
      const req = { view, titles: false, results: g.r, resultsName: g.name, loadCases: g.cases };
      placeFigure(pdf, figureSvg('reactions', { ...req, ...(modelStore.elements.size > 40 ? { loads: false } : {}) }), caption(`${t.figReactions} ${g.name}.`), 260);
      if (modelStore.elements.size) {
      placeFigure(pdf, figureSvg('moment', req), caption(`${t.figMoment} ${g.name}.`), 300);
      placeFigure(pdf, figureSvg('shear', req), caption(`${t.figShear} ${g.name}.`), 300);
      placeFigure(pdf, figureSvg('axial', req), caption(`${t.figAxial} ${g.name}.`), 300);
      }
      if (hasPlates()) {
        placeFigure(pdf, resultFigure('plates', g.r, g.name, g.cases, view), caption(`${t.figPlates} ${g.name}.`), 300);
        const rows = plateRegions().slice(0, 40).map((p) => plateExtremes(p, [{ scope: g.scope, name: g.name, result: g.r }]));
        const range = (x: Record<string, any>, q: PlateQuantity) => { const e = x.extremes[keyOf(q)]; return e ? `${fmt(e.min.value, 2, lang)} / ${fmt(e.max.value, 2, lang)}` : '0'; };
        pdf.table([t.plate, 'Muu [kN·m/m]', 'Mvv [kN·m/m]', 'Muv [kN·m/m]', 'Nuu [kN/m]', 'Nvv [kN/m]'], rows.map((x) => [x.name, ...(['m_uu', 'm_vv', 'm_uv', 'n_uu', 'n_vv'] as const).map((q) => range(x, q))]), [1.6, 1.6, 1.6, 1.6, 1.6, 1.6], 8);
        pdf.paragraph(t.plateNote, 8, { color: [0.4, 0.4, 0.45] });
      }
      placeFigure(pdf, figureSvg('deformed', req), caption(`${t.figDeformed} ${g.name}.`), 300);
      pdf.heading(`${t.reactions}: ${g.name}`, 11);
      pdf.table([t.node, 'Fx [kN]', 'Fy [kN]', 'Fz [kN]', 'Mx [kN·m]', 'My [kN·m]', 'Mz [kN·m]'], g.r.reactions.slice(0, 60).map((x) => [String(x.nodeId), ...[x.fx, x.fy, x.fz, x.mx, x.my, x.mz].map((v) => fmt(v, 2, lang))]), [1, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3], 8);
      if (g.r.reactions.length > 60) pdf.paragraph(partial(60, g.r.reactions.length), 8.5);
    }

    if (include.has('modal') || include.has('buckling')) {
      pdf.heading(`4. ${t.dynamics}`);
      if (include.has('modal')) {
        const out = await runModal(m, 6);
        pdf.paragraph(t.modal, 10, { bold: true });
        pdf.table([t.mode, `${t.freq} [Hz]`, `${t.dir}`, 'Mx', 'My', 'Mz', t.certificate], (out.data.global_modes as Array<Record<string, any>>).map((x) => [String(x.mode), fmt(x.frequency_hz, 3, lang), String(x.dominant), fmt(x.mass_ratio_x, 3, lang), fmt(x.mass_ratio_y, 3, lang), fmt(x.mass_ratio_z, 3, lang), Array.isArray(x.enclosure_hz) && x.enclosure_hz[1] !== null ? `${fmt(x.enclosure_hz[0], 4, lang)}–${fmt(x.enclosure_hz[1], 4, lang)} Hz` : t.uncertified]), [0.8, 1.2, 1, 1, 1, 1, 1.8]);
        const comp = out.data.verification.completeness as { certified?: boolean; no_mode_missed_below_hz?: number } | undefined;
        pdf.paragraph(comp?.certified ? `${t.noModeMissed} ${fmt(comp.no_mode_missed_below_hz!, 3, lang)} Hz.` : t.completenessNot, 8.5, { color: [0.4, 0.4, 0.45] });
        for (const mode of (out.view?.modes?.items ?? []).slice(0, 3)) placeFigure(pdf, mode.figure, caption(`${t.figMode} ${mode.n}: ${mode.label}. ${t.exaggeratedNote}`), 240);
      }
      if (include.has('buckling')) {
        ws.use(m.id);
        const scope = caseOrComboOf(args.buckling_combination);
        const out = runBuckling(m, scope, 4);
        const bv = out.data.verification as { status?: string; first_factor_lower?: number; first_factor_upper?: number | null };
        pdf.paragraph(`${t.buckling} ${scopeLabel(scope)}: ${(out.data.load_factors as number[]).map((v) => fmt(v, 3, lang)).join(', ')}. ${bv.status === 'certified' ? `${t.firstFactorCert} ${fmt(bv.first_factor_lower!, 4, lang)}${bv.first_factor_upper !== null && bv.first_factor_upper !== undefined ? ` – ${fmt(bv.first_factor_upper, 4, lang)}` : ''}.` : `${t.uncertified}.`} ${t.othersComputed}`);
        const first = out.view?.modes?.items[0];
        if (first) placeFigure(pdf, first.figure, caption(`${t.figBuckling} ${scopeLabel(scope)}: ${first.label}. ${t.exaggeratedNote}`), 260);
      }
    }
    if (include.has('review')) {
      pdf.heading(`${include.has('modal') || include.has('buckling') ? 5 : 4}. ${t.review}`);
      ws.use(m.id);
      await ws.solved(m);
      const f = findings(60);
      if (!f.shown.length) pdf.paragraph('—', 9.5);
      for (const i of f.shown) {
        const mark = i.severity === 'error' ? 'X' : i.severity === 'warning' ? '!' : '·';
        pdf.paragraph(`${mark}  ${i.message}`, 9.5, { color: i.severity === 'error' ? [0.7, 0.1, 0.1] : i.severity === 'warning' ? [0.6, 0.4, 0.0] : [0.15, 0.15, 0.18] });
      }
    }
    pdf.heading(t.trust);
    const all = [...summary.cases, ...summary.combinations];
    pdf.paragraph(t.trustText.replace('{n}', String(all.filter((x) => x.verification.status === 'certified').length)).replace('{total}', String(all.length)), 9.5);
    const id = buildIdentity();
    pdf.table(['', ''], [
      [t.engine, `${id.engineVersion} (${id.engineCommit.slice(0, 12)})`], [t.wasm, id.wasmHash], [t.modelHash, modelFingerprint(m.snapshot)],
    ], [1.2, 4], 8);
    if (args.include_link === true) {
      ws.use(m.id);
      const link = linkFor(m);
      if (link.length < 2500) pdf.paragraph(`${t.open}: ${link.url}`, 7.5, { color: [0.2, 0.3, 0.6] });
    }
    pdf.heading(t.limits);
    pdf.paragraph(t.limitsText, 9.5);
    const bytes = pdf.bytes();
    const out = await writeInRoot(args.file, ['.pdf'], bytes, args.overwrite);
    return { data: { model: m.id, revision: m.revision, saved: out.saved, bytes: out.bytes, language: lang } };
  },
};

export function reportToolset(): McpTool[] {
  return [report];
}
