/**
 * The design–detailing feedback loop, on the real production path and at its edges.
 *
 * The production journey lives in `fixture-acceptance.test.ts`, which asserts the twelve
 * conditions. This file asserts the properties that make the loop safe to run at all: that
 * it terminates, that it cannot cycle, that it never assigns steel the engineer pinned, that
 * it never reuses a nominal-geometry certificate, and that every failure mode stays
 * distinguishable from every other.
 */

import { describe, expect, it } from 'vitest';
import frame from '../../../templates/fixtures/rc-design-qa-8.json';
import { runDesign } from '../../design/candidate-search';
import { cirsoc201Adapter } from '../../design/adapters/cirsoc201-adapter';
import { solveFixture } from '../../design/__tests__/helpers';
import { runDetailing, type RunDetailingResult } from '../run-detailing';
import {
  DEFAULT_MAX_ITERATIONS, runDesignFeedbackLoop,
  type DesignFeedbackLoopResult,
} from '../design-feedback-loop';
import {
  assertRepairInvariants, buildFinalGeometryFeedback, finalGeometryHash,
  selectCandidateUnderFinalGeometry, structuredFailures,
} from '../../design/final-geometry-feedback';
import { rebarHash } from '../../design/rebar-hash';
import { createBeamCandidateGenerator } from '../../design/candidate-enumerate-beam';
import type { CandidateFeedback } from '../../design/candidate-generator';
import { DESIGN_TARGET_UTILIZATION, type MemberDesignOutcome } from '../../design/outcome';
import { buildMemberContext, type MemberContext } from '../../design/member-context';
import { extractGoverningDemands, type ElementStationResult, type ProvidedRebarResult } from '../../station-design-forces';

interface Harness {
  contexts: Map<number, MemberContext>;
  outcomes: ReadonlyMap<number, MemberDesignOutcome>;
  detail: (o: ReadonlyMap<number, MemberDesignOutcome>) => RunDetailingResult;
  detailCalls: () => number;
}

let cachedHarness: Harness | null = null;

/**
 * The real chain: solve → design → detail. Nothing seeded but the beams' stirrup bar.
 *
 * The beams are offered Ø8 stirrups only. With the default Ø6, CIRSOC 201-2025 §9.6.3.1 asks
 * Av,min wherever Vu > φ·0,085·√f'c·bw·d, and Ø6 2 ramas reach it only at 225 mm on these
 * 300 mm webs (Av,min = 0,35·300·225/420 = 0,56 cm² ≤ 0,57), so the design closes the spacing
 * to 225 mm from the start and nothing fails at the final geometry: the loop has nothing to do
 * (`fixture-acceptance.test.ts` records that). Ø8 meets Av,min at 250 mm (1,01 cm²), so the
 * search spends the table's nominal limit again and coordination moves it under: the scenario
 * this file exists to test, with the same limits (24,8 and 24,3 cm), the same final
 * utilisations (1,008 and 1,030) and the same repair (250 → 225 mm).
 */
function harness(): Harness {
  if (cachedHarness) return cachedHarness;
  const raw = solveFixture(frame as never);
  const contexts = new Map([...raw.contexts].map(([id, c]) => [id, c.elementType === 'beam'
    ? { ...c, material: { ...c.material, stirrupDia: 8, stirrupDiametersMm: [8] } } : c]));
  const solved = { ...raw, contexts };
  const summary = runDesign(cirsoc201Adapter, solved.contexts.values(), { maxRunMs: 180_000 });
  let calls = 0;
  const detail = (outcomes: ReadonlyMap<number, MemberDesignOutcome>) => {
    calls++;
    return runDetailing({
      contexts: solved.contexts,
      outcomes,
      nodes: solved.data.nodes as never,
      elements: solved.data.elements as never,
      edition: '2025',
      maxAggregateSizeMm: 19,
      verifierId: 'cirsoc201.provided.v2.2025',
      demandRevision: 1,
      // The assignment's reinforcement, not the model's: mid-loop they differ.
      reverify: (id: number, loss: never) => {
        const ctx = solved.contexts.get(id);
        const accepted = outcomes.get(id)?.accepted;
        if (!ctx || !accepted) return 'fail' as const;
        const res = cirsoc201Adapter.verify({ ...ctx, finalGeometry: loss } as never, accepted);
        return res?.overallStatus === 'fail' ? 'fail' as const
          : res?.overallStatus === 'warn' ? 'warn' as const : 'ok' as const;
      },
    } as never);
  };
  cachedHarness = {
    contexts: solved.contexts, outcomes: summary.outcomes, detail,
    detailCalls: () => calls,
  };
  return cachedHarness;
}

let cachedLoop: DesignFeedbackLoopResult | null = null;
function loop(): DesignFeedbackLoopResult {
  if (cachedLoop) return cachedLoop;
  const h = harness();
  cachedLoop = runDesignFeedbackLoop({
    adapter: cirsoc201Adapter,
    contexts: h.contexts,
    outcomes: h.outcomes,
    detail: h.detail,
  });
  return cachedLoop;
}

