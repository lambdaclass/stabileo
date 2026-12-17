import { completeLlm, parseJsonObject } from '../ai/browser-provider';
import { defaultGuideData, type GuideCode, type GuideMaterial, type GuideStructureType, type ProjectGuideData } from './types';
import type { AiCredentials } from '../ai/keys.svelte';

const BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    projectName: { type: 'string' }, client: { type: 'string' }, location: { type: 'string' },
    summary: { type: 'string' },
    code: { type: 'string', enum: ['eurocode', 'cirsoc', 'asce'] },
    structureType: { type: 'string', enum: ['beam', 'portal', 'truss', 'multiStory'] },
    materialGrade: { type: 'string', enum: ['A36', 'S275'] },
    beamSection: { type: 'string' }, columnSection: { type: 'string' },
    span: { type: 'number' }, height: { type: 'number' },
    bays: { type: 'integer' }, floors: { type: 'integer' }, bayWidth: { type: 'number' }, floorHeight: { type: 'number' },
    panels: { type: 'integer' }, pattern: { type: 'string', enum: ['pratt', 'warren', 'howe'] },
    deadLoad: { type: 'number' }, liveLoad: { type: 'number' }, snowLoad: { type: 'number' },
    windLoad: { type: 'number' }, seismicLoad: { type: 'number' },
    assumptions: { type: 'array', items: { type: 'string' } },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'projectName', 'client', 'location', 'summary', 'code', 'structureType', 'materialGrade',
    'beamSection', 'columnSection', 'span', 'height', 'bays', 'floors', 'bayWidth', 'floorHeight',
    'panels', 'pattern', 'deadLoad', 'liveLoad', 'snowLoad', 'windLoad', 'seismicLoad', 'assumptions', 'questions',
  ],
} as const;

const text = (value: unknown, fallback = ''): string => typeof value === 'string' ? value.trim().slice(0, 1000) : fallback;
const list = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean).slice(0, 20) : [];
const number = (value: unknown, fallback: number): number => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
const integer = (value: unknown, fallback: number): number => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(value as T) ? value as T : fallback;

export function normalizeBriefAnalysis(raw: unknown, brief: string): ProjectGuideData {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const defaults = defaultGuideData();
  return {
    ...defaults,
    brief,
    summary: text(source.summary),
    projectName: text(source.projectName, defaults.projectName),
    client: text(source.client),
    location: text(source.location),
    code: oneOf<GuideCode>(source.code, ['eurocode', 'cirsoc', 'asce'], defaults.code),
    structureType: oneOf<GuideStructureType>(source.structureType, ['beam', 'portal', 'truss', 'multiStory'], defaults.structureType),
    materialGrade: oneOf<GuideMaterial>(source.materialGrade, ['A36', 'S275'], defaults.materialGrade),
    beamSection: text(source.beamSection, defaults.beamSection),
    columnSection: text(source.columnSection, defaults.columnSection),
    span: number(source.span, defaults.span),
    height: number(source.height, defaults.height),
    bays: integer(source.bays, defaults.bays),
    floors: integer(source.floors, defaults.floors),
    bayWidth: number(source.bayWidth, defaults.bayWidth),
    floorHeight: number(source.floorHeight, defaults.floorHeight),
    panels: integer(source.panels, defaults.panels),
    pattern: oneOf(source.pattern, ['pratt', 'warren', 'howe'] as const, defaults.pattern),
    deadLoad: number(source.deadLoad, defaults.deadLoad),
    liveLoad: number(source.liveLoad, defaults.liveLoad),
    snowLoad: number(source.snowLoad, defaults.snowLoad),
    windLoad: number(source.windLoad, defaults.windLoad),
    seismicLoad: number(source.seismicLoad, defaults.seismicLoad),
    assumptions: list(source.assumptions),
    questions: list(source.questions),
    reviewed: false,
  };
}

export async function analyzeProjectBrief(credentials: AiCredentials, brief: string, locale = 'es'): Promise<ProjectGuideData> {
  if (brief.trim().length < 20) throw new Error('La ficha debe tener al menos 20 caracteres.');
  const response = await completeLlm(credentials, {
    system: `You read structural engineering commission briefs and turn them into structured input for a project wizard.
Return ONLY a JSON object matching the schema. Do not perform structural calculations and do not claim code compliance.
Extract only stated values. Use -1 for a missing numeric value and an empty string for missing text.
Choose the closest structure type and code only when there is evidence; otherwise ask the user in questions.
Keep every uncertainty, alternative or missing critical input in questions. Put defaults suggested by you in assumptions, never in questions.
Use locale ${locale} for summary, assumptions and questions. Keep model identifiers and section names unchanged.
Dead/live/snow loads are distributed kN/m; wind and seismic are resulting horizontal point loads in kN. If the brief gives other units, convert them and record the conversion in assumptions.`,
    messages: [{ role: 'user', content: brief.trim() }],
    maxTokens: 5000,
    json: { name: 'project_brief', schema: BRIEF_SCHEMA },
  });
  return normalizeBriefAnalysis(parseJsonObject(response.text), brief.trim());
}
