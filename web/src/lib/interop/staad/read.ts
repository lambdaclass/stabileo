import { Findings, countsOf, type ExchangeReport } from '../report';
import { ALL_FIXED, PINNED, type Dof, type ExchangeModel, type XMaterial, type XRelease, type Vec3 } from '../exchange';
import { FORCE, IMPERIAL_LENGTH, LENGTH, isInt, isNum, readList, statements, type Statement } from './lexer';
import { BUILT_IN, kindOf, namedMaterial } from './materials';
import { TABLE_KINDS, pairs, prismaticSection, tableOf, tableSection, userTableCount, userTableSection } from './properties';
import { readLoadStatement, startCase } from './loads';
import { assemble } from './assemble';
import type { StaadState } from './state';
import type { CatalogueTable } from '../sections';

/** STAAD's own axis names for the supports' and releases' degrees of freedom, as Stabileo's. */
export function staadDof(word: string, zUp: boolean): Dof | null {
  const axis = word.slice(1);
  const map: Record<string, string> = zUp ? { X: 'x', Y: 'y', Z: 'z' } : { X: 'x', Y: 'z', Z: 'y' };
  const a = map[axis];
  if (!a) return null;
  if (word[0] === 'F') return `t${a}` as Dof;
  if (word[0] === 'M') return `r${a}` as Dof;
  return null;
}

const USER_TABLE_TYPES = new Set(['WIDE FLANGE', 'CHANNEL', 'ANGLE', 'DOUBLE ANGLE', 'TEE', 'PIPE', 'TUBE', 'GENERAL', 'ISECTION', 'PRISMATIC']);
const USER_TABLE_POWERS: Record<string, number[]> = {
  'WIDE FLANGE': [2, 1, 1, 1, 1, 4, 4, 4, 2, 2], PIPE: [1, 1, 2, 2], TUBE: [2, 1, 1, 1, 4, 4, 4, 2, 2],
  CHANNEL: [2, 1, 1, 1, 1, 4, 4, 4, 1, 2, 2], PRISMATIC: [2, 4, 4, 4, 2, 2, 1, 1],
};

type Block =
  | 'none' | 'joints' | 'members' | 'elements' | 'pmembers' | 'define-material' | 'mprop' | 'pprop' | 'eprop'
  | 'constants' | 'pconstants' | 'supports' | 'release' | 'truss' | 'tension' | 'compression' | 'offset' | 'poffset'
  | 'usertable' | 'group' | 'load' | 'comb' | 'reference' | 'skip' | 'design';

