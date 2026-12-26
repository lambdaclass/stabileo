import { defaultBridgeSpec, fitStraightPlan, refitTendons, setDeckType, specIssues, totalLength, type BridgeCode, type BridgeSpec, type DeckType, type SupportSpec } from '../../bridge/spec';
import { generateBridge } from '../../bridge/generate';
import { t, tp } from '../../i18n';
import { AiActionError } from './limits';
import { isPlainObject } from './actions';
import { projectAids } from '../project-aids';

export const CREATE_BRIDGE_TOOL = 'create_bridge';

const DECKS: readonly DeckType[] = ['girders', 'slab', 'box'];
const CODES: readonly BridgeCode[] = ['cirsoc801', 'aashto', 'eurocode'];
const MAX_SPANS = 12;

const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

function num(v: unknown, name: string, fallback: number, min: number, max: number): number {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a number`);
  if ((v as number) < min || (v as number) > max) fail(`${name} must be between ${min} and ${max}`);
  return v as number;
}

/** The bridge the call asks for: the app's default bridge with its spans, deck, width, code and pier height. */
export function parseBridge(input: unknown, fallback: BridgeCode = projectAids().bridgeCode): BridgeSpec {
  const o = isPlainObject(input) ? input : {};
  const spans = o.spans_m;
  if (!Array.isArray(spans) || spans.length === 0 || spans.length > MAX_SPANS) fail(`spans_m must list 1 to ${MAX_SPANS} spans`);
  const lengths = (spans as unknown[]).map((l, i) => num(l, `spans_m[${i}]`, 0, 3, 250));
  const deck = o.deck ?? 'girders';
  if (typeof deck !== 'string' || !DECKS.includes(deck as DeckType)) fail(`deck must be one of ${DECKS.join(', ')}`);
  const code = o.code ?? fallback;
  if (typeof code !== 'string' || !CODES.includes(code as BridgeCode)) fail(`code must be one of ${CODES.join(', ')}`);
  const spec = defaultBridgeSpec();
  spec.code = code as BridgeCode;
  setDeckType(spec, deck as DeckType);
  spec.deck.width = num(o.width_m, 'width_m', spec.deck.width, 4, 40);
  const height = num(o.pier_height_m, 'pier_height_m', spec.supports[1]!.pier.height, 1, 60);
  const abutment = spec.supports[0]!, pier = spec.supports[1]!;
  const piers = lengths.slice(1).map((): SupportSpec => ({ ...structuredClone(pier), pier: { ...pier.pier, height } }));
  spec.spans = lengths;
  spec.supports = [structuredClone(abutment), ...piers, structuredClone({ ...abutment, bearing: lengths.length === 1 ? 'fixed' : abutment.bearing })];
  if (spec.deck.type === 'girders') {
    spec.deck.girderCount = Math.max(2, Math.round(spec.deck.width / 2.4));
    spec.deck.girderSpacing = Math.round((spec.deck.width / (spec.deck.girderCount - 1 + 0.8)) * 100) / 100;
  }
  fitStraightPlan(spec);
  const L = totalLength(spec);
  spec.alignment.profile = [{ s: 0, z: 0, curve: 0 }, { s: L, z: 0, curve: 0 }];
  refitTendons(spec);
  const issues = specIssues(spec);
  if (issues.length) fail(issues.map((i) => tp(`bridge.issue.${i.key}`, i.params ?? {})).join(' '));
  return spec;
}

export function bridgeSummary(spec: BridgeSpec): string {
  const plan = generateBridge(spec);
  return tp('ai.gen.bridgeSummary', {
    n: spec.spans.length, spans: spec.spans.join(' + '), deck: t(`bridge.deck.kind.${spec.deck.type}`), width: spec.deck.width,
    code: t(`bridge.code.${spec.code}`), members: plan.elements.length,
  });
}

export function bridgeToolDefinition(interpretation: Record<string, unknown>, fallback: BridgeCode = projectAids().bridgeCode) {
  return {
    name: CREATE_BRIDGE_TOOL,
    description: 'Build a road bridge in PRO with the app\'s bridge generator (Bridge mode): a straight concrete deck over the given spans on abutments and piers, with its design loads and checks by CIRSOC 801/802, AASHTO LRFD or the Eurocodes. girders: precast pretensioned girders under a cast slab (spans about 15 to 40 m); slab: a solid slab deck (short spans, up to about 20 m); box: a box girder (long spans). Everything else takes the app\'s defaults, which the person edits in Bridge mode. For a footbridge use create_footbridge. Replaces the model on the canvas',
    input_schema: {
      type: 'object',
      properties: {
        spans_m: { type: 'array', items: { type: 'number' }, description: 'Span lengths in order, m (3 to 250 each)' },
        deck: { type: 'string', enum: [...DECKS], description: 'Deck type. Default girders' },
        width_m: { type: 'number', description: 'Deck width out to out, m. Default 11' },
        pier_height_m: { type: 'number', description: 'Column height of every pier under its cap, m. Default 6' },
        code: { type: 'string', enum: [...CODES], description: `Design code. Default ${fallback}` },
        interpretation,
      },
      required: ['spans_m', 'interpretation'],
    },
  };
}
