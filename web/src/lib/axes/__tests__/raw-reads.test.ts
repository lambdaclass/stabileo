/** What is shown of a coordinate, a component or a case's name goes through the axes chosen: a new raw read fails here. */
import { describe, expect, it } from 'vitest';
import { SOURCES } from './helpers/texts';
import allowed from './raw-reads-allowed.json';

const OUT = /^(research|admin)|e2e-hooks|\/(edu|research|tools|i18n|interop|mcp|templates|blog|landing|provenance|diagram-game|examples|wasm|three|canvas|data|section|ifc|flex|mohr|stress|interaction|excel-import)\/|^lib\/engine\/(steps|detailing)\//;
const COMMENT = /^\s*(\*|\/\/|\/\*)/;
const CONVERTED = /NameShown|NameIn\(|NameOf\(|combinationNames\(|caseNames\(|namedCases\(|namedCombinations\(|planValue|planShown|planTyped|planPoint|planRange|userVec|userRot|userComponent|modelVec|toUser|heightValue|heightText|userXY|coordShown|userCoords|planStrip|twoD\./;

const KINDS: Record<string, RegExp[]> = {
  name: [/(loadCases|combinations|activeCombinations\(\)|combos|\bcases)\b[^;\n]{0,220}?\??\.name\b/, /\b(?:lc|comp|combo|combination|loadCase)!?\??\.name\b/, /[cC]ases\w*\([^;\n]{0,220}?\??\.name\b/],
  coordinate: [
    /\{[^{}]*\b(?:fmt\w*|f|n1|n2|n3|num|show\w*|disp\w*|round|r\d|shown\w*|txt|toDisplay|len\w*|coord\w*|m2|cm|dec\w*|q)\([^(){}]*(?:\.(?:x|y|z)\b|\[[012]\]!?)[^{}]*\}/,
    /\.(?:x|y|z)(?: \?\? 0\)?)?\)?\.toFixed/, /\[[012]\]!?\)?\.toFixed/,
    /bind:value=\{[^}]*\.(?:x|y|z|x0|x1|y0|y1|x2|y2|dx|dy|dz)\b/, /value=\{[^}]*\.(?:x|y|z|dx|dy|dz)\b[^}]*\}/,
    /(?:lengthSaid|fmtAt|fmtQ|fmtCoord)\([^;]{0,40}?\b(?:z|zFrom|zTo|zBottom|zTop|zLo|zHi|elevation)\b/,
  ],
};

function rawReads(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [file, src] of SOURCES) {
    if (OUT.test(`/${file}`) || OUT.test(file)) continue;
    for (const line of src.split('\n')) {
      if (COMMENT.test(line) || CONVERTED.test(line)) continue;
      for (const [kind, res] of Object.entries(KINDS)) if (res.some((re) => re.test(line))) (out[kind] ??= {})[file] = (out[kind]![file] ?? 0) + 1;
    }
  }
  return out;
}

describe('what is shown in the axes chosen', () => {
  /**
   * The counts are reads that are no global axis: a station along a member, a drawing's own points, a key, a name
   * matched and not shown, what is typed in the user's axes and converted on writing. Converting one lowers its
   * count; a new one is converted with `axes/display`, `axes/plan-names` or `axes/case-names`.
   */
  it('no screen, sheet or report reads one raw', () => {
    const now = rawReads();
    const more = Object.entries(now).flatMap(([kind, files]) => Object.entries(files).filter(([f, n]) => n > ((allowed as Record<string, Record<string, number>>)[kind]?.[f] ?? 0)).map(([f, n]) => `${kind} ${f}: ${n}`));
    expect(more).toEqual([]);
  });

  it('the list has nothing left over', () => {
    const now = rawReads();
    const stale = Object.entries(allowed as Record<string, Record<string, number>>).flatMap(([kind, files]) => Object.entries(files).filter(([f, n]) => n > (now[kind]?.[f] ?? 0)).map(([f]) => `${kind} ${f}`));
    expect(stale).toEqual([]);
  });

  it('no screen or drawing writes an axis letter of its own beside a value', () => {
    const fixed = /(?:>|[\s·>])[XYZ] \{/;
    expect(fixed.test('<text class="lbl">X {meshText(m)} · Y {n}</text>')).toBe(true);
    const found = SOURCES.flatMap(([file, src]) => (!file.endsWith('.svelte') || OUT.test(`/${file}`) ? [] : src.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '').split('\n').filter((l) => fixed.test(l)).map((l) => `${file}: ${l.trim().slice(0, 90)}`)));
    expect(found).toEqual([]);
  });

  it('sees a raw read', () => {
    expect(KINDS.coordinate!.some((re) => re.test('<td>{fmtCoord(n.z)}</td>'))).toBe(true);
    expect(KINDS.coordinate!.some((re) => re.test('{lengthSaid(c.spec.zTo)}'))).toBe(true);
    expect(KINDS.name!.some((re) => re.test('modelStore.model.loadCases.find((c) => c.id === id)?.name'))).toBe(true);
    expect(KINDS.name!.some((re) => re.test("tp('svc.errorInCase', { n: lc.name, err })"))).toBe(true);
    expect(KINDS.name!.some((re) => re.test('loadCasesOutOfCombinations(m).filter((c) => !said.has(c.name))'))).toBe(true);
  });
});
