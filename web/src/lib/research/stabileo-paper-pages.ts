export const STABILEO_PAPER_ROOT = '/research/papers';

export const STABILEO_PAPER_PAGES: readonly (readonly [number: string, slug: string])[] = [
  ['01', 'first-yield-collapse'],
  ['02', 'rigid-plastic-commutation'],
  ['03', 'singular-stiffness-limits'],
  ['04', 'legendre-shear-envelopes'],
  ['05', 'worst-case-seismic-energy'],
  ['06', 'rocking-overturning'],
  ['07', 'friction-pendulum'],
  ['08', 'prager-synge-3d'],
  ['09', 'fragility-envelopes'],
  ['10', 'frictional-limit-analysis'],
  ['11', 'geomechanics-limit-analysis'],
  ['12', 'certified-truss-optimization'],
  ['13', 'tensegrity-cables'],
  ['14', 'rare-gap-buckling'],
  ['15', 'spectral-load-capacity'],
  ['16', 'no-preview-isolation'],
  ['17', 'seismic-separation'],
  ['18', 'biaxial-torsion'],
  ['19', 'inelastic-pounding'],
];

export const STABILEO_PAPER_SLUGS: Readonly<Record<string, string>> = Object.fromEntries(STABILEO_PAPER_PAGES);

export const STABILEO_PAPER_PATHS: readonly string[] = STABILEO_PAPER_PAGES.map(([, slug]) => `${STABILEO_PAPER_ROOT}/${slug}`);

export function stabileoPaperPath(number: string): string | undefined {
  return Object.hasOwn(STABILEO_PAPER_SLUGS, number) ? `${STABILEO_PAPER_ROOT}/${STABILEO_PAPER_SLUGS[number]}` : undefined;
}

export function stabileoPaperPathOf(paperId: string): string | undefined {
  const path = `${STABILEO_PAPER_ROOT}/${paperId.replace(/^carrone-2026-/, '')}`;
  return paperId.startsWith('carrone-2026-') && STABILEO_PAPER_PATHS.includes(path) ? path : undefined;
}
