import type { ReliabilityStatus } from './charts';
import type { Region } from './data';
import type { AuditLocale } from './i18n';
import type { BaselineId, BoardTab, CountryId, Difficulty, DifficultyFilter, EvidenceKind, FeedFilter, FeedId, FeedStatus, OpenProblemId, QueueItem, SolverTarget, StageId, TrackId } from './hub';
import { en } from './hub-copy-en';
import { es } from './hub-copy-es';
import { pt } from './hub-copy-pt';

export type Band = { heading: string; intro: string };
export type Headline = { value: string; label: string };
export type RegionCopy = { title: string; lineage: string; audited: string[]; numbers: Headline[] };

export type HubStrings = {
  stripLabel: string;
  bands: { map: Band; charts: Band; pipeline: Band; board: Band; feed: Band; leaderboard: Band; join: Band };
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
  leaderboard: {
    label: string;
    caption: string;
    pinnedDep: string;
    dateNote: string;
    communityEmpty: string;
    metrics: {
      mechanics: { label: string; note: string };
      codes: { label: string; note: string };
      baseline: { label: string; note: string };
    };
    columns: { id: string; contributor: string; scope: string; lineage: string; gate: string };
    tracks: Record<'codes' | 'solver' | 'theorems', string>;
    builtOnRoot: string;
    standalone: string;
    checkLink: string;
    openCallout: {
      tag: string;
      title: string;
      body: string;
      ctaProblems: string;
      ctaJoin: string;
    };
    rows: Record<BaselineId, { contributor: string; scope: string; gate: string; linkLabel: string }>;
  };
  board: {
    tabs: string;
    names: Record<BoardTab, string>;
    intros: Record<BoardTab, string>;
    queue: { lineage: string; status: string; cta: string; lineages: Record<QueueItem['id'], string> };
    problems: {
      difficulty: string;
      domain: string;
      lineage: string;
      filterLabel: string;
      filters: Record<DifficultyFilter, string>;
      difficulties: Record<Difficulty, string>;
      goal: string;
      stub: string;
      cta: string;
      shown: string;
      link: string;
      items: Record<OpenProblemId, { title: string; goal: string; stub: string; domain: string }>;
    };
    solvers: { cta: string; items: Record<SolverTarget['id'], { title: string; text: string }> };
  };
  join: {
    copyCmd: string;
    copiedCmd: string;
    copyFailed: string;
    copyLabel: string;
    paths: {
      engineer: { tag: string; title: string; summary: string; triageNote: string; checklistHeading: string; checklist: [string, string, string, string]; githubNote: string; cta: string };
      agent: { tag: string; title: string; summary: string; prereqs: string; steps: [string, string, string]; cmdLabel: string; boardCta: string; cta: string };
      loop: { tag: string; title: string; summary: string; guardrails: string; previewLabel: string; paidLabel: string; paidNote: string; cta: string };
    };
  };
  feed: {
    label: string;
    filterLabel: string;
    filters: Record<FeedFilter, string>;
    shown: string;
    empty: string;
    date: string;
    target: string;
    magnitude: string;
    scopeLabel: string;
    status: string;
    open: string;
    proof: string;
    trackerLink: string;
    explorerLink: string;
    evidence: Record<EvidenceKind, string>;
    statuses: Record<FeedStatus, string>;
    items: Record<FeedId, { target: string; title: string; magnitude: string; note?: string; link?: string }>;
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
