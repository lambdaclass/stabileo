import type { GeneratedModel } from '../../engine/generators/emit';
import type { Topology } from '../../engine/generators/truss-topology';
import type { FootbridgeParams } from '../../engine/generators/footbridge';
import { catalogueSection } from './chord-ties';

type Json = GeneratedModel['json'];

/** The struts across a through truss's top chords when no profile is asked for: they are its portals' beams. */
export const OVERHEAD_STRUT_PROFILE = 'IPE 140';

/**
 * A footbridge's end posts and its struts across the chords as sections of their own. An end post
 * takes a whole truss end's reaction and, over a through truss's deck, the portal's bending: it is
 * a rolled I like the chords, not the angle of the inner posts. A strut is not sized with the
 * crosses it holds.
 */
export function footbridgeSections(json: Json, t: Topology, p: FootbridgeParams, chordProfile: string): Json {
  const at = new Map(json.nodes.map((n) => [n.id, n]));
  let nextId = Math.max(0, ...json.sections.map((s) => s.id)) + 1;
  const endPost = nextId++, strut = nextId++;
  const bracing = json.elements.find((_, k) => t.members[k]?.role === 'bracing')?.sectionId;
  const sections = [...json.sections, catalogueSection(endPost, chordProfile)];
  if (p.deck === 'bottom') sections.push(catalogueSection(strut, OVERHEAD_STRUT_PROFILE));
  else if (bracing !== undefined) sections.push({ ...json.sections.find((s) => s.id === bracing)!, id: strut });
  const elements = json.elements.map((e, k) => {
    const role = t.members[k]?.role;
    const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!;
    const vertical = Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
    if (role === 'post' && vertical && (a.x < 1e-6 || a.x > p.spanM - 1e-6)) return { ...e, sectionId: endPost };
    const across = Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6;
    if (role === 'bracing' && across) return { ...e, sectionId: strut };
    return e;
  });
  return { ...json, sections: sections.filter((s) => elements.some((e) => e.sectionId === s.id)), elements };
}
