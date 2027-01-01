/** What a slab's group says by id or by place, in its copy: the area loads that make up its weight (`slab-systems.ts`) and its zones. */
type Data = Record<string, unknown>;
type Pt = [number, number];
type Surface = { zones?: Array<{ outline: Pt[] }> };

export const isSlabData = (data: Data): boolean => data.kind === 'slab';

/** The area loads on a slab's drop panels, which are over zones of their own and not over the slab. */
export const slabOwnLoads = (data: Data): number[] => (isSlabData(data) && Array.isArray(data.dropLoads) ? data.dropLoads as number[] : []);

/** A slab's data for its copy: its weight loads under the ids `load` gives, none where it gives none, and its zones where `place` takes them. */
export function slabDataCopied(data: Data, load: (id: number) => number | undefined, place: (p: Pt) => Pt = (p) => p): Data {
  const out: Data = { ...data };
  for (const key of ['ribs', 'precast']) {
    const { loadId, ...system } = (data[key] ?? {}) as { loadId?: number };
    if (loadId === undefined) continue;
    const id = load(loadId);
    out[key] = { ...system, ...(id !== undefined ? { loadId: id } : {}) };
  }
  if (Array.isArray(data.dropLoads)) out.dropLoads = (data.dropLoads as number[]).map(load).filter((id) => id !== undefined);
  const balance = data.ribBalance as { loadId: number; q: number } | undefined, id = balance && load(balance.loadId);
  if (balance) out.ribBalance = id !== undefined ? { ...balance, loadId: id } : undefined;
  const surface = data.surface as Surface | undefined;
  if (surface?.zones) out.surface = { ...surface, zones: surface.zones.map((z) => ({ ...z, outline: z.outline.map(place) })) };
  return out;
}
