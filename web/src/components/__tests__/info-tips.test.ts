/**
 * Explanations sit behind an info mark (`InfoTip`) beside what they explain; a paragraph under an
 * option is kept for a state, an instruction for the gesture under way, or a warning.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { placeTip } from '../../lib/utils/tip-placement';

const root = join(process.cwd(), 'src/components');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.svelte') ? [p] : [];
});
const pro = files(join(root, 'pro')).map((p) => ({ p: p.slice(root.length + 1), s: readFileSync(p, 'utf8') }));

/** Lines that report a state or guide the gesture under way, not what an option does. */
const STATE = new Set([
  'groups.none', 'view.none', 'fdn.noWall', 'groups.readOnly', 'building.levelsDefault', 'pro.shellCurvatureSelect',
  'spec.supports.oneForDetail', 'pro.shellOffsetWarn', 'spec.variable.framesOnly', 'combos.empty',
  'contour.line.noShell', 'report.qty.noDetailing', 'frameEd.pick', 'desk.pickMember', 'desk.frameUnique', 'desk.pickLevel',
  'colEd.pick', 'colEd.allChecks', 'fdnEd.none', 'joist.none', 'seisDes.noStoreys', 'seisDes.noFrame', 'slabEd.none',
  'wallEd.none', 'pro.po.stale', 'shear.noShape', 'rcSheets.noPhysical',
  'prestressed.unsolved', 'prestressed.bridgeOwned', 'bridge.rebar.none', 'bridge.results.running', 'bridge.results.none',
  'bridge.results.solvingModel', 'frameEd.pointHint', 'frameEd.shiftHint', 'seisDes.jointsHint', 'building.stairs.previewHint',
  'convert.labelsNote', 'designData.flange.selectHint', 'designData.noConcrete', 'steel.lb.none',
  'autoLoad.comboSourceProjectEmpty', 'plates.elementsNote', 'writeLoad.shell.inside',
]);
const isState = (k: string) => STATE.has(k) || /\.off$|empty|periodCapped|floorNearFault|floorLowZone|topHeavy|suction|^windProfile\.b/.test(k);

describe('explanations in PRO', () => {
  it('the inline help component and its setting are gone', () => {
    expect(existsSync(join(root, 'pro/Hint.svelte'))).toBe(false);
    expect(pro.filter(({ s }) => /<Hint\b/.test(s)).map(({ p }) => p)).toEqual([]);
  });

  it('no fixed explanation line is written under an option', () => {
    const loose = pro.flatMap(({ p, s }) => [...s.matchAll(/<p class="[a-z-]+-hint(?: [a-z-]+)*">\{t\('([^']+)'\)\}<\/p>/g)]
      .map((m) => m[1]!).filter((k) => !isState(k)).map((k) => `${p}: ${k}`));
    expect(loose).toEqual([]);
  });

  it('loads, combinations, analysis, specifications and the exports explain themselves behind the mark', () => {
    for (const f of ['pro/ProLoadsTab.svelte', 'pro/ProLoadCases.svelte', 'pro/ProCombinationsList.svelte', 'pro/ProAdvancedTab.svelte',
      'pro/ProReportDialog.svelte', 'pro/loads/UseZonesPanel.svelte', 'pro/loads/FinishPackages.svelte', 'pro/spec/SpecAnalysis.svelte']) {
      expect(pro.find((x) => x.p === f)?.s, f).toMatch(/<InfoTip /);
    }
  });
});

describe('where the tip opens', () => {
  const at = (left: number, top: number, w = 16, h = 16) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h }) as DOMRect;

  it('under the mark when it fits, centred on it', () => {
    const p = placeTip(at(200, 100), 200, 80, 1000, 800);
    expect(p).toMatchObject({ below: true, top: 122, left: 108 });
  });

  it('above it near the bottom of the screen', () => {
    const p = placeTip(at(200, 760), 200, 80, 1000, 800);
    expect(p.below).toBe(false);
    expect(p.top).toBe(674);
  });

  it('kept inside a phone screen at its edges, the arrow still on the mark', () => {
    const right = placeTip(at(360, 300), 280, 60, 390, 844);
    expect(right.left).toBe(390 - 280 - 8);
    expect(right.left + right.arrowLeft).toBeCloseTo(368, 6);
    const left = placeTip(at(2, 300), 280, 60, 390, 844);
    expect(left.left).toBe(8);
    expect(left.arrowLeft).toBe(10);
  });
});
