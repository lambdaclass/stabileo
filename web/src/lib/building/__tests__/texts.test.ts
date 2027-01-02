import { SERVICES } from '../network/types';
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OFFERED_LOCALES } from '../../i18n/offered';
import { REBAR_ITEMS } from '../works/types';
import { LISTINGS } from '../works/listings';
import { FACADES } from '../views';
import { VERDICTS } from '../permit/review';
import { PURPOSES } from '../permit/types';
import { JOINT_KINDS, JOINT_STATES, JOINT_WHYS } from '../steel/types';
import { STATES } from '../works/state';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const modules = import.meta.glob<{ default: Record<string, string> }>('../i18n/*.ts', { eager: true });
const texts = Object.fromEntries(Object.entries(modules).map(([k, m]) => [/([a-z]+)\.ts$/.exec(k)![1]!, m.default]));
const en = texts.en!;
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return f === '__tests__' || f === 'i18n' ? [] : statSync(p).isDirectory() ? sources(p) : /\.(ts|svelte)$/.test(f) ? [readFileSync(p, 'utf8')] : []; });
}
const code = [...sources(join(ROOT, 'components/building')), ...sources(join(ROOT, 'lib/building'))].join('\n');

/** Languages still read in English inside the two modes, which are off in production. */
const PENDING = new Set<string>();