/**
 * ── REBASELINED when Table 9.7.6.2.2 was implemented in full ──────
 *
 * This block used to be titled "beams 7 and 8" and asserted that exactly two members
 * failed at their final geometry. Four do. The extra two are not a regression; they are the
 * defect the old rule hid.
 *
 * `maxStirrupSpacing` had a branch `if (VsReq <= 0) return min(0,8·d, 300 mm)`. Table
 * 9.7.6.2.2 is indexed on "V_s **requerido**", so a required V_s of zero is row 1 and the
 * limit is the lesser of d/2 and 400 mm — never `0,8·d`. In the SPAN region of members 5, 6,
 * 7 and 8 the required V_s is zero, so all four span regions were being checked against an
 * invented 300 mm limit instead of the table's d/2. At the final geometry d/2 is 248 mm
 * (members 5 and 6) or 242 mm (7 and 8), and 250 mm was provided.
 *
 * So the previous baseline certified a 250 mm span spacing that the regulation forbids, on
 * four members. That is the false pass F6 predicted, now measured on the production path.
 *
 * The two pairs differ in HOW MUCH depth they lose, which is why they fail by different
 * amounts and repair to different utilizations:
 *   5, 6 — no joint-layer movement, only Table 26.6.2.1(a)'s 15 mm → d = 497, d/2 = 248,5
 *   7, 8 — 12 mm bottom raise + 10 mm top drop + 15 mm            → d = 485, d/2 = 242,5
 *
 * The raise is now 11,7 mm, not 12,0: the layer allocation separates the crossing bottom mats
 * from where each beam's bars sit in its own stirrup's bends (`seatsOf`, the corner seats), not
 * from its face, and the two seats differ by 0,29 mm. Less depth lost, so 7 and 8 fail at their
 * final geometry by a hair less (before: hash b12.0/t10.0/d15.0, utilization 1,031; after:
 * b11.7/t10.0/d15.0, 1,030), and still on the same check.
 *
 * Since the verifier takes the axial force acting with each moment (main's concrete in the
 * engine), the compression in 5 and 6 lifts their φMn and the search gives them 7Ø10 at 0,995
 * where they had 6Ø12. Three things follow, all measured on this run:
 *   - 5 and 6 now also fail their span FLEXURE at the final geometry (1,023): the 15 mm they lose
 *     is what the 0,995 had left. Their spacing limit is d/2 = 249 mm (Ø10 sits 1 mm deeper).
 *   - 7 and 8 rise over Ø10 crossing bars, 10,0 mm, not 11,7 over Ø12: d = 487, d/2 = 243,5 mm,
 *     250/243,5 = 1,027. They still fail on the spacing alone.
 *   - The repair of 5 and 6 closes the spacing AND changes their bottom steel (7Ø10 → 6Ø12),
 *     because flexure failed too; 7 and 8 are repaired by the spacing alone.
 */
const REPAIRED = [5, 6, 7, 8];
/** The two pairs, and the geometry each actually lost. */
const PAIRS = {
  noLayerMovement: { ids: [5, 6], hash: 'b0.0/t0.0/d15.0', sMaxCm: 24.9, util: 1.023, raise: 0 },
  layerMoved: { ids: [7, 8], hash: 'b10.0/t10.0/d15.0', sMaxCm: 24.4, util: 1.027, raise: 0.010 },
} as const;
const pairOf = (id: number) =>
  PAIRS.noLayerMovement.ids.includes(id as never) ? PAIRS.noLayerMovement : PAIRS.layerMoved;

