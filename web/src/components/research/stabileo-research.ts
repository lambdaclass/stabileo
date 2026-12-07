import { isHttpUrl } from './urls';

export type Track = 'math' | 'engineering';

export const TRACKS: readonly Track[] = ['math', 'engineering'];

export const PORTFOLIO_DOI = '10.5281/zenodo.24876554';
export const SOURCE_URL = 'https://github.com/lambdaclass/stabileo/tree/main/research/papers';
export const LEAN_URL = 'https://github.com/lambdaclass/stabileo/tree/main/lean';

export const STABILEO_PAPERS: Readonly<Record<string, { n: number; track: Track; thumb: string; working?: true; interactive?: true }>> = {
  'carrone-2026-first-yield-collapse': { n: 1, track: 'math', thumb: 'p01-ratchet', interactive: true },
  'carrone-2026-rigid-plastic-commutation': { n: 2, track: 'math', thumb: 'p02-commutation' },
  'carrone-2026-singular-stiffness-limits': { n: 3, track: 'engineering', thumb: 'p03-flywheel' },
  'carrone-2026-legendre-shear-envelopes': { n: 4, track: 'engineering', thumb: 'p04-legendre', interactive: true },
  'carrone-2026-worst-case-seismic-energy': { n: 5, track: 'engineering', thumb: 'p05-powerlaw', interactive: true },
  'carrone-2026-rocking-overturning': { n: 6, track: 'engineering', thumb: 'p06-rocking', interactive: true },
  'carrone-2026-friction-pendulum': { n: 7, track: 'engineering', thumb: 'p07-friction-pendulum', interactive: true },
  'carrone-2026-prager-synge-3d': { n: 8, track: 'math', thumb: 'p08-hypercircle', interactive: true },
  'carrone-2026-fragility-envelopes': { n: 9, track: 'math', thumb: 'p09-chernoff' },
  'carrone-2026-frictional-limit-analysis': { n: 10, track: 'engineering', thumb: 'p10-pier', interactive: true },
  'carrone-2026-geomechanics-limit-analysis': { n: 11, track: 'engineering', thumb: 'p11-davis', interactive: true },
  'carrone-2026-certified-truss-optimization': { n: 12, track: 'math', thumb: 'p12-michell', interactive: true },
  'carrone-2026-tensegrity-cables': { n: 13, track: 'math', thumb: 'p13-snapback' },
  'carrone-2026-rare-gap-buckling': { n: 14, track: 'math', thumb: 'p14-gumbel', interactive: true },
  'carrone-2026-spectral-load-capacity': { n: 15, track: 'math', thumb: 'p15-sensors', interactive: true },
  'carrone-2026-no-preview-isolation': { n: 16, track: 'math', thumb: 'p16-no-preview', interactive: true },
  'carrone-2026-seismic-separation': { n: 17, track: 'math', thumb: 'p17-separation', interactive: true },
  'carrone-2026-biaxial-torsion': { n: 18, track: 'engineering', thumb: 'p18-biaxial', working: true },
  'carrone-2026-inelastic-pounding': { n: 19, track: 'engineering', thumb: 'p19-pounding', interactive: true },
};

export const hasExplorer = (id: string) => STABILEO_PAPERS[id]?.interactive === true;

export const isStabileoPaper = (id: string) => Object.hasOwn(STABILEO_PAPERS, id);

export function partitionCatalogue<P extends { id: string }>(papers: readonly P[]) {
  return {
    stabileoPapers: papers.filter((p) => isStabileoPaper(p.id)).sort((a, b) => STABILEO_PAPERS[a.id].n - STABILEO_PAPERS[b.id].n),
    externalCatalogue: papers.filter((p) => !isStabileoPaper(p.id)),
  };
}

export function inTrack<P extends { id: string }>(papers: readonly P[], track: Track | null): P[] {
  return papers.filter((p) => !track || STABILEO_PAPERS[p.id]?.track === track);
}

export function archiveUrl(paper: { data: readonly (string | { url: string })[] }): string | undefined {
  return paper.data.map((d) => (typeof d === 'string' ? d : d.url)).find(isHttpUrl);
}

export const thumbOf = (id: string) => STABILEO_PAPERS[id].thumb;

export const displayTitle = (title: string) => title.replace(/\s*\(v\d+(?:\.\d+)*\)$/, '');

export const paperNumber = (id: string) => String(STABILEO_PAPERS[id].n).padStart(2, '0');

export function preprintBadge(paper: { id: string; dependencies: readonly string[] }): 'workingPreprint' | 'preprintLean' | 'preprint' {
  if (STABILEO_PAPERS[paper.id]?.working) return 'workingPreprint';
  return paper.dependencies.includes('Lean 4') ? 'preprintLean' : 'preprint';
}