describe('the texts of the building modes', () => {
  it('every text the screens ask for by name exists in English', () => {
    const asked = [...code.matchAll(/[`'"]((?:bim|works)\.[A-Za-z0-9_.]*[A-Za-z0-9])[`'"]/g)].map((m) => m[1]!);
    expect(asked.length).toBeGreaterThan(200);
    expect([...new Set(asked)].filter((k) => !(k in en))).toEqual([]);
  });
  it('every family the screens ask for by a value has all its values', () => {
    const family = (prefix: string, values: readonly string[]) => values.map((v) => `${prefix}.${v}`).filter((k) => !(k in en));
    expect([
      ...family('bim.kind', ['wall', 'column', 'beam', 'brace', 'slab', 'stair', 'ramp', 'footing', 'floor', 'ceiling', 'roof', 'room', 'door', 'window']),
      ...['tool', 'hint'].flatMap((p) => family(`bim.${p}`, ['select', 'wall', 'door', 'window', 'room', 'floor', 'roof', 'column', 'beam', 'slab', 'separator', 'section', 'measure', 'stair', 'dimension', 'run'])),
      ...family('bim.refused', ['short', 'repeated', 'outside', 'overlap', 'tooHigh', 'noType', 'openSpace', 'taken', 'shape', 'material', 'level', 'size', 'opening', 'place', 'notHere', 'onWall', 'typed', 'noDeadCase', 'stairTop', 'stairHole', 'noSystem']), ...family('bim.facade', FACADES), ...family('bim.picture', ['unreadable', 'tooBig', 'scale.1', 'scale.2', 'scale.3', 'move.1', 'move.2']), ...family('bim.example', ['living', 'kitchen', 'toilet', 'laundry', 'bedroom', 'bathroom', 'hall']), ...family('bim.sheet', ['plan', 'section', 'facade', 'table']), ...family('bim.view', ['plan', 'section', 'space', 'tables', 'sheets', 'types', 'permit']),
      ...family('bim.service', SERVICES), ...family('bim.net.tab', ['systems', 'clash', 'pass']), ...family('bim.net.met', ['clash', 'pass']), ...family('bim.net.fault', ['flat', 'sag']), ...family('bim.net.pass', ['fails', 'steel', 'notSolved', 'noCheck', 'otherCode', 'small', 'open', 'ribbed', 'wallSmall', 'wallOpen']), ...family('bim.net.fitting', ['reducer', 'elbow', 'tee', 'wye', 'cross', 'manifold']),
      ...family('bim.steel.kind', JOINT_KINDS), ...family('bim.steel.state', JOINT_STATES), ...family('bim.steel.why', JOINT_WHYS), ...family('bim.steel.colours', ['part', 'state']), ...family('bim.steel.tab', ['pending', 'all']),
      ...family('bim.space.tool', ['select', 'cut', 'measure', 'walk']), ...family('bim.space.act', ['alone', 'grow', 'hide', 'all']), ...family('bim.space.cut', ['level', 'long', 'cross']), ...family('bim.space.hint', ['cut', 'measure', 'measure2', 'walk', 'walkKeys', 'walkTouch']),
      ...family('bim.purpose', PURPOSES), ...family('bim.permit.tab', ['lot', 'rooms', 'review']), ...family('bim.permit.verdict', VERDICTS), ...family('bim.permit.subject', ['project', 'basement', 'balcony', 'court', 'dwelling']), ...family('bim.permit.field', ['datum', 'door.width', 'door.height']), ...family('bim.permit', ['least', 'most']),
      ...family('bim.unread', ['bearing', 'shape', 'noShape', 'level', 'opening']), ...family('bim.left', ['noWeight', 'noSupport']), ...family('bim.weighOn', ['beam', 'slab', 'both', 'ground']),
      ...family('works.state', STATES), ...family('works.rebar', REBAR_ITEMS), ...family('works.item', ['tickets', 'sector', 'fresh', 'temperature', 'samples', 'represents', 'results', 'steel']),
      ...family('works.refused', ['by', 'elements', 'date', 'future', 'fc', 'volume', 'ticket', 'text', 'order', 'strength', 'notFound', 'reason', 'faulty', 'beforePour', 'unknownConcrete', 'dayTaken', 'crew', 'period', 'later']),
      ...family('works.sample', ['waiting', 'due', 'late', 'void', 'low', 'ok', 'measured']), ...family('works.test', ['size', 'few', 'spread', 'early', 'unjudged', 'low', 'ok']), ...family('works.lot', ['early', 'meets', 'fails', 'unjudged']), ...family('works.why', ['unread', 'lots', 'range']),
      ...['kind', 'kindTip'].flatMap((p) => family(`works.${p}`, ['query', 'order', 'request'])), ...['kinds', 'recordN'].flatMap((p) => family(`works.${p}`, ['pour', 'rebar', 'query', 'order', 'request', 'progress', 'day', 'measure'])),
      ...family('works.list', LISTINGS), ...family('works.view', ['board', 'sheets', 'marks', 'schedule', 'plan', 'space', 'measures', 'records']), ...family('works.markKind', ['fix', 'missing', 'safety', 'ask', 'progress']), ...family('works.markState', ['open', 'fixed', 'closed', 'void']), ...family('works.markFilter', ['late', 'all']), ...['', 'Tip'].flatMap((x) => ['pin', 'cloud', 'pencil'].map((k) => `works.markTool.${k}${x}`)).filter((k) => !(k in en)), ...family('works.look', ['plan', 'element', 'removed', 'short']), ...family('works.align', ['page', 'building']), ...family('works.plansRefused', ['title', 'date', 'label', 'twice', 'taken', 'notKept']), ...family('works.panel', ['plans', 'planName', 'report']), ...family('works.report', ['marks', 'progress']), ...family('works.file', ['log', 'dossier', 'schedule', 'measure']), ...family('works.plan.state', ['waiting', 'running', 'done', 'late']), ...family('works.plan.refused', ['text', 'date', 'days']), ...family('works.measure.hold', ['low', 'void', 'blocked', 'other']), ...family('works.day', ['work', 'equipment', 'incidents']),
      ...['', '.short'].flatMap((x) => family(`works.watch${x}`, ['over', 'under', 'noSteel', 'lateSteel'])),
      ...['mode', 'modeTip'].flatMap((p) => family(`works.${p}`, ['mode1', 'mode2', 'own'])), ...family('works.panel', ['pour', 'rebar', 'progress', 'issue', 'test', 'criterion', 'day', 'phase', 'assign', 'agree']), ...family('works.change', ['changed', 'removed']),
    ]).toEqual([]);
  });
  it.each(OFFERED_LOCALES.filter((l) => l !== 'en' && !PENDING.has(l)))('%s has every text, with the same blanks to fill', (locale) => {
    const own = texts[locale] ?? {};
    expect(Object.keys(en).filter((k) => !own[k]?.trim())).toEqual([]);
    expect(Object.keys(own).filter((k) => !(k in en))).toEqual([]);
    expect(Object.keys(en).filter((k) => holes(en[k]!).join() !== holes(own[k]!).join())).toEqual([]);
  });
});
