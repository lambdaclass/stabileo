import type { Block } from './types';

const nextReleaseAdvisories = [
  'SA-2026-108-planar-projection-nodal-forces.md',
  'SA-2026-109-dxf-support-labels.md',
  'SA-2026-110-solver-json-boundary.md',
  'SA-2026-111-gravity-shared-deck-coverage.md',
  'SA-2026-112-basic-3d-shell-omission.md',
  'SA-2026-113-native-supplied-linear-certificates.md',
  'SA-2026-114-saved-combination-load-groups.md',
  'SA-2026-115-gravity-floor-region-ownership.md',
  'SA-2026-116-nonlinear-continuation-and-inclined-loads.md',
  'SA-2026-117-static-shell-self-weight-density.md',
  'SA-2026-118-self-weight-group-targets.md',
  'SA-2026-119-modal-mass-missing-density.md',
  'SA-2026-120-gravity-deck-load-placement.md',
  'SA-2026-121-planar-nonlinear-member-loads.md',
  'SA-2026-122-generated-load-combinations.md',
  'SA-2026-123-gravity-headroom-and-cover.md',
  'SA-2026-124-scoped-self-weight.md',
  'SA-2026-125-shared-rigid-support-degree.md',
  'SA-2026-126-repeated-load-combination-terms.md',
  'SA-2026-127-unmeshed-wall-slab-junctions.md',
  'SA-2026-128-sign-reversing-member-loads.md',
  'SA-2026-129-moving-load-force-jumps.md',
  'SA-2026-130-planar-elastic-mechanisms.md',
  'SA-2026-131-ignored-analysis-input.md',
  'SA-2026-132-stored-project-drawing-plane.md',
  'SA-2026-133-beam-ductility.md',
  'SA-2026-134-shell-faces.md',
  'SA-2026-135-ai-reversed-2d-loads.md',
  'SA-2026-136-planar-nodal-loads-off-xy.md',
  'SA-2026-137-space-supports-read-by-name-in-2d.md',
  'SA-2026-138-steel-tubes-cirsoc-301.md',
  'SA-2026-139-adopted-angle-pair-as-rectangle.md',
  'SA-2026-140-deflection-with-reduced-inertia.md',
  'SA-2026-141-deflection-with-rigid-offsets.md',
  'SA-2026-142-free-turn-solved.md',
  'SA-2026-143-staad-sections-misread.md',
  'SA-2026-144-slab-solved-as-wall.md',
  'SA-2026-145-colour-map-2d-member-ends.md',
  'SA-2026-146-member-stress-turned-or-asymmetric-sections.md',
  'SA-2026-147-wall-in-plane-moment.md',
  'SA-2026-148-columns-bent-about-both-axes.md',
  'SA-2026-149-members-that-are-not-rectangles.md',
  'SA-2026-150-supports-off-their-nodes.md',
  'SA-2026-151-ts500-sheets.md',
  'SA-2026-152-beams-with-their-section-turned.md',
  'SA-2026-153-members-reversed.md',
  'SA-2026-154-side-bars-of-beams.md',
  'SA-2026-155-hooked-bars-of-aci-318-19.md',
  'SA-2026-156-footings-off-their-base.md',
  'SA-2026-157-diagonals-of-coupling-beams.md',
];

export function nextReleaseAdvisoryBlocks(status: string, linkText: string): Block[] {
  return nextReleaseAdvisories.flatMap<Block>((filename) => {
    const id = filename.split('-', 3).join('-');
    return [
      { k: 'note', t: `${id} — ${status}` },
      {
        k: 'ext',
        href: `https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/${filename}`,
        label: id,
        t: linkText,
      },
    ];
  });
}