describe('the four beams: the failure, the repair and the arithmetic behind both', () => {
  it('the spacing check fails on all four, alone on 7 and 8, with flexure on 5 and 6', () => {
    // This corrects a recorded diagnosis. The 1,031 was read as a lever-arm/flexure result
    // and it is not: every flexural check passes at the final geometry. What fails is the
    // MAXIMUM STIRRUP SPACING limit, which is proportional to d and therefore moves when
    // coordination takes depth away.
    const it1 = loop().iterations[0];
    expect(it1.failed).toEqual(REPAIRED);
    for (const fb of it1.feedback) {
      const pair = pairOf(fb.elementId);
      const fails = fb.failedChecks.filter((c) => c.status === 'fail');
      // With Ø8 stirrups (see the harness) every region of the four is detailed at 250 mm, so
      // all fail at both the supports and the span. (With Ø6, before §9.6.3.1 was checked, the
      // supports of 5 and 6 were already at 225 mm and only their span failed.)
      expect(fails.length).toBeGreaterThan(0);
      expect(fails.map((c) => c.category)).toContain('Shear Span (Vz) s,max');
      const spacing = fails.filter((c) => c.limiting === 'tieSpacing');
      expect(spacing.map((c) => c.category).sort()).toEqual(['Shear Span (Vz) s,max', 'Shear Support (Vz) s,max']);
      for (const c of spacing) {
        expect(c.required).toBeCloseTo(pair.sMaxCm, 1);   // cm
        expect(c.provided).toBeCloseTo(25.0, 1);          // cm
      }
      const others = fails.filter((c) => c.limiting !== 'tieSpacing');
      if (pair === PAIRS.layerMoved) expect(others).toEqual([]);
      else expect(others.map((c) => [c.category, c.limiting])).toEqual([['Bottom Span (My+)', 'flexure']]);
      expect(fb.finalUtilization).toBeCloseTo(pair.util, 3);
    }
  });

  it('charges exactly the depth each member actually lost, and no more', () => {
    // The two pairs are deliberately NOT collapsed. 5 and 6 lose only Table 26.6.2.1(a)'s
    // 15 mm construction tolerance — no joint-layer movement at all — and asserting a 12 mm
    // raise on them would be asserting a coordination that did not happen.
    for (const fb of loop().iterations[0].feedback) {
      const moved = PAIRS.layerMoved.ids.includes(fb.elementId as never);
      expect(fb.finalGeometry.bottomRaise).toBeCloseTo(moved ? PAIRS.layerMoved.raise : 0, 6);
      expect(fb.finalGeometry.topLower).toBeCloseTo(moved ? 0.010 : 0, 6);
      // The tolerance applies whether or not anything moved.
      expect(fb.finalGeometry.depthTolerance).toBeCloseTo(0.015, 6);
      // Measured on the finished bars, not recomputed from the allocation.
      expect(fb.finalGeometry.layerCentroids.length).toBeGreaterThan(0);
      expect([...fb.finalGeometry.layerCentroids])
        .toEqual([...fb.finalGeometry.layerCentroids].sort((a, b) => b - a));
    }
  });

  it('the arithmetic behind each failure, from the table', () => {
    // d/2 is row 1 of Table 9.7.6.2.2, whose 400 mm cap does not govern at this depth.
    // 5, 6 (7Ø10): 513 − 15      = 498 → 249 mm;   250/249   = 1,004 (flexure governs them: 1,023)
    // 7, 8:        512 − 10 − 15 = 487 → 243,5 mm; 250/243,5 = 1,027
    expect(250 / 249).toBeCloseTo(1.004, 3);
    expect(250 / 243.5).toBeCloseTo(1.027, 3);
    // The old rule permitted 300 mm in all four span regions. Both real limits are below it.
    for (const cm of [24.9, 24.4]) expect(cm * 10).toBeLessThan(300);
  });

  it('reports no reinforcement deficit, because the governing check is not an area', () => {
    // The optional field is absent on purpose. A maximum-spacing limit has no "missing
    // steel area", and inventing one would send an engineer to add bars that change nothing.
    for (const fb of loop().iterations[0].feedback) {
      expect(fb.requiredReinforcementDeficit).toBeUndefined();
    }
  });

  it('repairs all four by closing the stirrup spacing one grid step, and 5 and 6 by their bottom steel too', () => {
    // 250 → 225 mm on all four. 7 and 8 keep their longitudinal steel: their failure was never
    // flexural, so adding bars would have been the wrong repair. 5 and 6 failed flexure as well,
    // and take 6Ø12 for their 7Ø10.
    const before = harness().outcomes;
    for (const r of loop().iterations[0].repairs) {
      expect(r.kind).toBe('FINAL_GEOMETRY_VERIFIED');
      const prev = before.get(r.elementId)!.accepted!;
      // Every region ends up at 225 mm; the span moved on all four members (and, with Ø8,
      // the supports too, which the assertion above already covers).
      expect(r.accepted!.regions!.stirrupsSpan!.spacing).toBeCloseTo(0.225, 6);
      expect(r.accepted!.regions!.stirrupsSupport!.spacing).toBeCloseTo(0.225, 6);
      expect(prev.regions!.stirrupsSpan!.spacing).toBeCloseTo(0.250, 6);
      // The leg count is unchanged: a 300 mm web in row 1 has 242 mm between its two leg
      // centres against a 400 mm across-width limit, so no crosstie is required.
      expect(r.accepted!.regions!.stirrupsSpan!.legs).toBe(2);
      expect(r.accepted!.regions!.stirrupsSupport!.legs).toBe(2);
      // Same longitudinal arrangement, region for region, except 5 and 6's bottom.
      if (PAIRS.layerMoved.ids.includes(r.elementId as never)) {
        expect(r.accepted!.regions!.bottomSpanLayers).toEqual(prev.regions!.bottomSpanLayers);
      } else {
        expect(prev.regions!.bottomSpanLayers).toEqual([{ count: 7, diameter: 10, row: 0 }]);
        expect(r.accepted!.regions!.bottomSpanLayers).toEqual([{ count: 6, diameter: 12, row: 0 }]);
      }
      expect(r.accepted!.regions!.topStartLayers).toEqual(prev.regions!.topStartLayers);
      expect(r.accepted!.regions!.topEndLayers).toEqual(prev.regions!.topEndLayers);
    }
  });

  it('clears code compliance on all four, and the design target on two of them', () => {
    // Policy O5: prefer <= 0,95 when it costs no additional step. Code compliance (<= 1,00)
    // is the hard boundary that gates the outcome; 0,95 is a preference.
    //
    // 7 and 8 land at 0,883 and 5 and 6 at 0,910 — all four inside the target. Neither number
    // comes from the maximum-spacing rule: both are the member's SHEAR utilisation at its
    // support, at 225 mm after the repair (with Ø6 it was already there before; the numbers
    // are the same with Ø8, whose shear strength is not what governs either).
    //
    // 5 and 6 read 0,922 rather than the 0,993 recorded before Diego's PR #78 review
    // (e20707a9). That review made the shear check take axial force compression-positive, so a
    // member in compression is no longer under-credited on phi*Vn. The corrected value is the
    // more favourable one, which is why it moved down and why these members now clear the 0,95
    // preference too. Supporting coverage lives in
    // engine/design/__tests__/review-fixes.test.ts — 'shear capacity uses compression-positive
    // axial', beside the P-M bending-depth and opposite-sign-demand cases from the same review.
    //
    // 0,910 rather than 0,922 since shear follows CIRSOC 201-2025: Vc = [0,17·√f'c + Nu/(6·Ag)]
    // with Ag the gross area, where the 2005 expression read √f'c/6 and (1 + Nu/(14·b·d)).
    //
    // 0,893 rather than 0,910 since a beam's flexure takes the axial force acting with the moment
    // (refactor/concrete-in-engine, finding 17: 22.4 with 22.2, the axial force at the gross
    // centroid). These two members carry some compression at the governing station, which below
    // the balanced point raises φ·Mn; the governing utilisation came down accordingly.
    //
    // 0,886 and 0,851 since main's concrete in the engine: 7 and 8 rise 10,0 mm, not 11,7, and 5
    // and 6 are repaired with 6Ø12 (see PAIRS). All four now clear the 0,95 preference.
    for (const r of loop().iterations[0].repairs) {
      const expected = PAIRS.layerMoved.ids.includes(r.elementId as never) ? 0.886 : 0.851;
      expect(r.certificate!.worstUtilization).toBeCloseTo(expected, 3);
      // The hard code boundary, independent of the characterisation above.
      expect(r.certificate!.worstUtilization).toBeLessThanOrEqual(1.0);
    }
    for (const id of PAIRS.layerMoved.ids) {
      const r = loop().iterations[0].repairs.find((x) => x.elementId === id)!;
      expect(r.certificate!.worstUtilization).toBeLessThanOrEqual(0.95);
    }
  });

  it('re-coordinates the owning assembly, and has no adjacent member left to name', () => {
    const it1 = loop().iterations[0];
    expect(it1.changed).toEqual(REPAIRED);
    expect(it1.affectedAssemblies).toEqual(['level-3.20']);
    // 7 and 8 run north-south; 5 and 6 cross them at the same joints. The list names members
    // that must be RE-JUDGED against a repaired neighbour but were not themselves repaired.
    // All four are now repaired in the same iteration, so the list is empty — not because the
    // mechanism went dead, which the assertion below distinguishes.
    expect(it1.adjacentMembers).toEqual([]);
    expect(it1.changed).toEqual(expect.arrayContaining([5, 6]));
  });

  it('converges in one iteration and two coordination passes', () => {
    const l = loop();
    expect(l.outcome).toBe('FINAL_GEOMETRY_VERIFIED');
    expect(l.stats.iterations).toBe(1);
    expect(l.stats.detailingRuns).toBe(2);
    expect(l.unrepaired).toEqual([]);
  });
});

