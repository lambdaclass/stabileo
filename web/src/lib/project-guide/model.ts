import { generateBeam, generateMultiStoryFrame, generatePortalFrame, generateTruss } from '../ai/capabilities/generators';
import type { ProjectGuideData, GuideSnapshot } from './types';

const CASE = { dead: 1, live: 2, wind: 3, seismic: 4, snow: 5 } as const;
const finitePositive = (value: number, max: number) => Number.isFinite(value) && value > 0 && value <= max;
const finiteLoad = (value: number) => Number.isFinite(value) && value >= 0 && value <= 10000;

export function validateGuideData(data: ProjectGuideData): string[] {
  const missing: string[] = [];
  if (!data.projectName.trim()) missing.push('projectName');
  if (!data.location.trim()) missing.push('location');
  if (data.structureType === 'beam' && !finitePositive(data.span, 100)) missing.push('span');
  if (data.structureType === 'portal' && (!finitePositive(data.span, 100) || !finitePositive(data.height, 40))) missing.push('portalDimensions');
  if (data.structureType === 'truss' && (!finitePositive(data.span, 150) || !finitePositive(data.height, 30) || !Number.isInteger(data.panels) || data.panels < 2 || data.panels > 30)) missing.push('trussDimensions');
  if (data.structureType === 'multiStory' && (!Number.isInteger(data.bays) || data.bays < 1 || data.bays > 10 || !Number.isInteger(data.floors) || data.floors < 1 || data.floors > 15 || !finitePositive(data.bayWidth, 30) || !finitePositive(data.floorHeight, 15))) missing.push('buildingDimensions');
  for (const [key, value] of Object.entries({ deadLoad: data.deadLoad, liveLoad: data.liveLoad, snowLoad: data.snowLoad, windLoad: data.windLoad, seismicLoad: data.seismicLoad })) {
    if (!finiteLoad(value)) missing.push(key);
  }
  if (data.snowLoad > 0 && data.deadLoad <= 0) missing.push('snowWithoutDeadLoad');
  if (!data.reviewed) missing.push('reviewed');
  return missing;
}

function combinationsFor(data: ProjectGuideData): GuideSnapshot['combinations'] {
  const wind = data.windLoad > 0;
  const seismic = data.seismicLoad > 0;
  const snow = data.snowLoad > 0;
  if (data.code === 'eurocode') {
    return [
      { id: 1, name: 'ELU · 1,35D + 1,50L', factors: [{ caseId: CASE.dead, factor: 1.35 }, { caseId: CASE.live, factor: 1.5 }] },
      { id: 2, name: 'ELS · D + L', factors: [{ caseId: CASE.dead, factor: 1 }, { caseId: CASE.live, factor: 1 }] },
      ...(snow ? [{ id: 3, name: 'ELU · 1,35D + 1,50L + 1,50S', factors: [{ caseId: CASE.dead, factor: 1.35 }, { caseId: CASE.live, factor: 1.5 }, { caseId: CASE.snow, factor: 1.5 }] }] : []),
      ...(wind ? [{ id: 4, name: 'ELU · 1,35D + 1,50W + 0,75L', factors: [{ caseId: CASE.dead, factor: 1.35 }, { caseId: CASE.wind, factor: 1.5 }, { caseId: CASE.live, factor: 0.75 }] }] : []),
      ...(seismic ? [{ id: 5, name: 'ELU sísmico · D + 0,30L + E', factors: [{ caseId: CASE.dead, factor: 1 }, { caseId: CASE.live, factor: 0.3 }, { caseId: CASE.seismic, factor: 1 }] }] : []),
    ];
  }
  return [
    { id: 1, name: '1,2D + 1,6L', factors: [{ caseId: CASE.dead, factor: 1.2 }, { caseId: CASE.live, factor: 1.6 }] },
    { id: 2, name: '1,4D', factors: [{ caseId: CASE.dead, factor: 1.4 }] },
    ...(wind ? [{ id: 3, name: '1,2D + L + 1,6W', factors: [{ caseId: CASE.dead, factor: 1.2 }, { caseId: CASE.live, factor: 1 }, { caseId: CASE.wind, factor: 1.6 }] }] : []),
    ...(seismic ? [{ id: 4, name: '1,2D + L + E', factors: [{ caseId: CASE.dead, factor: 1.2 }, { caseId: CASE.live, factor: 1 }, { caseId: CASE.seismic, factor: 1 }] }] : []),
    ...(snow ? [{ id: 5, name: '1,2D + 1,6S', factors: [{ caseId: CASE.dead, factor: 1.2 }, { caseId: CASE.snow, factor: 1.6 }] }] : []),
  ];
}

function casesFor(data: ProjectGuideData): GuideSnapshot['loadCases'] {
  return [
    { id: CASE.dead, type: 'D', name: 'Permanente' },
    { id: CASE.live, type: 'L', name: 'Variable' },
    ...(data.windLoad > 0 ? [{ id: CASE.wind, type: 'W', name: 'Viento' }] : []),
    ...(data.seismicLoad > 0 ? [{ id: CASE.seismic, type: 'E', name: 'Sismo' }] : []),
    ...(data.snowLoad > 0 ? [{ id: CASE.snow, type: 'S', name: 'Nieve' }] : []),
  ];
}

function withCase(load: GuideSnapshot['loads'][number], id: number, caseId: number): GuideSnapshot['loads'][number] {
  return { ...load, data: { ...load.data, id, caseId } };
}

