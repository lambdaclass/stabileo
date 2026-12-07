import type { ReliabilityStatus } from './charts';
import type { Region } from './data';
import type { AuditLocale } from './i18n';
import type { BoardTab, CountryId, Difficulty, FeedStatus, QueueItem, SolverTarget, StageId, TrackId } from './hub';
import { en } from './hub-copy-en';
import { es } from './hub-copy-es';
import { pt } from './hub-copy-pt';

export type Band = { heading: string; intro: string };
export type Headline = { value: string; label: string };
export type RegionCopy = { title: string; lineage: string; audited: string[]; numbers: Headline[] };

export type HubStrings = {
  stripLabel: string;
  bands: { map: Band; charts: Band; pipeline: Band; board: Band; feed: Band };
  map: {
    label: string;
    legend: { deep: string; mapped: string; queued: string };
    choose: string;
    countries: Record<CountryId, string>;
    lineage: string;
    audited: string;
    numbers: string;
    theorems: string;
    dossiers: string;
    noDossier: string;
    regions: Record<Region, RegionCopy>;
  };
  charts: {
    reliability: {
      title: string;
      share: string;
      axis: string;
      model: string;
      lean: string;
      statuses: Record<ReliabilityStatus, string>;
      tie: string;
      checkedFor: Record<'eg' | 'en610', string>;
      countries: Record<string, string>;
    };
    source: string;
    tabs: string;
    shear: { tab: string; title: string; xAxis: string; yAxis: string; series: { aci14: string; aci19: string; en: string }; gap: string; rho: string; note: string };
    seismic: { tab: string; title: string; xAxis: string; yAxis: string; series: { tbdy: string; en: string; asce: string }; gap: string; note: string; reduction: string; codes: string };
  };
  pipeline: {
    label: string;
    tracksHeading: string;
    stagesHeading: string;
    tracks: Record<TrackId, { name: string; link: string }>;
    stages: Record<StageId, { name: string; detail: string }>;
    quickstart: { heading: string; import: string; verify: string };
  };
  board: {
    tabs: string;
    names: Record<BoardTab, string>;
    intros: Record<BoardTab, string>;
    queue: { lineage: string; status: string; cta: string; lineages: Record<QueueItem['id'], string> };
    problems: {
      difficulty: string;
      domain: string;
      difficulties: Record<Difficulty, string>;
      goal: string;
      stub: string;
      cta: string;
      shown: string;
      link: string;
      items: Record<string, { title: string; goal: string; stub: string; domain: string }>;
    };
    solvers: { cta: string; items: Record<SolverTarget['id'], { title: string; text: string }> };
  };
  feed: {
    label: string;
    date: string;
    target: string;
    magnitude: string;
    status: string;
    proof: string;
    open: string;
    statuses: Record<FeedStatus, string>;
    items: Record<string, { target: string; title: string; magnitude: string; note?: string; link?: string }>;
  };
  tracker: {
    heading: string;
    intro: string;
    stageLabel: string;
    stageOf: string;
    evidenceCounts: string;
    openDoc: string;
    openBug: string;
    stages: Record<'drafted' | 'submitted' | 'acknowledged' | 'fixed', string>;
    items: Record<'inti' | 'aci' | 'aisc' | 'cen' | 'opensees', { body: string; codes: string; note: string }>;
  };
};

export const HUB_STRINGS: Record<AuditLocale, HubStrings> = { en, es, pt };