describe('the loop is reinforcement-only', () => {
  it('runs zero structural solves and never rebuilds a context', () => {
    const h = harness();
    const l = loop();
    expect(l.stats.structuralSolves).toBe(0);
    // The demands are inputs. If the loop had re-derived them, these would not be the same
    // objects — and a repaired member would be certified against forces nobody solved for.
    for (const [id, ctx] of h.contexts) {
      expect(l.result.reverification.some((r) => r.elementId === id)).toBe(true);
      expect(ctx.demands).toBe(h.contexts.get(id)!.demands);
    }
  });

  it('changes no section', () => {
    const h = harness();
    for (const [id, ctx] of h.contexts) {
      const after = h.contexts.get(id)!;
      expect(after.section.b).toBe(ctx.section.b);
      expect(after.section.h).toBe(ctx.section.h);
    }
    expect(loop().sectionAdvice).toEqual([]);
  });

  it('imports nothing from the solver', async () => {
    // A structural solve cannot appear here by accident if there is no way to reach one.
    const src = await import('node:fs').then((fs) => fs.readFileSync(
      new URL('../design-feedback-loop.ts', import.meta.url), 'utf8'));
    for (const forbidden of ['solver-3d', 'solver-js', 'wasm-solver', 'solver-service']) {
      expect(src, forbidden).not.toContain(forbidden);
    }
  });
});

