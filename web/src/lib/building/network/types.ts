/** What a system carries. Every one is the same network: points joined by runs. */
export const SERVICES = ['cold', 'hot', 'gas', 'fire', 'waste', 'vent', 'rain', 'power', 'data', 'supply', 'return', 'exhaust'] as const;
export type Service = (typeof SERVICES)[number];
export type Trade = 'pipe' | 'duct' | 'cable';
export const TRADE: Record<Service, Trade> = { cold: 'pipe', hot: 'pipe', gas: 'pipe', fire: 'pipe', waste: 'pipe', vent: 'pipe', rain: 'pipe', power: 'cable', data: 'cable', supply: 'duct', return: 'duct', exhaust: 'duct' };
/** What runs down by its own weight, so that drawing it gives it a fall. */
export const FALLS: ReadonlySet<Service> = new Set(['waste', 'rain']);

/** Outer size, m: round, or width and height. */
export type Section = { d: number } | { w: number; h: number };
export interface System { id: string; name: string; service: Service; size: Section; /** Metres down per metre along. */ fall?: number; /** Metres of insulation all round. */ insulation?: number; hidden?: true }
/** A point of the network, `h` metres over its level, so that a storey made higher takes it along. */
export interface Joint { id: string; levelId: string; x: number; y: number; h: number }
export interface Run { id: string; systemId: string; a: string; b: string; size?: Section }
export interface NetworkData { systems: System[]; joints: Joint[]; runs: Run[]; /** What a pass leaves free round what goes through it, m. */ clearance?: number; /** Passes at least this wide are opened in the mesh of slabs and walls, m. */ openFrom?: number; opened?: OpenedPass[] }
/** An opening made in a slab, by its outline in plan, or in a wall, for what runs through it. */
export interface OpenedPass { id: string; other: string; outline?: Array<{ x: number; y: number }>; opening?: { offset: number; width: number; sill: number; height: number } }

export const CLEARANCE = 0.025;
export const OPEN_FROM = 0.3;
export const emptyNetwork = (): NetworkData => ({ systems: [], joints: [], runs: [] });
export const sizeOf = (r: Run, s: System): Section => r.size ?? s.size;
export const isRound = (s: Section): s is { d: number } => 'd' in s;
/** Width and height over everything, with what is added all round. */
export const extentOf = (s: Section, more = 0): { w: number; h: number } => (isRound(s) ? { w: s.d + 2 * more, h: s.d + 2 * more } : { w: s.w + 2 * more, h: s.h + 2 * more });
export const sameSection = (a: Section, b: Section): boolean => isRound(a) === isRound(b) && Math.abs(extentOf(a).w - extentOf(b).w) < 1e-6 && Math.abs(extentOf(a).h - extentOf(b).h) < 1e-6;
