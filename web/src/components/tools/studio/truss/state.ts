import { CODES, type CodeId } from '../kit/catalog';
import { flag, number, oneOf, whole, type Codec, type Schema } from '../kit/query';
import { SHAPES, shapeGeometry, type Chord, type Geometry, type Group, type ShapeId } from './shapes';

export type TubeForm = 'round' | 'square';
/** Nodes as fractions of span and height, so that the sliders still scale a truss drawn by hand. */
export type Drawn = { nodes: { x: number; z: number; chord: Chord }[]; bars: Geometry['bars']; supports: Geometry['supports'] };

export type TrussState = {
  shape: ShapeId; span: number; height: number; panels: number;
  deck: Chord; dead: number; live: number;
  hang: number; hangAt: number;
  code: CodeId; form: TubeForm; auto: boolean;
  top: string; bottom: string; web: string;
  drawn: Drawn | null;
};

export const LIMITS = {
  span: [2, 60, 0.5], height: [0.2, 15, 0.05], panels: [2, 20, 2],
  dead: [0, 20, 0.1], live: [0, 40, 0.1], hang: [0, 500, 1],
} as const satisfies Record<string, readonly [number, number, number]>;

export const MAX_NODES = 60;
export const MAX_BARS = 160;

/** Permanent and live load on the truss, kN per metre of span, for trusses about 5 m apart. */
export const USES = {
  lightRoof: { dead: 1, live: 1.5, deck: 'top' },
  tileRoof: { dead: 3.5, live: 2.5, deck: 'top' },
  floor: { dead: 7.5, live: 10, deck: 'top' },
  footbridge: { dead: 1.5, live: 5, deck: 'bottom' },
} as const satisfies Record<string, { dead: number; live: number; deck: Chord }>;
export type UseId = keyof typeof USES;

export function defaultState(code: CodeId): TrussState {
  return {
    shape: 'pratt', span: 12, height: 1.5, panels: 8, deck: 'top', dead: 1, live: 1.5, hang: 0, hangAt: 0.5,
    code, form: 'round', auto: true, top: '', bottom: '', web: '', drawn: null,
  };
}

const GROUP_CODE: Record<Group, string> = { top: 't', bottom: 'b', web: 'w' };
const groupOf = (c: string): Group | undefined => (Object.keys(GROUP_CODE) as Group[]).find(g => GROUP_CODE[g] === c);

const drawnCodec: Codec<Drawn | null> = {
  read: raw => {
    const [nodesText, barsText, supportsText, ...rest] = raw.split(';');
    if (!nodesText || !barsText || !supportsText || rest.length) return undefined;
    const nodes = nodesText.split(',').map(t => /^([tb])(-?[\d.]+)_(-?[\d.]+)$/.exec(t)).map(m => m && { x: Number(m[2]), z: Number(m[3]), chord: (m[1] === 't' ? 'top' : 'bottom') as Chord });
    const bars = barsText.split(',').map(t => /^(\d+)([tbw])(\d+)$/.exec(t)).map(m => m && { a: Number(m[1]), b: Number(m[3]), group: groupOf(m[2])! });
    const supports = supportsText.split(',').map(t => /^(\d+)([pr])$/.exec(t)).map(m => m && { node: Number(m[1]), type: (m[2] === 'p' ? 'pinned' : 'rollerX') as 'pinned' | 'rollerX' });
    if (nodes.length < 3 || nodes.length > MAX_NODES || bars.length < 1 || bars.length > MAX_BARS || supports.length > 8) return undefined;
    if (nodes.some(n => !n || !(Math.abs(n.x) <= 3) || !(Math.abs(n.z) <= 5))) return undefined;
    const has = (k: number) => k < nodes.length;
    const pairs = new Set(bars.map(b => b && [b.a, b.b].sort((p, q) => p - q).join('-')));
    if (pairs.size !== bars.length || bars.some(b => !b || b.a === b.b || !has(b.a) || !has(b.b))) return undefined;
    if (new Set(supports.map(s => s?.node)).size !== supports.length || supports.some(s => !s || !has(s.node))) return undefined;
    return { nodes, bars, supports } as Drawn;
  },
  write: d => d === null ? '' : [
    d.nodes.map(n => `${n.chord === 'top' ? 't' : 'b'}${Number(n.x.toFixed(5))}_${Number(n.z.toFixed(5))}`).join(','),
    d.bars.map(b => `${b.a}${GROUP_CODE[b.group]}${b.b}`).join(','),
    d.supports.map(s => `${s.node}${s.type === 'pinned' ? 'p' : 'r'}`).join(','),
  ].join(';'),
};

const name: Codec<string> = { read: raw => (/^[\w .,/-]{0,40}$/.test(raw) ? raw : undefined), write: v => v };

export const SCHEMA: Schema<TrussState> = {
  shape: oneOf(SHAPES), span: number(LIMITS.span[0], LIMITS.span[1]), height: number(LIMITS.height[0], LIMITS.height[1]),
  panels: { read: raw => { const v = whole(LIMITS.panels[0], LIMITS.panels[1]).read(raw); return v === undefined ? undefined : 2 * Math.round(v / 2); }, write: String },
  deck: oneOf(['top', 'bottom'] as const), dead: number(LIMITS.dead[0], LIMITS.dead[1]), live: number(LIMITS.live[0], LIMITS.live[1]),
  hang: number(LIMITS.hang[0], LIMITS.hang[1]), hangAt: number(0, 1),
  code: oneOf(CODES), form: oneOf(['round', 'square'] as const), auto: flag, top: name, bottom: name, web: name, drawn: drawnCodec,
};

export function geometryOf(s: Pick<TrussState, 'shape' | 'span' | 'height' | 'panels' | 'drawn'>): Geometry {
  if (!s.drawn) return shapeGeometry(s.shape, s.span, s.height, s.panels);
  return { ...s.drawn, nodes: s.drawn.nodes.map(n => ({ ...n, x: n.x * s.span, z: n.z * s.height })) };
}

export function drawnFrom(g: Geometry, span: number, height: number): Drawn {
  return { nodes: g.nodes.map(n => ({ ...n, x: n.x / span, z: n.z / height })), bars: g.bars.map(b => ({ ...b })), supports: g.supports.map(s => ({ ...s })) };
}