describe('accounting is complete and honest', () => {
  // The search contracts. These are properties of the loop, not measurements of one fixture:
  // they hold whatever the corrected verifier decides the demands are. The operational counts
  // they replaced (candidatesConsidered 12, verifierCalls 7, memoHits >= 8,
  // perMember [4,0,1,0]) all moved when Diego's PR #78 review corrected the shear axial sign,
  // because member 5 then reaches the 0,95 design target at its SECOND arrangement instead of
  // its fourth and the loop stops early by design. See
  // docs/audits/pr17-review-correction-characterization.md for the trace and the proof that
  // nothing became unreachable.
  it('terminates cleanly: no truncation, no repeated state, no invalid transition', () => {
    const s = loop().stats;
    expect(s.truncated).toBe(false);
    expect(s.repeatedStates).toBe(0);
    expect(s.nonMonotonicSkipped).toBe(0);
  });

  it('every unique member is verified, and every duplicate is answered from the memo', () => {
    // 5/6 are one identical pair and 7/8 another, at DIFFERENT final geometries. The contract
    // is the SHAPE of the work, not its magnitude: the first of each pair does real verifier
    // work, the second does none at all. That is what memoisation means here, and it is what
    // a regression would break — the zeros are the point.
    const repairs = loop().iterations[0].repairs;
    const perMember = repairs.map((r) => r.stats.verifierCalls);
    expect(perMember).toHaveLength(4);
    const [firstOfPairA, secondOfPairA, firstOfPairB, secondOfPairB] = perMember;
    expect(firstOfPairA).toBeGreaterThan(0);
    expect(firstOfPairB).toBeGreaterThan(0);
    expect(secondOfPairA).toBe(0);
    expect(secondOfPairB).toBe(0);
    // The aggregate covers the per-member work and then some: the loop also verifies each
    // member's CURRENT arrangement at its final geometry before repairing it, and answers the
    // duplicate of each pair from the memo there too. So the aggregate is a superset of the
    // per-repair sum rather than equal to it — asserting equality would be asserting a
    // relationship the loop does not have.
    const s = loop().stats;
    const perMemberTotal = perMember.reduce((a, b) => a + b, 0);
    expect(perMemberTotal).toBeGreaterThan(0);
    expect(s.verifierCalls).toBeGreaterThanOrEqual(perMemberTotal);
    // Memo reuse is real, not decorative — on both paths.
    expect(s.memoHits).toBeGreaterThan(0);
    expect(repairs.some((r) => r.stats.memoHits > 0)).toBe(true);
  });

  it('stays within an evidence-backed enumeration ceiling', () => {
    // An upper bound, not an identity: the exact count is an implementation detail that moves
    // with the verifier, but unbounded growth would mean the feedback signal stopped steering
    // the generator. 12 is the pre-correction measurement, so the corrected search may not do
    // MORE work than the version it replaced.
    const s = loop().stats;
    expect(s.candidatesConsidered).toBeGreaterThan(0);
    expect(s.candidatesConsidered).toBeLessThanOrEqual(12);
  });

  it('the early stop is the design target, and later arrangements stay reachable', () => {
    // Why the counts fell. The loop breaks as soon as a passing candidate reaches the 0,95
    // design target (final-geometry-feedback.ts). That is a stopping condition on the
    // CONSUMER, not a limit on the generator: forced past it, the generator keeps producing
    // strictly better arrangements. This asserts both halves, so a future change that
    // genuinely truncated the envelope could not hide behind the early stop.
    const repairs = loop().iterations[0].repairs;
    for (const r of repairs) {
      expect(r.certificate!.worstUtilization).toBeLessThanOrEqual(DESIGN_TARGET_UTILIZATION);
    }
    const ctx = harness().contexts.get(5)!;
    const gen = createBeamCandidateGenerator(ctx);
    const hashes = new Set<string>();
    let feedback: CandidateFeedback | null = null;
    for (let i = 0; i < 8; i++) {
      const cand = gen.next(i === 0 ? null : feedback);
      if (!cand) break;
      const verdict = cirsoc201Adapter.verify(ctx, cand.reinforcement);
      hashes.add(rebarHash(cand.reinforcement));
      feedback = {
        verdict,
        worstUtilization: verdict.worstUtilization,
        limiting: cirsoc201Adapter.classifyFailure(verdict, ctx),
      };
    }
    // Far more than the loop consumes. Measured 12 distinct arrangements when pulled to
    // exhaustion; 4 is a floor that leaves headroom for legitimate envelope changes.
    expect(hashes.size).toBeGreaterThanOrEqual(4);
  });

  it('never pays twice for the same reinforcement at the same geometry', () => {
    // The memo key is (reinforcement, geometry). Both halves matter: the same steel at a
    // different geometry is a different question and must be re-verified.
    const g1 = finalGeometryHash({ bottomRaise: 0.012, topLower: 0.01, depthTolerance: 0.015 });
    const g2 = finalGeometryHash({ bottomRaise: 0.000, topLower: 0.01, depthTolerance: 0.015 });
    expect(g1).not.toBe(g2);
    expect(finalGeometryHash({ bottomRaise: 0.012, topLower: 0.01, depthTolerance: 0.015 }))
      .toBe(g1);
  });
});

