import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { uiStore } from '../../store';
import { NEVER_BY_HAND, buildSystemPrompt } from '../capabilities/build-model';
import { toolDefinitions } from '../capabilities/registry';

const ROOT = join(__dirname, '..');
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
  f.isDirectory() ? (f.name === '__tests__' || f.name === 'bench' ? [] : sources(join(dir, f.name))) : /(?<!\.d)\.ts$/.test(f.name) ? [join(dir, f.name)] : []);

/** Ways of handing back to the person what the assistant is there to do. */
const HANDED_BACK = /section editor|(tell|ask|have|let|invite) the (user|person) to (define|create|add|draw|select|change|pick|choose|run|open|press|click|make|move|delete|remove)|the (user|person) (must|should|has to|needs to) (define|create|add|draw|select|change|run|open)|the (user|person) can (check|verify|define|create|open|run|select|change|calculate|solve)|define it in the app/i;

describe('the assistant never hands its work back', () => {
  it('no text it is given tells it to', () => {
    const found = sources(ROOT).flatMap((file) => readFileSync(file, 'utf8').replace(NEVER_BY_HAND, '').split('\n')
      .flatMap((line, k) => (HANDED_BACK.test(line) ? [`${file.slice(ROOT.length + 1)}:${k + 1} ${line.trim().slice(0, 160)}`] : [])));
    expect(found).toEqual([]);
  });

  it.each([['2d', false], ['3d', false], ['3d', true]] as const)('is told so in %s (PRO: %s), and given the tool to do it', (mode, pro) => {
    uiStore.analysisMode = pro ? 'pro' : mode;
    expect(buildSystemPrompt('es', mode, undefined, undefined, undefined, pro)).toContain(NEVER_BY_HAND);
    const edit = toolDefinitions(mode, true, pro).find((t) => t.name === 'edit_model')!;
    const text = JSON.stringify(edit.input_schema);
    for (const word of ['concrete-rect', 'parts', 'properties', 'grade', 'load_case', 'combination', 'group']) expect(text).toContain(word);
  });
});
