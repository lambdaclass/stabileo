import { isTxt, type Block, type Cell, type StepDoc, type Txt } from '../engine/steps/doc';
import type { Sketch } from '../engine/steps/sketch';
import { planeSigns, type AxesFrame } from './frame';
import { planeMirrored } from './plane-input';

/** Global components in the documents' TeX: R_x, u_{z,B}, F_X, Δu_x, R_{\mathrm{A}z}, F^{(k)}_z, Γ_z, a support's A_x, and the plane's reaction moment M_y. */
const COMPONENT = String.raw`(?<![A-Za-z\\])(?:[RuFPm]|[A-Z]|\\Delta u|\\Gamma)(?:\^\{[^{}]*\})?_\{?(?:\\mathrm\{[^{}]*\}|ef,)?[xzXZ](?![A-Za-z])|(?<![A-Za-z\\])M_\{?y(?![A-Za-z])`;
/** Global coordinates: those of a joint, x_{\mathrm{A}}, and a distance to it, (x − x_O). */
const PLACE = String.raw`(?<![A-Za-z\\])(?<at>[xz])(?= - \k<at>_(?:\{\\mathrm|O)|_(?:\{\\mathrm|O))`;
/** A lone letter beside no other of its script; a small one only after its sign, in a component or in a coordinate, since «z» and «A(z)» are words in Polish and Hungarian. */
const WORDS = String.raw`(?<!\p{Script=Latin})(?:[XZ]|[RFu][xz])(?!\p{Script=Latin})|(?<=[+−-])[xz](?![\p{Script=Latin}'′])|(?<!\p{Script=Latin})[xz](?=[₀_]| − [xz][₀_])|(?<=\()x(?=, z\))|(?<=\(x, )z(?=\))`;
const TEX_GLOBAL = new RegExp(`${COMPONENT}|${PLACE}`, 'g');
const TEXT_GLOBAL = new RegExp(`${COMPONENT}|${WORDS}`, 'gu');
const LABEL_GLOBAL = /(?<![A-Za-z])[A-Z][xz](?= =)/g;
const COORDINATE_HEAD = /^[xz](?=\\ \[)/;

function letters(f: AxesFrame): (l: string) => string {
  const p = planeSigns(f);
  return (l) => {
    const name = { x: p.h, y: p.n, z: p.v }[l.toLowerCase() as 'x' | 'y' | 'z'];
    return l === l.toUpperCase() ? name : name.toLowerCase();
  };
}

const lettersOf = (f: AxesFrame, re: RegExp, s: string): string => {
  if (f.identity) return s;
  const to = letters(f);
  return s.replace(re, (m) => m.slice(0, -1) + to(m.at(-1)!));
};

export const stepTexIn = (f: AxesFrame, tex: string): string => lettersOf(f, TEX_GLOBAL, tex);

/** A sentence of the documents, written for a model in the user's coordinates: its letters change and its signs stay. */
export const stepTextIn = (f: AxesFrame, text: string): string => lettersOf(f, TEXT_GLOBAL, text);

const labelIn = (f: AxesFrame, s: string): string => lettersOf(f, LABEL_GLOBAL, stepTexIn(f, s));

/** What a sentence is filled with: a component's symbol («R_z at node A») is converted, a joint's name is not. */
function wordsIn(f: AxesFrame, x: Txt): Txt {
  return x.params ? { ...x, params: Object.fromEntries(Object.entries(x.params).map(([k, v]) => [k, typeof v === 'string' ? stepTexIn(f, v) : v])) } : x;
}
const saidIn = <T extends Txt | undefined>(f: AxesFrame, x: T): T => (x ? (wordsIn(f, x) as T) : x);

const DRAWN_TEXT = new Set(['label', 'text', 'xLabel', 'yLabel']);
/** Every text drawn in a figure or a chart. */
function drawnIn<T>(f: AxesFrame, x: T): T {
  if (Array.isArray(x)) return x.map((v) => drawnIn(f, v)) as T;
  if (isTxt(x)) return wordsIn(f, x) as T;
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' ? (DRAWN_TEXT.has(k) ? labelIn(f, v) : v) : drawnIn(f, v)])) as T;
}
const sketchIn = (f: AxesFrame, s: Sketch, mirror: [number, number] | null): Sketch => (mirror ? { ...drawnIn(f, s), mirror } : drawnIn(f, s));

function cellIn(f: AxesFrame, c: Cell, places: boolean): Cell {
  if (typeof c === 'number') return c;
  if (typeof c === 'string') return stepTexIn(f, c);
  if (isTxt(c)) return wordsIn(f, c);
  return { ...c, tex: places ? lettersOf(f, COORDINATE_HEAD, stepTexIn(f, c.tex)) : stepTexIn(f, c.tex) };
}
/** A table with a column of heights gives both coordinates of a point; without it, its x is a distance along a member. */
const givesPlaces = (head: Cell[]) => head.some((c) => typeof c === 'object' && !isTxt(c) && c.tex.startsWith('z\\ ['));

function blockIn(f: AxesFrame, b: Block, mirror: [number, number] | null): Block {
  switch (b.kind) {
    case 'p': case 'note': return { ...b, text: wordsIn(f, b.text) };
    case 'eq': return { ...b, tex: stepTexIn(f, b.tex), note: saidIn(f, b.note) };
    case 'calc': return { ...b, label: saidIn(f, b.label), formula: stepTexIn(f, b.formula), subst: b.subst && stepTexIn(f, b.subst), result: stepTexIn(f, b.result), check: b.check && stepTexIn(f, b.check) };
    case 'table': {
      const places = givesPlaces(b.head);
      return { ...b, caption: saidIn(f, b.caption), head: b.head.map((c) => cellIn(f, c, places)), rows: b.rows.map((r) => r.map((c) => cellIn(f, c, false))) };
    }
    case 'matrix': return { ...b, caption: saidIn(f, b.caption), name: stepTexIn(f, b.name), rowLabels: b.rowLabels?.map((l) => stepTexIn(f, l)), colLabels: b.colLabels?.map((l) => stepTexIn(f, l)) };
    case 'fig': return { ...b, caption: saidIn(f, b.caption), sketch: sketchIn(f, b.sketch, mirror) };
    case 'plot': return { ...b, caption: saidIn(f, b.caption), plot: drawnIn(f, b.plot) };
    case 'sub': return { ...b, title: typeof b.title === 'string' ? stepTexIn(f, b.title) : wordsIn(f, b.title), blocks: b.blocks.map((x) => blockIn(f, x, mirror)) };
    case 'compare': return { ...b, caption: saidIn(f, b.caption), rows: b.rows.map((r) => ({ ...r, label: stepTexIn(f, r.label) })) };
  }
}

/** A document built on the plane model in the user's coordinates (`planeInputIn`), its global components named as the user's and its figures drawn as the viewport draws the structure. Its sentences are converted by key, in `t`. */
export function stepDocIn(doc: StepDoc, f: AxesFrame): StepDoc {
  if (f.identity) return doc;
  const p = planeSigns(f);
  const mirror: [number, number] | null = planeMirrored(f) ? [p.sx, p.sz] : null;
  return {
    ...doc,
    title: wordsIn(f, doc.title),
    ...(doc.subtitle ? { subtitle: wordsIn(f, doc.subtitle) } : {}),
    intro: doc.intro.map((b) => blockIn(f, b, mirror)),
    steps: doc.steps.map((s) => ({ ...s, title: wordsIn(f, s.title), blocks: s.blocks.map((b) => blockIn(f, b, mirror)) })),
  };
}