describe('certificates describe the geometry that exists', () => {
  it('every repaired certificate names its OWN final geometry', () => {
    // Two distinct hashes across the four members. A single expected hash would have been a
    // test that passes because both pairs happen to be certified, not because either is
    // certified at the geometry it actually has.
    const seen = new Set<string>();
    for (const r of loop().iterations[0].repairs) {
      expect(r.certificate!.finalGeometryHash).toBe(pairOf(r.elementId).hash);
      expect(r.certificate!.rebarHash).toBe(rebarHash(r.accepted!));
      seen.add(r.certificate!.finalGeometryHash);
    }
    expect([...seen].sort()).toEqual(['b0.0/t0.0/d15.0', PAIRS.layerMoved.hash]);
  });

  it('the published outcome carries the final-geometry certificate alongside the nominal one', () => {
    for (const id of REPAIRED) {
      const o = loop().outcomes.get(id)!;
      expect(o.finalGeometryCertificate?.finalGeometryHash).toBe(pairOf(id).hash);
      // The hash in the outcome is the steel actually assigned — not the arrangement the
      // nominal run certified, which is the substitution the twelve-condition gate exists
      // to catch.
      expect(o.certificate!.rebarHash).toBe(rebarHash(o.accepted!));
      expect(o.certificate!.rebarHash)
        .not.toBe(harness().outcomes.get(id)!.certificate!.rebarHash);
    }
  });

  it('a repair result cannot claim a pass it does not have', () => {
    const good = loop().iterations[0].repairs[0];
    expect(() => assertRepairInvariants(good)).not.toThrow();
    expect(() => assertRepairInvariants({ ...good, accepted: undefined }))
      .toThrow(/without reinforcement/);
    expect(() => assertRepairInvariants({ ...good, certificate: undefined }))
      .toThrow(/without a certificate/);
    expect(() => assertRepairInvariants({
      ...good, certificate: { ...good.certificate!, finalGeometryHash: '' },
    })).toThrow(/which geometry/);
    expect(() => assertRepairInvariants({
      ...good, certificate: { ...good.certificate!, worstUtilization: 1.2 },
    })).toThrow(/utilization/);
    expect(() => assertRepairInvariants({ ...good, limiting: ['shear'] }))
      .toThrow(/reports limiting constraints/);
    // A truncated search may never be reported as an exhaustive one.
    expect(() => assertRepairInvariants({
      ...good, kind: 'CANDIDATE_ENVELOPE_EXHAUSTED',
      accepted: undefined, certificate: undefined,
      limiting: ['tieSpacing'], reasons: [{ key: 'x' }],
      stats: { ...good.stats, truncated: true },
    })).toThrow(/truncated search/);
  });

  it('refuses to run a repair on a context that carries no final geometry', () => {
    // Without this, a caller could route a NOMINAL search through the repair path and get a
    // certificate that says nothing about the built geometry.
    const h = harness();
    const ctx = h.contexts.get(7)!;
    const fb = loop().iterations[0].feedback[0];
    expect(() => selectCandidateUnderFinalGeometry(cirsoc201Adapter, ctx, fb))
      .toThrow(/requires a context carrying finalGeometry/);
  });
});

describe('locked reinforcement is a hard constraint', () => {
  it('is refused rather than replaced, and says why', () => {
    const h = harness();
    const l = runDesignFeedbackLoop({
      adapter: cirsoc201Adapter,
      contexts: h.contexts,
      outcomes: h.outcomes,
      detail: h.detail,
      lockedMembers: new Set([7, 8]),
    });
    expect(l.outcome).toBe('LOCKED_REINFORCEMENT_PREVENTS_REPAIR');
    expect(l.unrepaired.map((u) => u.elementId)).toEqual([7, 8]);
    for (const u of l.unrepaired) {
      expect(u.kind).toBe('LOCKED_REINFORCEMENT_PREVENTS_REPAIR');
      // 1,030, not the 1,027 of the free run: 5 and 6 are repaired to 6Ø12 here, so 7 and 8 rise
      // 11,7 mm over Ø12 crossing bars (d = 485,3, 250/242,6).
      expect(u.finalUtilization).toBeCloseTo(1.030, 3);
    }
    // The pinned steel is untouched and the honest verdict is preserved.
    for (const id of [7, 8]) {
      expect(rebarHash(l.outcomes.get(id)!.accepted!))
        .toBe(rebarHash(h.outcomes.get(id)!.accepted!));
    }
    // 5 and 6 are NOT locked, so they are still repaired: one engineer's pin does not stop
    // the rest of the floor from being corrected.
    expect(l.iterations[0].changed).toEqual([5, 6]);
    for (const a of l.result.assemblies) {
      expect(a.constructibility?.verdict).toBe('NOT_ESTABLISHED');
    }
    // Two passes and two iterations: iteration 1 repairs 5 and 6 and refuses 7 and 8, which
    // means the assembly must be re-coordinated; iteration 2 re-verifies at that NEW geometry,
    // finds the pinned members still failing, changes nothing and terminates. The second
    // iteration is not wasted work — without it the refusal would be a verdict about a
    // geometry that no longer exists.
    expect(l.stats.detailingRuns).toBe(2);
    expect(l.stats.iterations).toBe(2);
    expect(l.iterations[1].changed).toEqual([]);
    expect(l.iterations[1].failed).toEqual([7, 8]);
  });

  it('locking only member 7 still repairs 5, 6 and 8', () => {
    // Partial locking must not be all-or-nothing: the engineer pinned one bar, not the floor.
    const h = harness();
    const l = runDesignFeedbackLoop({
      adapter: cirsoc201Adapter,
      contexts: h.contexts,
      outcomes: h.outcomes,
      detail: h.detail,
      lockedMembers: new Set([7]),
    });
    expect(l.iterations[0].changed).toEqual([5, 6, 8]);
    expect(l.unrepaired.map((u) => u.elementId)).toEqual([7]);
    expect(l.outcome).toBe('LOCKED_REINFORCEMENT_PREVENTS_REPAIR');
  });
});

