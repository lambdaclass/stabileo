/**
 * How a member's section is made reaches its joint: a rolled section brings its root radius, as
 * its table gives it or as the standard of its family fixes it, into the shell model and the view,
 * and its web is only as deep as its flat between the fillets; a cold-formed one brings its bends,
 * which its design neglects where EN 1993-1-3 lets it; a study saved before radii were kept gets
 * them back from its profile's name.
 */
import { describe, expect, it } from 'vitest';
import { madeSection, profileSection, rootRadiusOf } from '../sections';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { readStudy, type JointStudy } from '../study';
import { connectedWall } from '../../connection/fe/layout-kit';
import { makeText, sectionOutline, sectionSvg } from '../report/describe';
import { analyzeJointFe } from '../../connection/fe/kernel';
import type { FeSection } from '../../connection/fe/types';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const study = (template: JointTemplate): JointStudy => ({ ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast', findLimit: false });
const tr = (key: string, params?: Record<string, string | number>) => `${key}${params ? JSON.stringify(params) : ''}`;
const fmt = (v: number, digits: number) => v.toFixed(digits);
const unmade = (s: FeSection): FeSection => { const c = { ...s }; delete c.make; delete c.r; delete c.bend; return c; };

describe('how a section is made', () => {
  it('gives a rolled profile its tabulated root radius, or the one its standard fixes, and a cold-formed tube its bends', () => {
    for (const [name, r] of [['IPE 300', 0.015], ['L 76.2x76.2x9.5', 0.009]] as const) {
      expect(profileSection(name)!.make).toBe('rolled');
      expect(profileSection(name)!.r, `${name}, as tabulated`).toBeCloseTo(r, 12);
    }
    expect(profileSection('UPN 120')!.r, 'UPN: r1 = tf (DIN 1026-1)').toBeCloseTo(0.009, 12);
    expect(profileSection('IPN 200')!.r, 'IPN: r1 = tw (DIN 1025-1)').toBeCloseTo(0.0075, 12);
    const tube = profileSection('SHS 100x100x4')!;
    expect(tube.make).toBe('coldFormed');
    expect(tube.bend, 'inside radius t, the outside one being 2t (IRAM-IAS U 500-218)').toBeCloseTo(0.004, 12);
    expect(rootRadiusOf(tube), 'a cold-formed section has bends, not root fillets').toBe(0);
  });

  it('reads a rolled web as deep as its flat between the fillets', () => {
    const ipe = profileSection('IPE 300')!;
    expect(connectedWall(ipe)!.clear).toBeCloseTo(0.3 - 2 * (0.0107 + 0.015), 9);
    expect(connectedWall(unmade(ipe))!.clear).toBeCloseTo(0.3 - 2 * 0.0107, 9);
  });

  it('says in the report what the model takes of it', () => {
    expect(makeText(profileSection('IPE 300'), tr, fmt)).toContain('jointStudy.make.rolled{"r":"15.0"}');
    expect(makeText(profileSection('SHS 100x100x4'), tr, fmt)).toMatch(/^jointStudy\.make\.coldFormed\{/);
    expect(makeText(unmade(profileSection('IPE 300')!), tr, fmt)).toBe('jointStudy.make.unknown');
  });

  it('is given back to a section saved without it, from its profile, when the sizes are the catalogue’s', () => {
    const old = unmade(profileSection('IPE 300')!);
    expect(madeSection(old, 'IPE 300')!.make).toBe('rolled');
    expect(madeSection(old, 'IPE 300')!.r).toBeCloseTo(0.015, 12);
    expect(madeSection({ ...old, h: 0.31 } as FeSection, 'IPE 300'), 'not when the section is another of that name').not.toHaveProperty('make');
    const saved = JSON.parse(JSON.stringify(study('beamColumn'))) as JointStudy;
    for (const m of saved.members) if (m.section) { delete m.section.make; delete m.section.r; }
    expect(readStudy(saved)!.members.every((m) => m.section?.make === 'rolled')).toBe(true);
  });
});

describe('the sketch of a section in the report', () => {
  const area = (pts: [number, number][]) => Math.abs(pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

  it('is the section in one piece, as rolled, to its tabulated area', () => {
    for (const [name, cm2] of [['IPE 300', 53.8], ['L 76.2x76.2x9.5', 13.64], ['L 50.8x50.8x7.9', 7.49]] as const) {
      const outline = sectionOutline(profileSection(name)!)!;
      expect(outline.inner).toBeUndefined();
      expect(area(outline.outer) / 100, `${name}, mm² to cm²`).toBeCloseTo(cm2, 0);
    }
    expect(sectionSvg(profileSection('L 76.2x76.2x9.5')!)).toContain('t 9.5 · r 9');
  });

  it('draws a cold-formed tube with its bends, and a section of unknown make square', () => {
    const tube = sectionOutline(profileSection('SHS 100x100x4')!)!;
    expect((area(tube.outer) - area(tube.inner!)) / 100).toBeCloseTo(14.95, 1);
    const square = sectionOutline(unmade(profileSection('IPE 300')!))!;
    expect(square.outer).toHaveLength(12);
  });
});

describe('a joint of rolled members', () => {
  it('lays each with its root radius, draws its fillets and analyses it, its holes clear of them', () => {
    const built = buildJoint(study('beamColumn'));
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    const column = built.input.members.find((m) => m.id === 'm1')!, beam = built.input.members.find((m) => m.id === 'm3')!;
    expect(column.rootRadius).toBeCloseTo(0.018, 12);
    expect(beam.rootRadius).toBeCloseTo(0.015, 12);
    const fillets = built.geometry.fillets ?? [];
    expect(new Set(fillets.map((f) => f.member))).toEqual(new Set(built.input.members.map((m) => m.id)));
    for (const f of fillets) expect(f.radius).toBeGreaterThan(0);
    const result = analyzeJointFe(built.input).cases[0]!;
    expect(result.analysis.stop).toBe('completed');
    const roots = result.checks.filter((c) => c.kind === 'boltRoot');
    expect(roots.length, 'the bolts through the column flange are read against its fillets').toBeGreaterThan(0);
    for (const c of roots) expect(c.ratio, `${c.part} clear of the root`).toBeLessThanOrEqual(1);
  }, 300_000);
});
