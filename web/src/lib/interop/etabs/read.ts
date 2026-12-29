import { Findings, type ExchangeReport } from '../report';
import type { ExchangeModel } from '../exchange';
import { assembleCsi } from '../csi/assemble';
import type { CsiRow, CsiTables } from '../csi/tables';
import { csiUnits, type CsiUnits } from '../csi/units';

interface Word { text: string; quoted: boolean }

/** One line's words: bare or in double quotes (a doubled quote standing for one), a quote ending a word even with no space after it. */
export function e2kWords(line: string): Word[] {
  const out: Word[] = [];
  let k = 0;
  const n = line.length;
  while (k < n) {
    if (/\s/.test(line[k]!)) { k++; continue; }
    if (line[k] === '"') {
      let v = '';
      k++;
      while (k < n) {
        if (line[k] === '"') {
          if (line[k + 1] === '"') { v += '"'; k += 2; continue; }
          k++;
          break;
        }
        v += line[k++];
      }
      out.push({ text: v, quoted: true });
      continue;
    }
    const s = k;
    while (k < n && !/\s/.test(line[k]!) && line[k] !== '"') k++;
    out.push({ text: line.slice(s, k), quoted: false });
  }
  return out;
}

/** `KEY value` pairs from word `from` on, keys upper case; a key twice keeps the first. */
function pairs(w: Word[], from: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (let k = from; k + 1 < w.length; k += 2) {
    const key = w[k]!.text.toUpperCase();
    if (!(key in out)) out[key] = w[k + 1]!.text;
  }
  return out;
}

const n = (v: string | undefined) => {
  if (v === undefined) return undefined;
  const x = Number(v.replace(',', '.'));
  return Number.isFinite(x) ? x : undefined;
};

const SAP_DIR = (d: string) => {
  const u = d.toUpperCase().replace(/\s+/g, '');
  const base = u.replace(/PROJ(ECTED)?$/, '');
  const name = base === 'GRAV' || base === 'GRAVITY' ? 'Gravity' : base;
  return u !== base ? `${name} Projected` : name;
};

const RELEASE_ALL = ['M2I', 'M3I', 'M2J', 'M3J'];

export interface E2kRead {
  tables: CsiTables;
  units: CsiUnits;
  pdelta: boolean;
  findings: Findings;
}

/**
 * An ETABS `.e2k` as SAP2000's tables. Objects are placed by story: a point is plan X and Y and
 * how far below its story it sits; a beam lies on the story it is assigned to, a column or
 * brace runs from its first point on the story `n` below up to its second on the assigned one,
 * each vertex of an area `n` stories below. Each placed object is `label@story`. A floor keeps its
 * slab, marked `Floor=Yes`; one of deck or membrane only carries its loads to the beams.
 */