describe('bounds and termination', () => {
  it('an iteration budget of zero truncates instead of silently passing', () => {
    const h = harness();
    const l = runDesignFeedbackLoop({
      adapter: cirsoc201Adapter,
      contexts: h.contexts,
      outcomes: h.outcomes,
      detail: h.detail,
      maxIterations: 0,
    });
    expect(l.outcome).toBe('FEEDBACK_LOOP_TRUNCATED');
    expect(l.stats.truncated).toBe(true);
    expect(l.stats.detailingRuns).toBe(1);
    expect(l.unrepaired.map((u) => u.elementId)).toEqual(REPAIRED);
    for (const a of l.result.assemblies) {
      // Never a pass. Not established, unless the detailing records a prohibited overlap, which
      // makes the assembly CONFLICTED (see the defect below).
      const prohibited = a.conflicts.filter((c) => c.pairClass === 'prohibitedOverlap');
      expect(a.constructibility?.verdict).toBe(prohibited.length > 0 ? 'CONFLICTED' : 'NOT_ESTABLISHED');
    }
  });

  /*
   * A detailing defect the zero-budget run shows. Beam 6's 7Ø10 bottom does not fit in one row as
   * the detailing seats it, so its curtailed bars go to a second layer, one of them stacked over
   * the corner bar, and the §9.7.3.5(c) stirrups at the cut-off cross it by 4,25 mm (a prohibited
   * overlap, reported, never certified). The loop's repair removes it here (6Ø12), but the
   * placement is wrong on its own. Flips when the detailing keeps a curtailed bar clear of them.
   */
  it.fails('a curtailed bar in a second layer stays clear of the cut-off stirrups (beam 6, 7Ø10)', () => {
    const h = harness();
    const r = h.detail(h.outcomes);
    const crossing = r.assemblies.flatMap((a) => a.conflicts)
      .filter((c) => c.pairClass === 'prohibitedOverlap' && c.elementIds.includes(6));
    expect(crossing).toEqual([]);
  });

  it('a candidate budget of one truncates rather than claiming the envelope is exhausted', () => {
    // One candidate is the arrangement already known to fail, so nothing can be found — and
    // that is emphatically not the same statement as "no arrangement exists".
    const h = harness();
    const l = runDesignFeedbackLoop({
      adapter: cirsoc201Adapter,
      contexts: h.contexts,
      outcomes: h.outcomes,
      detail: h.detail,
      budget: { maxCandidates: 1, maxVerifierCalls: 1 },
    });
    expect(l.outcome).toBe('FEEDBACK_LOOP_TRUNCATED');
    for (const r of l.iterations[0].repairs) {
      expect(r.kind).toBe('FEEDBACK_LOOP_TRUNCATED');
      expect(r.stats.truncated).toBe(true);
      expect(r.stats.envelopeExhausted).toBe(false);
      expect(r.sectionAdvice).toBeUndefined();
    }
  });

  it('the iteration bound is a count, so the verdict cannot depend on the machine', async () => {
    expect(DEFAULT_MAX_ITERATIONS).toBe(8);
    expect(Number.isInteger(DEFAULT_MAX_ITERATIONS)).toBe(true);
    // No wall-clock anywhere in the loop or the selector.
    const fs = await import('node:fs');
    for (const f of ['../design-feedback-loop.ts', '../../design/final-geometry-feedback.ts']) {
      const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(src, f).not.toContain('Date.now');
      expect(src, f).not.toContain('performance.now');
    }
  });
});

describe('determinism', () => {
  it('two runs of the same input agree on every repair and every bar', () => {
    const h = harness();
    const run = () => runDesignFeedbackLoop({
      adapter: cirsoc201Adapter,
      contexts: h.contexts,
      outcomes: h.outcomes,
      detail: h.detail,
    });
    const shape = (l: DesignFeedbackLoopResult) => ({
      outcome: l.outcome,
      stats: l.stats,
      iterations: l.iterations.map((i) => ({
        failed: i.failed, changed: i.changed, hash: i.assignmentHash,
        affected: i.affectedAssemblies, adjacent: i.adjacentMembers,
        repairs: i.repairs.map((r) => `${r.elementId}:${r.kind}:${r.certificate?.rebarHash}`),
      })),
      bars: l.result.assemblies.flatMap((a) => a.bars
        .map((b) => `${b.id}|${b.layerId}|${b.cuttingLength.toFixed(6)}`)),
    });
    expect(shape(run())).toEqual(shape(run()));
  });

  it('assemblies owning no changed member come back byte-identical', () => {
    // The whole floor is re-coordinated on purpose — arc consistency propagates across
    // joints, so a scoped re-run would judge a neighbour against a cage that no longer
    // exists. What must hold is that re-coordination changes nothing it should not, and
    // that is observable on the output rather than argued about in a comment.
    const h = harness();
    const before = h.detail(h.outcomes);
    const l = loop();
    const changed = new Set(l.iterations.flatMap((i) => i.changed));
    const untouched = before.assemblies.filter((a) => !a.elementIds.some((e) => changed.has(e)));
    for (const a of untouched) {
      const after = l.result.assemblies.find((x) => x.id === a.id);
      expect(after, a.id).toBeDefined();
      expect(after!.bars.map((b) => `${b.id}|${b.cuttingLength.toFixed(6)}`))
        .toEqual(a.bars.map((b) => `${b.id}|${b.cuttingLength.toFixed(6)}`));
    }
  });
});

