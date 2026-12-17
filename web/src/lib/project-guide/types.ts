import type { AiCredentials } from '../ai/keys.svelte';
import type { ModelSnapshot } from '../store/history.svelte';

export type GuideStructureType = 'beam' | 'portal' | 'truss' | 'multiStory';
export type GuideCode = 'eurocode' | 'cirsoc' | 'asce';
export type GuideMaterial = 'A36' | 'S275';

export interface ProjectGuideData {
  brief: string;
  summary: string;
  projectName: string;
  client: string;
  location: string;
  code: GuideCode;
  structureType: GuideStructureType;
  materialGrade: GuideMaterial;
  beamSection: string;
  columnSection: string;
  span: number;
  height: number;
  bays: number;
  floors: number;
  bayWidth: number;
  floorHeight: number;
  panels: number;
  pattern: 'pratt' | 'warren' | 'howe';
  deadLoad: number;
  liveLoad: number;
  snowLoad: number;
  windLoad: number;
  seismicLoad: number;
  assumptions: string[];
  questions: string[];
  reviewed: boolean;
}

export function defaultGuideData(): ProjectGuideData {
  return {
    brief: '', summary: '', projectName: 'Nuevo proyecto', client: '', location: '',
    code: 'eurocode', structureType: 'portal', materialGrade: 'A36', beamSection: 'IPE 300', columnSection: 'HEB 300',
    span: 6, height: 4, bays: 2, floors: 2, bayWidth: 6, floorHeight: 3.5, panels: 4, pattern: 'pratt',
    deadLoad: 5, liveLoad: 3, snowLoad: 0, windLoad: 0, seismicLoad: 0,
    assumptions: [], questions: [], reviewed: false,
  };
}

export interface GuideAnalysis {
  data: ProjectGuideData;
  credentials: AiCredentials;
}

export type GuideSnapshot = ModelSnapshot;
