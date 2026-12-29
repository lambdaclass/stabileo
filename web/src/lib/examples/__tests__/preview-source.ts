import { getFixture } from '../../templates/fixture-index';
import { codeExampleText, type CodeExampleId } from '../../templates/examples';
import { codeToModel } from '../../model/code/format';
import type { PreviewSource } from '../preview-geometry';

type Raw = {
  nodes: PreviewSource['nodes'];
  elements: PreviewSource['elements'];
  supports: PreviewSource['supports'];
  quads?: { nodes: number[] }[];
  plates?: { nodes: number[] }[];
  surfaces?: number[][];
  footings?: PreviewSource['footings'];
};

type Group = { kind?: string; members?: { nodes?: number[] }; data?: { surface?: unknown } };

/** Slabs and walls drawn as physical members: their outline is the surface the analysis meshes. */
const physicalSurfaces = (groups: unknown): number[][] =>
  values<Group>(groups).filter((g) => g.kind === 'physicalMember' && !!g.data?.surface && (g.members?.nodes?.length ?? 0) >= 3).map((g) => g.members!.nodes!);

const values = <T>(v: unknown): T[] => (Array.isArray(v) ? v.map((e) => (Array.isArray(e) ? e[1] : e)) as T[] : []);

export async function sourceOf(id: string, code: boolean, text?: () => Promise<{ default: string }>): Promise<PreviewSource> {
  let raw: Raw;
  if (code) {
    const parsed = codeToModel(text ? (await text()).default : await codeExampleText(id as CodeExampleId));
    if (!parsed.snapshot) throw new Error(`${id} does not parse`);
    const s = parsed.snapshot as Record<string, unknown>;
    raw = { nodes: values(s.nodes), elements: values(s.elements), supports: values(s.supports), quads: values(s.quads), plates: values(s.plates), surfaces: physicalSurfaces(s.groups), footings: values(s.footings) };
  } else {
    const loader = getFixture(id);
    if (!loader) throw new Error(`${id} has no fixture`);
    const m = await loader();
    raw = (m.default ?? m) as Raw;
  }
  return {
    nodes: raw.nodes,
    elements: raw.elements,
    supports: raw.supports ?? [],
    shells: [...[...(raw.quads ?? []), ...(raw.plates ?? [])].map((q) => q.nodes), ...(raw.surfaces ?? [])],
    ...(raw.footings?.length ? { footings: values(raw.footings) } : {}),
  };
}

export { recipeSource } from '../recipe-preview';