describe('the record is pure data', () => {
  it('carries no functions, and survives a JSON round trip unchanged', () => {
    // It has to be persistable, diffable and renderable in a report without a live run.
    const fb = loop().iterations[0].feedback[0];
    expect(JSON.parse(JSON.stringify(fb))).toEqual(fb);
    const walk = (v: unknown): void => {
      if (typeof v === 'function') throw new Error('feedback record contains a function');
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    expect(() => walk(fb)).not.toThrow();
  });

  it('names the rejected arrangement so the next iteration cannot retry it', () => {
    const h = harness();
    for (const fb of loop().iterations[0].feedback) {
      const prev = h.outcomes.get(fb.elementId)!.accepted!;
      expect(fb.previousCandidateHash).toBe(rebarHash(prev));
      expect(fb.rejectedCandidateHashes).toContain(fb.previousCandidateHash);
    }
  });

  it('structuredFailures reports warnings as well as failures, and never an ok check', () => {
    const h = harness();
    const ctx = h.contexts.get(7)!;
    const verdict = cirsoc201Adapter.verify(
      { ...ctx, finalGeometry: { bottomRaise: 0.012, topLower: 0.01, depthTolerance: 0.015 } } as never,
      h.outcomes.get(7)!.accepted!);
    const out = structuredFailures(verdict);
    expect(out.length).toBeGreaterThan(0);
    expect(out.map((c) => c.status as string)).not.toContain('ok');
    expect(out.some((c) => c.status === 'fail')).toBe(true);
    // Every entry keeps the verifier's own category string, because that is what the
    // candidate generator escalates on. A second vocabulary here could drift from it.
    for (const c of out) {
      expect(verdict.checks.some((k) => k.category === c.category)).toBe(true);
    }
  });

  it('builds from the FINAL-geometry verdict, and a nominal one is visibly different', () => {
    const h = harness();
    const ctx = h.contexts.get(7)!;
    const reinf = h.outcomes.get(7)!.accepted!;
    const geom = {
      bottomRaise: 0.012, topLower: 0.01, depthTolerance: 0.015, layerCentroids: [3.4, 3.0],
    };
    const atFinal = buildFinalGeometryFeedback({
      elementId: 7, previousCandidate: reinf, finalGeometry: geom,
      verdict: cirsoc201Adapter.verify({ ...ctx, finalGeometry: geom } as never, reinf),
    });
    const atNominal = buildFinalGeometryFeedback({
      elementId: 7, previousCandidate: reinf, finalGeometry: geom,
      verdict: cirsoc201Adapter.verify(ctx, reinf),
    });
    expect(atFinal.finalUtilization).toBeCloseTo(1.031, 3);
    expect(atNominal.finalUtilization).toBeCloseTo(0.932, 3);
    expect(atFinal.failedChecks.some((c) => c.status === 'fail')).toBe(true);
    expect(atNominal.failedChecks.some((c) => c.status === 'fail')).toBe(false);
  });
});

const issue2248 = process.env.RUN_KNOWN_WRONG === '2248' ? it : it.skip;
issue2248('known wrong result: #2248 a shared repair memo cannot certify a different member in axial tension', () => {
  const L = 6;
  const model = {
    nodes: new Map([[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: L, y: 0 }], [3, { id: 3, x: 0, y: 2 }], [4, { id: 4, x: L, y: 2 }]]),
    elements: new Map([1, 2].map(id => [id, { id, nodeI: 2 * id - 1, nodeJ: 2 * id, sectionId: 1, materialId: 1, type: 'frame' }])),
    sections: new Map([[1, { id: 1, name: '30x50', b: 0.3, h: 0.5 }]]),
    materials: new Map([[1, { id: 1, name: 'H-30', fy: 30 }]]),
    supports: new Map(),
  };
  const geometry = { bottomRaise: 0.01, topLower: 0, depthTolerance: 0, layerCentroids: [] };
  const context = (elementId: number, n: number) => {
    const stationTs = [0, 0.5, 1];
    const stations: ElementStationResult = { elementId, length: L, stationTs,
      comboResults: [{ comboId: 1, comboName: 'C1', stations: stationTs.map(t =>
        ({ t, x: t * L, n, my: 20, mz: 0, vy: 0, vz: 0, torsion: 0 })) }],
    };
    const ctx = buildMemberContext(elementId, model, {
      stations: new Map([[elementId, stations]]), demands: new Map([[elementId, extractGoverningDemands(stations)]]),
      concrete: { maxAggregateSizeMm: 20, shotcrete: false },
    })!;
    return { ...ctx, finalGeometry: geometry };
  };
  const previousCandidate = {
    bottom: { count: 2, diameter: 10 }, top: { count: 2, diameter: 10 },
    stirrups: { diameter: 8, legs: 2, spacing: 0.1 },
  };
  const feedback = (ctx: MemberContext) => buildFinalGeometryFeedback({
    elementId: ctx.elementId, previousCandidate, finalGeometry: geometry,
    verdict: cirsoc201Adapter.verify(ctx, previousCandidate),
  });
  const memo = new Map<string, ProvidedRebarResult>();
  const unloaded = context(1, 0);
  const tension = 400;
  const loaded = context(2, tension);
  const first = selectCandidateUnderFinalGeometry(cirsoc201Adapter, unloaded, feedback(unloaded), { memo });
  expect(first.kind).toBe('FINAL_GEOMETRY_VERIFIED');
  expect(cirsoc201Adapter.verify(loaded, first.accepted!).overallStatus).toBe('fail');
  const second = selectCandidateUnderFinalGeometry(cirsoc201Adapter, loaded, feedback(loaded), { memo });
  if (second.kind === 'FINAL_GEOMETRY_VERIFIED') {
    expect(['ok', 'warn']).toContain(cirsoc201Adapter.verify(loaded, second.accepted!).overallStatus);
  }
});
