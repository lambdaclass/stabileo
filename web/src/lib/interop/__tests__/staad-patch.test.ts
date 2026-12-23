import { describe, it, expect } from 'vitest';
import { readStaad } from '../staad/read';
import { patchStaadSections } from '../staad/patch';
import { catalogueProfile, catalogueSection, rectangleSection } from '../sections';
import type { ExchangeModel } from '../exchange';

const FILE = `STAAD SPACE
* a frame with design commands the patch must keep
UNIT FEET KIP
JOINT COORDINATES
1 0 0 0; 2 0 13.1234 0; 3 19.685 13.1234 0; 4 19.685 0 0
5 39.37 13.1234 0; 6 39.37 0 0
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3; 4 3 5; 5 6 5
UNIT METER KN
MEMBER PROPERTY EUROPEAN
1 3 5 TABLE ST HE300B
2 4 TABLE ST IPE300
* end of properties
CONSTANTS
MATERIAL STEEL ALL
SUPPORTS
1 4 6 FIXED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 4 UNI GY -10
PERFORM ANALYSIS
PARAMETER 1
CODE EN 1993-1-1:2005
FYLD 355000 ALL
CHECK CODE ALL
FINISH
`;

const sectionOf = (x: ExchangeModel, member: string) => x.sections.find((s) => s.id === x.members.find((m) => m.id === member)!.section)!;
const strip = (x: ExchangeModel) => ({ ...x, sections: [], members: x.members.map((m) => ({ ...m, section: '' })), source: undefined });

describe('a changed section written into the .std the engineer has', () => {
  const before = readStaad(FILE).model;
  const ipe360 = catalogueSection('ipe360', catalogueProfile('IPE360')!);
  const rect = rectangleSection('r', 0.3, 0.5);
  const out = patchStaadSections(FILE, new Map([[2, ipe360], [5, rect]]));
  const after = readStaad(out.text).model;

  it('gives those members the new sections', () => {
    expect(sectionOf(after, '2').catalogue).toBe('IPE 360');
    expect(sectionOf(after, '5').a).toBeCloseTo(0.15, 9);
    expect(sectionOf(after, '5').iy).toBeCloseTo((0.3 * 0.5 ** 3) / 12, 9);
  });

  it('keeps every other member section as it was', () => {
    for (const id of ['1', '3', '4']) expect(sectionOf(after, id).catalogue).toBe(sectionOf(before, id).catalogue);
  });

  it('changes nothing else in the model', () => {
    expect(strip(after)).toEqual(strip(before));
  });

  it('keeps the design commands, the comments around, and the unit that follows', () => {
    for (const line of ['CODE EN 1993-1-1:2005', 'CHECK CODE ALL', '* end of properties', '* a frame with design commands the patch must keep']) expect(out.text).toContain(line);
    expect(out.text).toContain('1 3 TABLE ST HE300B');
    expect(out.text).toContain('4 TABLE ST IPE300');
    expect(out.text).toMatch(/MEMBER PROPERTY EUROPEAN\n2 TABLE ST IPE360\nUNIT METER KN\nMEMBER PROPERTY\n5 PRIS AX 0\.15 /);
    expect(out.findings).toEqual([]);
  });

  it('keeps Windows line ends', () => {
    expect(patchStaadSections(FILE.replace(/\n/g, '\r\n'), new Map([[2, ipe360]])).text.split('\r\n').length).toBeGreaterThan(20);
  });

  it('says so when a member had no property to take out', () => {
    expect(patchStaadSections(FILE, new Map([[9, ipe360]])).findings.map((f) => f.code)).toEqual(['staadPatch.notAssigned']);
  });
});