export function e2kTables(text: string): E2kRead {
  const f = new Findings();
  const t: CsiTables = new Map();
  const add = (table: string, row: CsiRow) => { const rs = t.get(table) ?? []; rs.push(row); t.set(table, rs); };
  let units: CsiUnits | null = null;
  let pdelta = false;
  const stories: Array<{ name: string; height?: number; elev?: number }> = [];
  const points = new Map<string, { x: number; y: number; dz: number }>();
  const lines = new Map<string, { type: string; p1: string; p2: string; span: number }>();
  const areas = new Map<string, { type: string; pts: string[]; spans: number[] }>();
  const materials = new Map<string, Record<string, string>>();
  const sections = new Map<string, Record<string, string>>();
  const shellProps = new Map<string, Record<string, string>>();
  const springs = new Map<string, Record<string, string>>();
  type Assign = { name: string; story: string; p: Record<string, string> };
  const lineAssigns = new Map<string, Assign>(), areaAssigns = new Map<string, Assign>(), pointAssigns = new Map<string, Assign>();
  const assign = (to: Map<string, Assign>, w: Word[]) => {
    if (!w[1] || !w[2]) return;
    const key = `${w[1].text}@${w[2].text}`;
    const prev = to.get(key);
    to.set(key, { name: w[1].text, story: w[2].text, p: { ...pairs(w, 3), ...prev?.p } });
  };
  const loadsLater: Array<{ kind: string; w: Word[] }> = [];
  const notRead = new Map<string, number>();
  const diaphragmKinds = new Map<string, string>();
  let semirigid = false;
  const massRows: CsiRow[] = [];

  const text2 = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (let li = 0; li < text2.length; li++) {
    const raw = text2[li]!.trim();
    if (!raw || raw.startsWith('$')) continue;
    const w = e2kWords(raw);
    const head = w[0]!.text.toUpperCase();
    const at = li + 1;
    switch (head) {
      case 'UNITS': units = csiUnits(w[1]?.text ?? '', w[2]?.text ?? '', w[3]?.text ?? 'C'); break;
      case 'STORY': {
        const p = pairs(w, 2);
        stories.push({ name: w[1]?.text ?? '', ...(n(p.HEIGHT) !== undefined ? { height: n(p.HEIGHT) } : {}), ...(n(p.ELEV) !== undefined ? { elev: n(p.ELEV) } : {}) });
        break;
      }
      case 'POINT': {
        const x = n(w[2]?.text), y = n(w[3]?.text);
        if (w[1] && x !== undefined && y !== undefined) points.set(w[1].text, { x, y, dz: n(w[4]?.text) ?? 0 });
        else f.skipped('etabs.lineNotRead', undefined, `${at}`, raw);
        break;
      }
      case 'LINE':
        if (w.length >= 5) lines.set(w[1]!.text, { type: w[2]!.text.toUpperCase(), p1: w[3]!.text, p2: w[4]!.text, span: n(w[5]?.text) ?? 0 });
        break;
      case 'AREA': {
        const count = n(w[3]?.text) ?? 0;
        if (!w[1] || count < 3 || w.length < 4 + count) { f.skipped('etabs.lineNotRead', undefined, `${at}`, raw); break; }
        const pts = w.slice(4, 4 + count).map((x) => x.text);
        const spans = w.slice(4 + count, 4 + 2 * count).map((x) => n(x.text) ?? 0);
        areas.set(w[1].text, { type: w[2]!.text.toUpperCase(), pts, spans });
        break;
      }
      case 'MATERIAL': if (w[1]) materials.set(w[1].text, { ...pairs(w, 2), ...materials.get(w[1].text) }); break;
      case 'FRAMESECTION': if (w[1]) sections.set(w[1].text, { ...pairs(w, 2), ...sections.get(w[1].text) }); break;
      case 'SHELLPROP': if (w[1]) shellProps.set(w[1].text, { ...pairs(w, 2), ...shellProps.get(w[1].text) }); break;
      case 'POINTSPRING': if (w[1]) springs.set(w[1].text, { ...pairs(w, 2), ...springs.get(w[1].text) }); break;
      case 'LINEASSIGN': assign(lineAssigns, w); break;
      case 'AREAASSIGN': assign(areaAssigns, w); break;
      case 'POINTASSIGN': assign(pointAssigns, w); break;
      case 'LOADPATTERN': {
        const p = pairs(w, 2);
        if (w[1]) add('LOAD PATTERN DEFINITIONS', { LoadPat: w[1].text, DesignType: p.TYPE ?? 'Other', SelfWtMult: p.SELFWEIGHT ?? '0' });
        break;
      }
      case 'LOADCASE': {
        if (!w[1]) break;
        const p = pairs(w, 2);
        if (p.TYPE !== undefined) {
          const type = /^linear static$/i.test(p.TYPE) ? 'LinStatic' : /^nonlinear static$/i.test(p.TYPE) ? 'NonStatic' : p.TYPE;
          add('LOAD CASE DEFINITIONS', { Case: w[1].text, Type: type });
        } else if (p.LOADPAT !== undefined) add('CASE - STATIC 1 - LOAD ASSIGNMENTS', { Case: w[1].text, LoadType: 'Load pattern', LoadName: p.LOADPAT, LoadSF: p.SF ?? '1' });
        break;
      }
      case 'COMBO': {
        if (!w[1]) break;
        const p = pairs(w, 2);
        if (p.TYPE !== undefined) add('COMBINATION DEFINITIONS', { ComboName: w[1].text, ComboType: p.TYPE });
        else if (p.LOADCASE !== undefined) add('COMBINATION DEFINITIONS', { ComboName: w[1].text, CaseType: 'Linear Static', CaseName: p.LOADCASE, ScaleFactor: p.SF ?? '1' });
        else if (p.LOADCOMBO !== undefined) add('COMBINATION DEFINITIONS', { ComboName: w[1].text, CaseType: 'Response Combo', CaseName: p.LOADCOMBO, ScaleFactor: p.SF ?? '1' });
        break;
      }
      case 'POINTLOAD': case 'LINELOAD': case 'AREALOAD': loadsLater.push({ kind: head, w }); break;
      case 'DIAPHRAGM': if (w[1]) diaphragmKinds.set(w[1].text, (pairs(w, 2).TYPE ?? 'RIGID').toUpperCase()); break;
      case 'MASSSOURCE': {
        const p = pairs(w, 2);
        if (w[1]) massRows.push({ MassSource: w[1].text, Elements: p.INCLUDEELEMENTS ?? 'Yes', Masses: p.INCLUDEADDEDMASS ?? 'No', Loads: p.INCLUDELOADS ?? 'No', IsDefault: p.ISDEFAULT ?? 'No', ...(p.INCLUDEVERTICALMASS !== undefined ? { Vertical: p.INCLUDEVERTICALMASS } : {}) });
        break;
      }
      case 'MASSSOURCELOAD':
        if (w[1] && w[2]) massRows.push({ MassSource: w[1].text, LoadPat: w[2].text, Multiplier: w[3]?.text ?? '1' });
        break;
      case 'PDELTA': { const p = pairs(w, 1); if (p.METHOD && !/^none$/i.test(p.METHOD)) pdelta = true; break; }
      case 'LINK': case 'LINKPROP': case 'LINKASSIGN': case 'TENDON': case 'TENDONASSIGN': case 'HINGE': case 'HINGEASSIGN': case 'LINESPRING': case 'AREASPRING':
        notRead.set(head, (notRead.get(head) ?? 0) + 1);
        break;
      default: break;
    }
  }
  if (!units) throw new Error('not an ETABS text file: it gives no units');
  for (const [what, count] of notRead) f.on('skipped', 'etabs.notRead', 'row', what, { what, count });

  const elev = new Map<string, number>();
  const index = new Map(stories.map((s, k) => [s.name, k]));
  let z = 0;
  for (let k = stories.length - 1; k >= 0; k--) {
    const s = stories[k]!;
    z = s.elev !== undefined ? s.elev : k === stories.length - 1 ? 0 : z + (s.height ?? 0);
    elev.set(s.name, z);
  }
  const below = (story: string, span: number): string | undefined => {
    const k = index.get(story);
    return k === undefined ? undefined : stories[k + span]?.name;
  };
  const joints = new Set<string>();
  const joint = (point: string, story: string | undefined): string | null => {
    if (story === undefined) return null;
    const p = points.get(point), e = elev.get(story);
    if (!p || e === undefined) return null;
    const id = `${point}@${story}`;
    if (!joints.has(id)) {
      joints.add(id);
      add('JOINT COORDINATES', { Joint: id, CoordSys: 'GLOBAL', CoordType: 'Cartesian', GlobalX: String(p.x), GlobalY: String(p.y), GlobalZ: String(e - p.dz) });
    }
    return id;
  };

  const constrained = new Set<string>();
  const diaphragmAt = (name: string | undefined, j: string | null) => {
    if (!name || !j || /^disconnected$/i.test(name)) return;
    const kind = diaphragmKinds.get(name) ?? 'RIGID';
    if (kind !== 'RIGID') { semirigid = true; return; }
    const story = j.slice(j.lastIndexOf('@') + 1);
    const c = `${name}@${story}`;
    if (!constrained.has(c)) { constrained.add(c); add('CONSTRAINT DEFINITIONS - DIAPHRAGM', { Name: c, CoordSys: 'GLOBAL', Axis: 'Z', MultiLevel: 'No' }); }
    add('JOINT CONSTRAINT ASSIGNMENTS', { Joint: j, Constraint: c, Type: 'Diaphragm' });
  };
  for (const [name, p] of materials) {
    add('MATERIAL PROPERTIES 01 - GENERAL', { Material: name, Type: p.TYPE ?? 'Other' });
    add('MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES', { Material: name, ...(p.WEIGHTPERVOLUME ? { UnitWeight: p.WEIGHTPERVOLUME } : {}), ...(p.E ? { E1: p.E } : {}), ...(p.U ? { U12: p.U } : {}), ...(p.A ? { A1: p.A } : {}) });
    if (p.FY || p.FU) add('MATERIAL PROPERTIES 03A - STEEL DATA', { Material: name, ...(p.FY ? { Fy: p.FY } : {}), ...(p.FU ? { Fu: p.FU } : {}) });
    if (p.FC) add('MATERIAL PROPERTIES 03B - CONCRETE DATA', { Material: name, Fc: p.FC });
  }
  const KEYS: Record<string, string> = { D: 't3', B: 't2', TF: 'tf', TW: 'tw', LIP: 'LIP', AREA: 'Area', I33: 'I33', I22: 'I22', TORSION: 'TorsConst', AMOD: 'AMod', I2MOD: 'I2Mod', I3MOD: 'I3Mod', JMOD: 'JMod', AS2: 'AS2', AS3: 'AS3', A2MOD: 'A2Mod', A3MOD: 'A3Mod' };
  for (const [name, p] of sections) {
    const row: CsiRow = { SectionName: name, Material: p.MATERIAL ?? '', Shape: p.SHAPE ?? '' };
    for (const [k, v] of Object.entries(KEYS)) if (p[k] !== undefined) row[v] = p[k]!;
    if (p.T !== undefined) { row.tw ??= p.T; row.tf ??= p.T; }
    if (p.FILE !== undefined) Object.assign(row, { FromFile: 'Yes', SectInFile: p.SHAPE ?? name });
    add('FRAME SECTION PROPERTIES 01 - GENERAL', row);
  }
  const oneWay = new Map<string, boolean>();
  const carriesOnly = new Set<string>();
  for (const [name, p] of shellProps) {
    const kind = (p.PROPTYPE ?? '').toLowerCase();
    const model = (p.MODELINGTYPE ?? '').toLowerCase();
    const thick = p.SLABTHICKNESS ?? p.WALLTHICKNESS ?? p.THICKNESS ?? p.DECKSLABDEPTH;
    oneWay.set(name, kind === 'deck' || /^yes$/i.test(p.ONEWAYLOADDIST ?? ''));
    if (kind === 'deck' || model === 'membrane') carriesOnly.add(name);
    add('AREA SECTION PROPERTIES', {
      Section: name, Material: p.MATERIAL ?? p.CONCMATERIAL ?? '', AreaType: 'Shell',
      Type: kind === 'deck' ? 'Deck' : model === 'shellthick' ? 'Shell-Thick' : model === 'membrane' ? 'Membrane' : model === 'layered' ? 'Shell-Layered' : 'Shell-Thin',
      ...(thick ? { Thickness: thick } : {}),
    });
  }

  const frames = new Map<string, true>();
  for (const a of lineAssigns.values()) {
    const l = lines.get(a.name);
    if (!l) { f.on('skipped', 'etabs.unknownObject', 'member', a.name); continue; }
    const beam = l.type === 'BEAM' || l.span === 0;
    const i = joint(l.p1, beam ? a.story : below(a.story, l.span));
    const j = joint(l.p2, a.story);
    const id = `${a.name}@${a.story}`;
    if (!i || !j) { f.on('skipped', 'etabs.storyMissing', 'member', id); continue; }
    frames.set(id, true);
    add('CONNECTIVITY - FRAME', { Frame: id, JointI: i, JointJ: j });
    if (a.p.SECTION) add('FRAME SECTION ASSIGNMENTS', { Frame: id, AnalSect: a.p.SECTION, MatProp: 'Default' });
    if (a.p.ANG && n(a.p.ANG)) add('FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL', { Frame: id, Angle: a.p.ANG, AdvanceAxes: 'No' });
    if (a.p.RELEASE) {
      const words = a.p.RELEASE.toUpperCase().split(/\s+/).filter(Boolean);
      const set = new Set(words.includes('PINNED') ? RELEASE_ALL : words);
      add('FRAME RELEASE ASSIGNMENTS 1 - GENERAL', { Frame: id, ...Object.fromEntries([...set].map((k) => [k, 'Yes'])) });
    }
    if (a.p.CARDINALPT && a.p.CARDINALPT !== '10') add('FRAME INSERTION POINT ASSIGNMENTS', { Frame: id, CardinalPt: a.p.CARDINALPT });
    if (a.p.LENGTHOFFI || a.p.LENGTHOFFJ) add('FRAME OFFSET ALONG LENGTH ASSIGNMENTS', { Frame: id, Type: 'User', LengthI: a.p.LENGTHOFFI ?? '0', LengthJ: a.p.LENGTHOFFJ ?? '0', RigidFactor: a.p.RIGIDZONE ?? '0' });
    else if (a.p.RIGIDZONE && n(a.p.RIGIDZONE)) add('FRAME OFFSET ALONG LENGTH ASSIGNMENTS', { Frame: id, Type: 'Auto', RigidFactor: a.p.RIGIDZONE });
    if (['AMOD', 'I2MOD', 'I3MOD', 'JMOD'].some((k) => a.p[k] !== undefined)) {
      add('FRAME PROPERTY MODIFIERS', { Frame: id, ...(a.p.AMOD ? { AMod: a.p.AMOD } : {}), ...(a.p.I2MOD ? { I22Mod: a.p.I2MOD } : {}), ...(a.p.I3MOD ? { I33Mod: a.p.I3MOD } : {}), ...(a.p.JMOD ? { JMod: a.p.JMOD } : {}) });
    }
  }

  const floorWay = new Map<string, boolean>();
  for (const a of areaAssigns.values()) {
    const ar = areas.get(a.name);
    const id = `${a.name}@${a.story}`;
    if (!ar) { f.on('skipped', 'etabs.unknownObject', 'shell', a.name); continue; }
    if (/^yes$/i.test(a.p.OPENING ?? '')) continue;
    const js = ar.pts.map((p, k) => joint(p, below(a.story, ar.spans[k] ?? 0)));
    if (js.some((j) => !j)) { f.on('skipped', 'etabs.storyMissing', 'shell', id); continue; }
    for (const j of js) diaphragmAt(a.p.DIAPH, j!);
    add('CONNECTIVITY - AREA', { Area: id, ...Object.fromEntries(js.map((j, k) => [`Joint${k + 1}`, j!])) });
    const sec = a.p.SECTION ?? '';
    if (ar.type === 'FLOOR') {
      if (carriesOnly.has(sec) || !shellProps.has(sec)) floorWay.set(id, oneWay.get(sec) ?? false);
      add('AREA SECTION ASSIGNMENTS', { Area: id, Section: sec || 'None', Floor: 'Yes' });
    } else add('AREA SECTION ASSIGNMENTS', { Area: id, Section: sec });
  }

  for (const a of pointAssigns.values()) {
    const id = a.p.RESTRAINT || a.p.SPRING ? joint(a.name, a.story) : null;
    if (joints.has(`${a.name}@${a.story}`)) diaphragmAt(a.p.DIAPH, `${a.name}@${a.story}`);
    if (!id) continue;
    if (a.p.RESTRAINT) {
      const set = new Set(a.p.RESTRAINT.toUpperCase().split(/\s+/));
      const map: Record<string, string> = { UX: 'U1', UY: 'U2', UZ: 'U3', RX: 'R1', RY: 'R2', RZ: 'R3' };
      add('JOINT RESTRAINT ASSIGNMENTS', { Joint: id, ...Object.fromEntries(Object.entries(map).map(([k, v]) => [v, set.has(k) ? 'Yes' : 'No'])) });
    }
    if (a.p.SPRING) {
      const s = springs.get(a.p.SPRING);
      const map: Record<string, string> = { UX: 'U1', UY: 'U2', UZ: 'U3', RX: 'R1', RY: 'R2', RZ: 'R3' };
      const vals = s ? Object.entries(map).filter(([k]) => n(s[k]) !== undefined).map(([k, v]) => [v, s[k]!]) : [];
      if (vals.length) add('JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED', { Joint: id, CoordSys: 'GLOBAL', ...Object.fromEntries(vals) });
      else f.on('skipped', 'etabs.springNotRead', 'node', id);
    }
  }
  if (semirigid) f.approximated('etabs.semirigid');
  for (const r of massRows) {
    const head = massRows.find((m) => m.MassSource === r.MassSource && m.Elements !== undefined);
    if (r.LoadPat !== undefined || !massRows.some((m) => m.MassSource === r.MassSource && m.LoadPat !== undefined)) add('MASS SOURCE', { ...head, ...r });
  }
  for (const s of [...stories].reverse()) add('STORY DEFINITIONS', { Story: s.name, Elevation: String(elev.get(s.name)) });

  for (const { kind, w } of loadsLater) {
    const name = w[1]?.text, story = w[2]?.text;
    if (!name || !story) continue;
    const p = pairs(w, 3);
    const pat = p.LC ?? '';
    const type = (p.TYPE ?? '').toUpperCase();
    if (kind === 'POINTLOAD') {
      const id = joint(name, story);
      if (!id) { f.on('skipped', 'etabs.storyMissing', 'load', `${name}@${story}`); continue; }
      if (type && type !== 'FORCE') { f.on('skipped', 'etabs.loadKind', 'load', id, { kind: type }); continue; }
      add('JOINT LOADS - FORCE', { Joint: id, LoadPat: pat, CoordSys: 'GLOBAL', F1: p.FX ?? '0', F2: p.FY ?? '0', F3: p.FZ ?? '0', M1: p.MX ?? '0', M2: p.MY ?? '0', M3: p.MZ ?? '0' });
      continue;
    }
    const id = `${name}@${story}`;
    if (kind === 'LINELOAD') {
      if (!frames.has(id)) { f.on('skipped', 'etabs.unknownObject', 'load', id); continue; }
      const dir = SAP_DIR(p.DIR ?? 'GRAV');
      const moment = type.endsWith('M');
      const base = { Frame: id, LoadPat: pat, CoordSys: /^[123]$/.test(dir) ? 'Local' : 'GLOBAL', Type: moment ? 'Moment' : 'Force', Dir: dir };
      if (type === 'UNIFF' || type === 'UNIFM') add('FRAME LOADS - DISTRIBUTED', { ...base, DistType: 'RelDist', RelDistA: '0', RelDistB: '1', FOverLA: p.FVAL ?? '0', FOverLB: p.FVAL ?? '0' });
      else if (type === 'TRAPF' || type === 'TRAPM') {
        const abs = p.DSTART !== undefined || p.DEND !== undefined;
        add('FRAME LOADS - DISTRIBUTED', {
          ...base, DistType: abs ? 'AbsDist' : 'RelDist',
          ...(abs ? { AbsDistA: p.DSTART ?? '0', AbsDistB: p.DEND ?? '0' } : { RelDistA: p.RDSTART ?? p.RDISTA ?? '0', RelDistB: p.RDEND ?? p.RDISTB ?? '1' }),
          FOverLA: p.FSTART ?? p.FVALA ?? '0', FOverLB: p.FEND ?? p.FVALB ?? '0',
        });
      } else if (type === 'POINTF' || type === 'POINTM') {
        const abs = p.DIST !== undefined || p.ADIST !== undefined;
        add('FRAME LOADS - POINT', { ...base, DistType: abs ? 'AbsDist' : 'RelDist', ...(abs ? { AbsDist: p.DIST ?? p.ADIST! } : { RelDist: p.RDIST ?? '0.5' }), [moment ? 'Moment' : 'Force']: p.FVAL ?? '0' });
      } else if (type === 'TEMP') add('FRAME LOADS - TEMPERATURE', { Frame: id, LoadPat: pat, Type: 'Temperature', Temp: p.T ?? '0' });
      else f.on('skipped', 'etabs.loadKind', 'load', id, { kind: type });
      continue;
    }
    const conn = t.get('CONNECTIVITY - AREA')?.some((r) => r.Area === id);
    if (!conn) { f.on('skipped', 'etabs.unknownObject', 'load', id); continue; }
    if (type !== 'UNIFF') { f.on('skipped', 'etabs.loadKind', 'load', id, { kind: type }); continue; }
    const dir = SAP_DIR(p.DIR ?? 'GRAV');
    const coord = /^[123]$/.test(dir) ? 'Local' : 'GLOBAL';
    if (floorWay.has(id)) add('AREA LOADS - UNIFORM TO FRAME', { Area: id, LoadPat: pat, CoordSys: coord, Dir: dir, UnifLoad: p.FVAL ?? '0', DistType: floorWay.get(id) ? 'One way' : 'Two way' });
    else add('AREA LOADS - UNIFORM', { Area: id, LoadPat: pat, CoordSys: coord, Dir: dir, UnifLoad: p.FVAL ?? '0' });
  }

  return { tables: t, units, pdelta, findings: f };
}

export function readEtabs(text: string, fileName = 'ETABS model'): { model: ExchangeModel; report: ExchangeReport } {
  const r = e2kTables(text);
  const out = assembleCsi(r.tables, { program: 'etabs', file: fileName, units: r.units, findings: r.findings });
  if (r.pdelta) out.model.analysis = { pdelta: true, combinations: 'solveEach' };
  return out;
}
