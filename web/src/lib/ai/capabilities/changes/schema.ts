import { loadTypesOf } from './apply-loads';
import { entitiesOf, type Entity, MAX_CHANGES, VERBS, verbsOf } from './apply';
import { CRANE_DOC } from './crane';
import { MATERIAL_INPUT_DOC } from './define-material';
import { SECTION_INPUT_DOC } from './define-section';
import { COMBINATION, fieldDoc, FOOTING, GROUP, LINKS, LOAD_CASE, LOADS, MATERIAL, MEMBER, NODE, PROJECT, SHELL, SOIL, SPRING_LINK, SUPPORT, supportTypesOf } from './fields';
import { PARTS } from './select';
import { TAPER_DOC } from './taper';

const DOCS: Readonly<Record<Entity, (space: boolean) => string>> = {
  node: () => `${fieldDoc(NODE)}. set also takes move: [dx, dy, dz], m, and stretch: {axis, from: [a, b], to: [c, d]}, which turns the length a-b along that axis into c-d, with what is inside in proportion and what is beyond moved with it (a span from 20 to 24 m: where: {}, stretch: {axis: "x", from: [0, 20], to: [0, 24]}). A new node must be joined by something in the same edit; a member given by its points needs no node added first`,
  member: (space) => `${fieldDoc(MEMBER)}. add takes from and to, each a point [x, y${space ? ', z' : ''}] in metres or a node id, and section: an end within 5 cm of a node is that node, one on an existing member cuts it there and is joined to it, any other is a new node; without material it takes the one its section calls for (concrete for a concrete section, steel for a profile). A section or a material is a name or id in the model, a catalogue name, or its whole definition as in what: "section" and "material", written there and then. set changes every member where picks. replace puts one member in the place of each group of joined members where picks, along the line the rest of the structure holds on to, and carries their supports and loads to it: the way to turn latticed columns into solid ones (where: {part: "column"}, data: {section, material}), and roof trusses into solid-web beams (where: {part: "truss"}, data: {section}, or {taper} or {stepped} for one that varies: the beam takes the line of the chord that carries the roof, and the columns are taken up to it). add, set and replace also take ${TAPER_DOC}. Rafters are changed with set (where: {part: "rafter"})`,
  section: () => `${SECTION_INPUT_DOC}. set redefines it for every member that has it`,
  material: () => `${MATERIAL_INPUT_DOC}. Also ${fieldDoc(MATERIAL)}`,
  support: (space) => `on the nodes where picks, or node; types here: ${supportTypesOf(space).join(', ')}. ${fieldDoc(SUPPORT)}. A node has one support: a new one takes the place of the one there`,
  load: (space) => `on the nodes, members or shells where picks, or node, member or shell; type and its fields: ${loadTypesOf(space).map((type) => `${type} {${fieldDoc(LOADS[type])}}`).join('; ')}. Without case it goes in the first one`,
  load_case: () => `${fieldDoc(LOAD_CASE)}. A new one with loads enters the model's combinations by the code that wrote them, so add combinations only for particular ones they ask for. Removing one removes its loads and its factors`,
  combination: () => fieldDoc(COMBINATION),
  shell: (space) => (space ? `a slab, wall or plate of 3 or 4 nodes: ${fieldDoc(SHELL)}; a node may be a point` : 'only in 3D models'),
  link: () => Object.values(LINKS).map((k) => k.doc).join('; '),
  spring_link: () => SPRING_LINK.doc,
  footing: () => `under the nodes where picks, or node; sizes in metres: ${fieldDoc(FOOTING)}`,
  soil: () => `the ground footings bear on; the first one is the project's: ${fieldDoc(SOIL)}`,
  group: () => `${fieldDoc(GROUP)}; where picks what it holds`,
  crane: () => CRANE_DOC,
  project: () => `settings of the project: ${fieldDoc(PROJECT)}`,
};

const range = (axis: string) => ({ type: 'array', items: { type: 'number' }, description: `[min, max] of ${axis}, m` });
const ids = { type: 'array', items: { type: 'integer' } };

export function editModelSchema(space: boolean, interpretation: Record<string, unknown>): Record<string, unknown> {
  const what = entitiesOf(space);
  return {
    type: 'object',
    properties: {
      changes: {
        type: 'array',
        description: `The changes, applied in order, up to ${MAX_CHANGES}; a later one sees what the earlier ones did. A null in data takes an optional field away. What stood on something removed goes with it, and so do the nodes only it held. Fields of data (* must be given) by what:\n${what.map((e) => `- ${e} (${verbsOf(e).join(', ')}): ${DOCS[e](space)}`).join('\n')}`,
        items: {
          type: 'object',
          properties: {
            do: { type: 'string', enum: [...VERBS] },
            what: { type: 'string', enum: what },
            where: {
              type: 'object',
              description: 'Which ones: every criterion given must hold; {} is all of them',
              properties: {
                ids, name: { type: 'string' },
                section: { type: 'string', description: 'A section\'s name or id' }, material: { type: 'string' }, group: { type: 'string' },
                case: { type: 'string', description: 'Of loads: their load case' }, type: { type: 'string', description: 'The type of a member, support, load, load case or link' },
                part: { type: 'string', enum: [...PARTS], description: 'column: members that are columns, whole, with the chords and the lacing of latticed ones and without the posts of trusses. truss: every member of the roof trusses. rafter: the sloped solid-web beams of the roof' },
                orientation: { type: 'string', enum: ['vertical', 'horizontal', 'inclined'] },
                x: range('x'), y: range('y'), ...(space ? { z: range('z') } : {}),
                supported: { type: 'boolean', description: 'Of nodes: with a support, or without' }, unused: { type: 'boolean', description: 'Of sections and materials: the ones nothing is made of' },
                members: { ...ids, description: 'Of nodes and loads: those on these members' }, nodes: { ...ids, description: 'Of members, supports, loads and links: those on these nodes' },
              },
            },
            data: { type: 'object', description: 'The fields to write; not for remove' },
          },
          required: ['do', 'what'],
        },
      },
      interpretation,
    },
    required: ['changes', 'interpretation'],
  };
}