export function readStaad(text: string, fileName = 'STAAD model'): { model: ExchangeModel; report: ExchangeReport } {
  const s: StaadState = {
    f: new Findings(), L: 0.3048, F: FORCE.KIP!, imperial: true, zUp: false, noShear: false,
    joints: new Map(), members: new Map(), shells: new Map(), pmembers: new Map(),
    materials: new Map(), memberMaterial: new Map(), memberOverrides: new Map(), shellMaterial: new Map(),
    memberSection: new Map(), shellThickness: new Map(), beta: new Map(), truss: new Set(), behaviour: new Map(),
    releases: new Map(), offsets: new Map(), supports: new Map(), cases: [], references: new Map(), combinations: [],
    userTables: new Map(), groups: new Map(), structure: 'SPACE', pdelta: false, sub: '', current: null,
  };
  let block = 'none' as Block;
  let table = 'any' as CatalogueTable;
  let material: XMaterial | null = null;
  let userTable: { n: string; type: string | null; name: string | null; values: number[] } | null = null;
  let designNoted = false;
  let sawUnit = false;

  const stmts = statements(text);
  for (const written of stmts) {
    const st = block === 'group' || !s.groups.size ? written : { ...written, w: written.w.flatMap((t) => s.groups.get(t)?.map(String) ?? [t]) };
    const w = st.w;
    const head = w[0]!;
    const at = `${st.line}`;

    if (head === 'UNIT') {
      for (const t of w.slice(1)) {
        if (LENGTH[t] !== undefined) { s.L = LENGTH[t]!; s.imperial = IMPERIAL_LENGTH.has(t); }
        if (FORCE[t] !== undefined) s.F = FORCE[t]!;
      }
      sawUnit = true;
      continue;
    }
    if (head === 'FINISH') break;
    if (block === 'usertable') {
      if (head === 'END') { block = 'none'; userTable = null; continue; }
      readUserTable(st);
      continue;
    }
    if (block === 'define-material') {
      if (head === 'END') { block = 'none'; material = null; continue; }
      readMaterial(st);
      continue;
    }
    if (block === 'group') {
      if (head === 'END') { block = 'none'; continue; }
      if (head.startsWith('_')) s.groups.set(head, readList(w, 1).ids);
      continue;
    }
    if (block === 'reference' && head === 'END') { block = 'none'; continue; }
    if (opensBlock(st)) continue;

    switch (block) {
      case 'joints': readJoint(st); break;
      case 'members': readIncidence(st); break;
      case 'elements': readElement(st); break;
      case 'pmembers': readPmember(st); break;
      case 'mprop': case 'pprop': readProperty(st, block === 'pprop'); break;
      case 'eprop': readElementProperty(st); break;
      case 'constants': case 'pconstants': readConstant(st, block === 'pconstants'); break;
      case 'supports': readSupport(st); break;
      case 'release': readRelease(st); break;
      case 'truss': case 'tension': case 'compression': readFlag(st, block); break;
      case 'offset': case 'poffset': readOffset(st, block === 'poffset'); break;
      case 'load': case 'comb': case 'reference':
        if (!readLoadStatement(s, st)) s.f.skipped('staad.notRead', undefined, at, st.raw);
        break;
      case 'design': case 'skip': break;
      default: s.f.skipped('staad.notRead', undefined, at, st.raw);
    }
  }
  if (!sawUnit) s.f.approximated('staad.defaultUnits', {});

  function opensBlock(st: Statement): boolean {
    const w = st.w, head = w[0]!, two = `${head} ${w[1] ?? ''}`, at = `${st.line}`;
    if (['STAAD', 'START', 'INPUT', 'PAGE', 'PRINT', 'ENGINEER', 'JOB', 'IGNORE'].includes(head) && !(head === 'START' && w[1] === 'USER')) {
      if (head === 'START' && w[1] === 'JOB') block = 'skip';
      if (head === 'START' && w[1] === 'GROUP') block = 'group';
      if (head === 'STAAD' && (w[1] === 'PLANE' || w[1] === 'FLOOR' || w[1] === 'TRUSS')) s.structure = w[1];
      return true;
    }
    if (head === 'END' && w[1] === 'JOB') { block = 'none'; return true; }
    if (head === 'SET') {
      if (w[1] === 'Z' && w[2] === 'UP') { s.zUp = true; s.f.approximated('staad.zUp', {}, at); }
      if (w[1] === 'SHEAR') s.noShear = true;
      return true;
    }
    if (two === 'JOINT COORDINATES' || two === 'JOINT COORDINATE') {
      block = 'joints';
      if (w.length > 2 && w[2] !== 'NOCHECK') s.f.blocking('staad.jointSystem', { system: w.slice(2).join(' ') }, at, st.raw);
      return true;
    }
    if (two === 'MEMBER INCIDENCES' || two === 'MEMBER INCIDENCE') { block = 'members'; return true; }
    if (two === 'ELEMENT INCIDENCES' || two === 'ELEMENT INCIDENCE') {
      block = 'elements';
      if (w[2] === 'SOLID') { block = 'skip'; s.f.skipped('staad.solids', {}, at); }
      return true;
    }
    if (two === 'DEFINE PMEMBER') { block = 'pmembers'; return true; }
    if (two === 'DEFINE MATERIAL') { block = 'define-material'; return true; }
    if (two === 'START USER') { block = 'usertable'; return true; }
    if ((head === 'MEMBER' || head === 'PMEMBER') && w[1] === 'PROPERTY') {
      block = head === 'PMEMBER' ? 'pprop' : 'mprop';
      const named = w[2] ? tableOf(w[2]) : null;
      table = named ?? (w[2] ? 'any' : table);
      if (w[2] && !named) s.f.approximated('staad.unknownTable', { table: w[2] }, at);
      return true;
    }
    if (two === 'ELEMENT PROPERTY') { block = 'eprop'; return true; }
    if (head === 'CONSTANTS' || head === 'CONSTANT') { block = 'constants'; return true; }
    if (two === 'PMEMBER CONSTANTS') { block = 'pconstants'; return true; }
    if (head === 'SUPPORTS' || head === 'SUPPORT') { block = 'supports'; return true; }
    if (two === 'MEMBER RELEASE' || two === 'MEMBER RELEASES') { block = 'release'; return true; }
    if ((two === 'MEMBER TRUSS' || two === 'MEMBER TENSION' || two === 'MEMBER COMPRESSION' || two === 'MEMBER CABLE')) {
      block = w[1] === 'TENSION' ? 'tension' : w[1] === 'COMPRESSION' ? 'compression' : 'truss';
      if (w[1] === 'CABLE') s.f.approximated('staad.cableAsTruss', {}, at);
      if (w.length > 2) readFlag({ ...st, w: w.slice(2) }, block);
      return true;
    }
    if ((head === 'MEMBER' || head === 'PMEMBER') && w[1] === 'OFFSET') { block = head === 'PMEMBER' ? 'poffset' : 'offset'; return true; }
    if (two === 'DEFINE REFERENCE') { block = 'reference'; return true; }
    if (head === 'LOAD' && (isInt(w[1]) || /^R\d+$/.test(w[1] ?? ''))) {
      startCase(s, st, block === 'reference');
      block = block === 'reference' ? 'reference' : 'load';
      return true;
    }
    if (two === 'LOAD COMB' || two === 'LOAD COMBINATION') {
      if (!isInt(w[2])) { s.f.skipped('staad.combinationKind', { kind: w[2] ?? '' }, at, st.raw); block = 'skip'; return true; }
      s.current = null;
      s.combinations.push({ id: `C${w[2]}`, number: Number(w[2]), title: st.raw.split(/\s+/).slice(3).join(' ') || `COMB ${w[2]}`, factors: [], line: st.line });
      block = 'comb';
      return true;
    }
    if (two === 'LOAD LIST') return true;
    if (two === 'LOAD GENERATION' || two === 'DEFINE WIND' || two === 'DEFINE 1893' || head === 'DEFINE') {
      s.f.skipped('staad.definitionNotRead', { what: st.raw }, at);
      block = 'skip';
      return true;
    }
    if (head === 'PERFORM' || head === 'PDELTA' || (head === 'CALCULATE') || two === 'NONLINEAR ANALYSIS') {
      if (head === 'PDELTA' || w.includes('PDELTA')) s.pdelta = true;
      if (head === 'PERFORM' && w[1] !== 'ANALYSIS') s.f.skipped('staad.analysisNotRead', { what: st.raw }, at);
      block = 'skip';
      return true;
    }
    if (['PARAMETER', 'PARAMETERS', 'CHECK', 'SELECT', 'DESIGN', 'GROUP', 'CODE', 'TAKE', 'STEEL', 'CONCRETE', 'TIMBER', 'END'].includes(head)) {
      if (!designNoted && head !== 'END') { s.f.skipped('staad.designNotRead', {}, at); designNoted = true; }
      block = head === 'END' ? 'none' : 'design';
      return true;
    }
    if (two === 'FLOOR DIAPHRAGM') { s.f.skipped('staad.diaphragm', {}, at); block = 'skip'; return true; }
    if (['PARAMETRIC', 'MESH', 'GENERATED', 'REPEAT', 'BOUNDARY', 'SPRING', 'MASTER', 'SLAVE', 'FLOOR', 'SPRINGS', 'CUT', 'SECTION'].includes(head) && block !== 'load') {
      if (head === 'REPEAT') { s.f.blocking('staad.repeatGeometry', {}, at, st.raw); return true; }
      if (head === 'SLAVE' || head === 'MASTER') s.f.skipped('staad.rigidLinks', {}, at, st.raw);
      else if (head === 'PARAMETRIC' || head === 'MESH' || head === 'GENERATED' || head === 'BOUNDARY') {
        if (head === 'PARAMETRIC') s.f.approximated('staad.parametricMesh', {}, at);
      } else s.f.skipped('staad.notRead', undefined, at, st.raw);
      if (head !== 'GENERATED') block = head === 'PARAMETRIC' || head === 'MESH' || head === 'BOUNDARY' ? 'skip' : block;
      return true;
    }
    return false;
  }

  function readJoint(st: Statement) {
    const n = st.w.map(Number);
    if (n.length >= 4 && n.slice(0, 4).every(Number.isFinite)) {
      const L = s.L;
      s.joints.set(n[0]!, [n[1]! * L, n[2]! * L, n[3]! * L]);
      if (n.length >= 8 && n.slice(4, 8).every(Number.isFinite)) {
        const [i1, x1, y1, z1, i2, x2, y2, z2] = n as [number, number, number, number, number, number, number, number];
        const inc = Number.isFinite(n[8]) && n[8] ? n[8] : 1;
        const steps = Math.round((i2 - i1) / inc);
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          s.joints.set(i1 + k * inc, [(x1 + (x2 - x1) * t) * L, (y1 + (y2 - y1) * t) * L, (z1 + (z2 - z1) * t) * L]);
        }
      }
      return;
    }
    if (st.w[0] === 'REPEAT') { s.f.blocking('staad.repeatGeometry', {}, `${st.line}`, st.raw); return; }
    s.f.skipped('staad.notRead', undefined, `${st.line}`, st.raw);
  }

  function readIncidence(st: Statement) {
    const n = st.w.map(Number);
    if (n.length >= 3 && n.slice(0, 3).every(Number.isInteger)) {
      s.members.set(n[0]!, { id: n[0]!, i: n[1]!, j: n[2]! });
      if (n.length >= 4 && Number.isInteger(n[3])) {
        const last = n[3]!, minc = n[4] || 1, jinc = n[5] || 1;
        for (let m = n[0]! + minc, k = 1; m <= last; m += minc, k++) s.members.set(m, { id: m, i: n[1]! + k * jinc, j: n[2]! + k * jinc });
      }
      return;
    }
    if (st.w[0] === 'REPEAT') { s.f.blocking('staad.repeatGeometry', {}, `${st.line}`, st.raw); return; }
    s.f.skipped('staad.notRead', undefined, `${st.line}`, st.raw);
  }

  function readElement(st: Statement) {
    const n = st.w.map(Number);
    if (n.length >= 4 && n.every(Number.isInteger)) {
      const corners = n.length >= 5 ? 4 : 3;
      const nodes = n.slice(1, 1 + corners);
      s.shells.set(n[0]!, { id: n[0]!, nodes });
      if (n.length > 1 + corners) {
        const last = n[1 + corners]!, einc = n[2 + corners] || 1, ninc = n[3 + corners] || 1;
        for (let e = n[0]! + einc, k = 1; e <= last; e += einc, k++) s.shells.set(e, { id: e, nodes: nodes.map((x) => x + k * ninc) });
      }
      return;
    }
    s.f.skipped('staad.notRead', undefined, `${st.line}`, st.raw);
  }

  function readPmember(st: Statement) {
    const { ids, rest } = readList(st.w);
    if (rest[0] === 'PMEMBER' && isInt(rest[1]) && ids.length) { s.pmembers.set(Number(rest[1]), ids); return; }
    s.f.skipped('staad.notRead', undefined, `${st.line}`, st.raw);
  }

  function readMaterial(st: Statement) {
    const w = st.w;
    if (w[0] === 'ISOTROPIC' || w[0] === 'ORTHOTROPIC2D' || w[0] === 'ORTHOTROPIC3D') {
      const name = st.raw.split(/\s+/).slice(1).join(' ');
      material = { id: name.toUpperCase(), name, kind: kindOf(undefined, name), e: 0, nu: 0.3, rho: 0 };
      s.materials.set(name.toUpperCase(), material);
      if (w[0] !== 'ISOTROPIC') s.f.approximated('staad.orthotropic', { name }, `${st.line}`);
      return;
    }
    if (!material) return;
    const v = Number(w[1]);
    const F = s.F, L = s.L;
    switch (w[0]) {
      case 'E': material.e = (v * F) / (L * L) / 1000; break;
      case 'POISSON': material.nu = v; break;
      case 'DENSITY': material.rho = (v * F) / L ** 3; break;
      case 'ALPHA': material.alpha = s.imperial ? v * 1.8 : v; break;
      case 'TYPE': material.kind = kindOf(w[1], material.name); break;
      case 'STRENGTH':
        for (let k = 1; k + 1 < w.length; k += 2) {
          const val = (Number(w[k + 1]) * F) / (L * L) / 1000;
          if (!Number.isFinite(val)) continue;
          if (w[k] === 'FY') material.fy = val;
          else if (w[k] === 'FU') material.fu = val;
          else if (w[k] === 'FCU' || w[k] === 'FC') material.fc = val;
        }
        break;
      case 'G': case 'DAMP': case 'CDAMP': break;
      default: s.f.skipped('staad.notRead', undefined, `${st.line}`, st.raw);
    }
  }

  function readUserTable(st: Statement) {
    const w = st.w;
    if (w[0] === 'TABLE' && isInt(w[1])) { userTable = { n: w[1]!, type: null, name: null, values: [] }; return; }
    if (!userTable) return;
    const upper = st.raw.trim().toUpperCase().replace(/\s+/g, ' ');
    if (!userTable.type) { userTable.type = upper; return; }
    if (!isNum(w[0])) {
      if (USER_TABLE_TYPES.has(upper)) userTable.type = upper;
      else { userTable.name = upper; userTable.values = []; }
      return;
    }
    if (!userTable.name) return;
    userTable.values.push(...w.map(Number));
    const count = userTableCount(userTable.type);
    if (count === null) {
      s.f.skipped('staad.userTableType', { type: userTable.type }, `${st.line}`);
      userTable.name = null;
      return;
    }
    if (userTable.values.length < count) return;
    const powers = USER_TABLE_POWERS[userTable.type]!;
    const si = userTable.values.slice(0, count).map((v, k) => v * s.L ** powers[k]!);
    const section = userTableSection(`UPT${userTable.n}:${userTable.name}`, userTable.type, userTable.name, si);
    if (section) s.userTables.set(`${userTable.n}|${userTable.name}`, section);
    userTable.name = null;
  }

  function memberIds(ids: number[], all: boolean, physical: boolean): number[] {
    if (!physical) return all ? [...s.members.keys()] : ids;
    const out: number[] = [];
    for (const p of all ? [...s.pmembers.keys()] : ids) {
      const chain = s.pmembers.get(p);
      if (chain) out.push(...chain);
      else s.f.on('skipped', 'staad.unknownPmember', 'member', String(p));
    }
    return out;
  }

  function readProperty(st: Statement, physical: boolean) {
    const { ids, all, rest } = readList(st.w);
    const targets = memberIds(ids, all, physical);
    const at = `${st.line}`;
    if (!targets.length) { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    let resolved: ReturnType<typeof tableSection> | null = null;
    if (rest[0] === 'TABLE') {
      const from = TABLE_KINDS.has(rest[1] ?? '') || !TABLE_KINDS.has(rest[2] ?? '') ? 1 : 2;
      const name = rest[from + 1] ?? '';
      const plates = ['WP', 'TH', 'BW', 'BT'].map((k) => rest.indexOf(k)).filter((k) => k >= 0).map((k) => Number(rest[k + 1]));
      const written = rest[from] ?? 'ST';
      const kind = (written === 'TC' || written === 'BC' || written === 'TB') && plates.length && plates.every((v) => v === 0) ? 'ST' : written;
      const sp = rest.indexOf('SP');
      const gap = sp >= 0 && isNum(rest[sp + 1]) ? Number(rest[sp + 1]) * s.L : 0;
      resolved = tableSection(`${kind}:${name}:${gap}`, kind, name, table, gap);
    } else if (rest[0] === 'PRIS' || rest[0] === 'PRISMATIC') {
      resolved = prismaticSection(`PRIS:${rest.slice(1).join(' ')}:${s.L}`, pairs(rest.slice(1), s.L));
    } else if (rest[0] === 'UPT' || rest[0] === 'UPTABLE') {
      const section = s.userTables.get(`${rest[1]}|${rest[2]}`);
      resolved = section ? { section } : { section: null, note: { code: 'staad.userTableMissing', params: { name: `${rest[1]} ${rest[2]}` } } };
    } else {
      resolved = { section: null, note: { code: 'staad.propertyKind', params: { kind: rest[0] ?? '' } } };
    }
    if (resolved.note) {
      const level = resolved.section ? 'approximated' : 'blocking';
      s.f.add(level, resolved.note.code, resolved.note.params, at, st.raw);
    }
    if (resolved.section) for (const m of targets) s.memberSection.set(m, resolved.section);
  }

  function readElementProperty(st: Statement) {
    const { ids, all, rest } = readList(st.w);
    const at = `${st.line}`;
    if (rest[0] !== 'THICKNESS' && rest[0] !== 'TH') { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    const t = rest.slice(1).filter(isNum).map(Number);
    if (!t.length) return;
    const mean = (t.reduce((a, b) => a + b, 0) / t.length) * s.L;
    if (t.some((v) => Math.abs(v - t[0]!) > 1e-9)) s.f.approximated('staad.variableThickness', {}, at);
    for (const e of all ? [...s.shells.keys()] : ids) s.shellThickness.set(e, mean);
  }

  /** A constant's targets. STAAD numbers members and plates from one sequence, so a MEMB list can name plates. */
  function constantTargets(rest: string[], physical: boolean): { members: number[]; shells: number[] } {
    const named = ['MEMB', 'MEMBER', 'PLA', 'PLATE', 'ELEMENT'].includes(rest[0] ?? '');
    const { ids, all } = readList(rest, named ? 1 : 0);
    if (all || !ids.length) return { members: memberIds([], true, physical), shells: physical ? [] : [...s.shells.keys()] };
    if (physical) return { members: memberIds(ids, false, true), shells: [] };
    return { members: ids.filter((id) => s.members.has(id)), shells: ids.filter((id) => s.shells.has(id)) };
  }

  function readConstant(st: Statement, physical: boolean) {
    const w = st.w, key = w[0]!, at = `${st.line}`;
    if (key === 'MATERIAL') {
      const name = w[1] ?? '';
      const mat = namedMaterial(name, s.materials);
      if (!mat) { s.f.blocking('staad.unknownMaterial', { name }, at, st.raw); return; }
      if (!s.materials.has(mat.id)) s.materials.set(mat.id, mat);
      const { members, shells } = constantTargets(w.slice(2), physical);
      for (const m of members) s.memberMaterial.set(m, mat.id);
      for (const e of shells) s.shellMaterial.set(e, mat.id);
      return;
    }
    if (key === 'BETA') {
      if (!isNum(w[1])) { s.f.skipped('staad.betaKind', { kind: w[1] ?? '' }, at, st.raw); return; }
      for (const m of constantTargets(w.slice(2), physical).members) s.beta.set(m, Number(w[1]));
      return;
    }
    const field = ({ E: 'e', POISSON: 'nu', DENSITY: 'rho', ALPHA: 'alpha' } as const)[key as 'E'];
    if (field) {
      const builtIn = BUILT_IN[w[1] ?? ''];
      const raw = Number(w[1]);
      const value = builtIn ? builtIn[field] : field === 'e' ? (raw * s.F) / (s.L * s.L) / 1000 : field === 'rho' ? (raw * s.F) / s.L ** 3 : field === 'alpha' && s.imperial ? raw * 1.8 : raw;
      if (value === undefined || !Number.isFinite(value)) { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
      for (const m of constantTargets(w.slice(2), physical).members) s.memberOverrides.set(m, { ...s.memberOverrides.get(m), [field]: value });
      return;
    }
    if (key === 'G' || key === 'DAMP' || key === 'CDAMP') return;
    s.f.skipped('staad.notRead', undefined, at, st.raw);
  }

  function readSupport(st: Statement) {
    const { ids, rest } = readList(st.w);
    const at = `${st.line}`;
    if (!ids.length || !rest.length) { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    if (rest[0] === 'PINNED') { for (const n of ids) s.supports.set(n, { fixed: { ...PINNED } }); return; }
    if (rest[0] !== 'FIXED' && rest[0] !== 'ENFORCED') {
      s.f.skipped('staad.supportKind', { kind: rest[0]! }, at, st.raw);
      return;
    }
    const fixed = { ...ALL_FIXED };
    const springs: Partial<Record<Dof, number>> = {};
    if (rest[1] === 'BUT') {
      for (let k = 2; k < rest.length; k++) {
        const t = rest[k]!;
        if (/^K[FM][XYZ]$/.test(t) && isNum(rest[k + 1])) {
          const dof = staadDof(t.slice(1), s.zUp);
          const v = Number(rest[k + 1]);
          if (dof) {
            fixed[dof] = false;
            springs[dof] = t[1] === 'F' ? (v * s.F) / s.L : v * s.F * s.L;
          }
          k++;
          continue;
        }
        const dof = staadDof(t, s.zUp);
        if (dof) fixed[dof] = false;
        else s.f.skipped('staad.supportKind', { kind: t }, at, st.raw);
      }
    }
    for (const n of ids) s.supports.set(n, { fixed: { ...fixed }, ...(Object.keys(springs).length ? { springs: { ...springs } } : {}) });
  }

  function readRelease(st: Statement) {
    const { ids, all, rest } = readList(st.w);
    const at = `${st.line}`;
    const where = rest[0];
    if (!ids.length && !all) { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    if (where !== 'START' && where !== 'END' && where !== 'BOTH') { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    const words = rest.slice(1);
    if (words.some((t) => t === 'MP' || /^K[FM][XYZ]$/.test(t))) { s.f.skipped('staad.partialRelease', {}, at, st.raw); return; }
    const forces = words.filter((t) => t === 'FX' || t === 'FY' || t === 'FZ');
    if (forces.length) s.f.skipped('staad.forceRelease', { what: forces.join(' ') }, at, st.raw);
    const rel: XRelease = {};
    if (words.includes('MX')) rel.t = true;
    if (words.includes('MY')) rel.mz = true;
    if (words.includes('MZ')) rel.my = true;
    if (!rel.t && !rel.my && !rel.mz) return;
    for (const m of all ? [...s.members.keys()] : ids) {
      const r = s.releases.get(m) ?? {};
      if (where !== 'END') r.i = { ...r.i, ...rel };
      if (where !== 'START') r.j = { ...r.j, ...rel };
      s.releases.set(m, r);
    }
  }

  function readFlag(st: Statement, kind: Block) {
    const { ids, all } = readList(st.w);
    for (const m of all ? [...s.members.keys()] : ids) {
      if (kind === 'truss') s.truss.add(m);
      else s.behaviour.set(m, kind === 'tension' ? 'tension' : 'compression');
    }
  }

  function readOffset(st: Statement, physical: boolean) {
    const { ids, all, rest } = readList(st.w);
    const at = `${st.line}`;
    const end = rest[0];
    const v = rest.slice(1, 4).map(Number);
    if ((end !== 'START' && end !== 'END') || v.length < 3 || !v.every(Number.isFinite)) { s.f.skipped('staad.notRead', undefined, at, st.raw); return; }
    const local = rest.includes('LOCAL');
    const vec: Vec3 = [v[0]! * s.L, v[1]! * s.L, v[2]! * s.L];
    const targets = physical ? endMembers(ids, all, end) : all ? [...s.members.keys()] : ids;
    for (const m of targets) {
      const o = s.offsets.get(m) ?? { frame: local ? 'local' : 'global' };
      if ((o.frame === 'local') !== local) s.f.approximated('staad.mixedOffsetFrames', {}, `${at}: ${m}`);
      if (end === 'START') o.i = vec; else o.j = vec;
      s.offsets.set(m, o);
    }
  }

  /** The analytical member at the start (or end) of each physical member: where a physical offset sits. */
  function endMembers(ids: number[], all: boolean, end: string): number[] {
    const out: number[] = [];
    for (const p of all ? [...s.pmembers.keys()] : ids) {
      const chain = s.pmembers.get(p);
      if (chain?.length) out.push(end === 'START' ? chain[0]! : chain.at(-1)!);
    }
    return out;
  }

  const model = assemble(s, fileName);
  return { model, report: { format: 'staad', findings: s.f.list, counts: countsOf(model) } };
}