export function snapshotFromGuide(data: ProjectGuideData): GuideSnapshot {
  const missing = validateGuideData(data);
  if (missing.length) throw new Error(`Datos de proyecto incompletos: ${missing.join(', ')}`);
  const lateral = Math.max(data.windLoad, data.seismicLoad);
  let snapshot: GuideSnapshot;
  if (data.structureType === 'beam') {
    snapshot = generateBeam({ span: data.span, q: -data.deadLoad, section: data.beamSection }) as unknown as GuideSnapshot;
  } else if (data.structureType === 'portal') {
    snapshot = generatePortalFrame({
      width: data.span, height: data.height, q_beam: -data.deadLoad, h_lateral: lateral,
      beam_section: data.beamSection, column_section: data.columnSection,
    }) as unknown as GuideSnapshot;
  } else if (data.structureType === 'truss') {
    snapshot = generateTruss({
      span: data.span, height: data.height, n_panels: data.panels, pattern: data.pattern, top_load: -data.deadLoad,
    }) as unknown as GuideSnapshot;
  } else {
    snapshot = generateMultiStoryFrame({
      n_bays: data.bays, n_floors: data.floors, bay_width: data.bayWidth, floor_height: data.floorHeight,
      q_beam: -data.deadLoad, h_lateral: lateral, beam_section: data.beamSection, column_section: data.columnSection,
    }) as unknown as GuideSnapshot;
  }

  const baseLoads = snapshot.loads;
  const gravityLoads = baseLoads.filter(load => load.type === 'distributed' || (load.type === 'nodal' && Number(load.data.fz) !== 0));
  const lateralLoads = baseLoads.filter(load => load.type === 'nodal' && Number(load.data.fx) !== 0);
  const outputLoads: GuideSnapshot['loads'] = [];
  let loadId = 1;
  for (const load of baseLoads) outputLoads.push(withCase(load, loadId++, CASE.dead));
  for (const load of gravityLoads) outputLoads.push(withCase(load, loadId++, CASE.live));
  if (data.snowLoad > 0) {
    for (const load of gravityLoads) {
      const ratio = data.snowLoad / data.deadLoad;
      outputLoads.push(withCase({ ...load, data: {
        ...load.data,
        ...(load.type === 'distributed'
          ? { qI: Number(load.data.qI) * ratio, qJ: Number(load.data.qJ) * ratio }
          : { fz: Number(load.data.fz) * ratio }),
      } }, loadId++, CASE.snow));
    }
  }
  if (data.windLoad > 0 && lateral > 0) {
    for (const load of lateralLoads) {
      const ratio = data.windLoad / lateral;
      outputLoads.push(withCase({ ...load, data: { ...load.data, fx: Number(load.data.fx) * ratio } }, loadId++, CASE.wind));
    }
  }
  if (data.seismicLoad > 0 && lateral > 0) {
    for (const load of lateralLoads) {
      const ratio = data.seismicLoad / lateral;
      outputLoads.push(withCase({ ...load, data: { ...load.data, fx: Number(load.data.fx) * ratio } }, loadId++, CASE.seismic));
    }
  }

  snapshot.name = data.projectName.trim();
  snapshot.loads = outputLoads;
  snapshot.loadCases = casesFor(data);
  snapshot.combinations = combinationsFor(data);
  snapshot.nextId.load = loadId;
  snapshot.nextId.loadCase = CASE.snow + 1;
  snapshot.nextId.combination = (snapshot.combinations?.length ?? 0) + 1;
  snapshot.localAxisConvention = 'zUpStrongAxis';
  snapshot.projectInfo = {
    client: data.client.trim() || undefined,
    job: data.projectName.trim(),
    site: data.location.trim(),
    revisions: [{ code: 'P0', date: new Date().toISOString().slice(0, 10), note: 'Generado con el asistente de proyecto' }],
  };
  snapshot.materials = snapshot.materials.map(([id, material]) => [id, {
    ...material,
    name: data.materialGrade === 'A36' ? 'Acero A36' : 'Acero S275JR',
    fy: data.materialGrade === 'A36' ? 250 : 275,
  }]);
  return snapshot;
}

export function guideReportNotes(data: ProjectGuideData): string {
  const code = { eurocode: 'CTE / Eurocódigo', cirsoc: 'CIRSOC', asce: 'ASCE / AISC' }[data.code];
  return [
    'FICHA DE ENCARGO', data.brief.trim(), '',
    'RESUMEN DEL ASISTENTE', data.summary.trim() || 'Sin resumen adicional.', '',
    `Ubicación: ${data.location}. Normativa de partida: ${code}.`,
    `Acciones (valores introducidos): permanente ${data.deadLoad} kN/m, variable ${data.liveLoad} kN/m, nieve ${data.snowLoad} kN/m, viento ${data.windLoad} kN, sismo ${data.seismicLoad} kN.`,
    'Las combinaciones incluidas son una propuesta inicial y deben revisarse frente a la normativa y los anexos nacionales aplicables.', '',
    'SUPUESTOS DECLARADOS', ...(data.assumptions.length ? data.assumptions.map(item => `• ${item}`) : ['• Ninguno adicional.']), '',
    'CUESTIONES PENDIENTES', ...(data.questions.length ? data.questions.map(item => `• ${item}`) : ['• Ninguna adicional.']), '',
    'ALCANCE DE LA ENTREGA',
    'El modelo y los resultados se han generado con Stabileo. Este documento no acredita por sí solo el cumplimiento normativo ni sustituye la revisión de un profesional cualificado. Las comprobaciones de armaduras, uniones, cimentación y detalles constructivos deben validarse por los procedimientos aplicables.',
  ].join('\n');
}
