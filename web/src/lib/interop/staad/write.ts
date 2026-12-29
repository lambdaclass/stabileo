import { sub } from '../axes';
import { DOFS, type Dof, type ExchangeModel, type XCaseType, type XLoad, type XSection, type Vec3 } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { RIGID_IN_SHEAR } from '../sections';
import { betaFromRoll, fromStabileo } from './axes';

const fmt = (v: number) => {
  if (!Number.isFinite(v)) return '0';
  const r = Number(v.toPrecision(10));
  return Object.is(r, -0) ? '0' : String(r);
};

const LOADTYPE: Record<XCaseType, string> = { D: 'Dead', L: 'Live', Lr: 'Roof Live', S: 'Snow', W: 'Wind', E: 'Seismic', T: 'Temperature', R: 'Rain', other: 'None' };

/** The STAAD table and name of a Stabileo catalogue profile, for the families whose STAAD names are certain. */
export function staadTableName(catalogue: string): { table: string; name: string } | null {
  const c = catalogue.trim();
  let m = c.match(/^AISC (W|HP)(\d+)x(\d+(?:\.\d+)?)$/);
  if (m) return { table: 'AMERICAN', name: `${m[1]}${m[2]}X${m[3]}` };
  m = c.match(/^IPE (\d+)$/);
  if (m) return { table: 'EUROPEAN', name: `IPE${m[1]}` };
  m = c.match(/^HE([ABM]) (\d+)$/);
  if (m) return { table: 'EUROPEAN', name: `HE${m[2]}${m[1]}` };
  m = c.match(/^UK([BC]) (\d+x\d+x\d+(?:\.\d+)?)$/);
  if (m) return { table: 'BRITISH', name: `U${m[1]}${m[2]!.toUpperCase()}` };
  return null;
}

/** Ids as a STAAD list: runs of three or more written `a TO b`. */
export function staadList(ids: number[]): string {
  const s = [...new Set(ids)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let k = 0; k < s.length;) {
    let e = k;
    while (e + 1 < s.length && s[e + 1] === s[e]! + 1) e++;
    if (e - k >= 2) out.push(`${s[k]} TO ${s[e]}`);
    else for (let q = k; q <= e; q++) out.push(String(s[q]));
    k = e + 1;
  }
  return out.join(' ');
}

/** Long lists broken over lines with STAAD's trailing hyphen, as the input reader allows. */
function wrap(prefix: string, list: string, suffix: string, width = 76): string[] {
  const words = list.split(' ');
  const lines: string[] = [];
  let cur = prefix;
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > width - 2 && cur.trim()) { lines.push(`${cur.trim()} -`); cur = ''; }
    cur = cur ? `${cur} ${w}` : w;
  }
  lines.push(`${cur} ${suffix}`.trim());
  return lines;
}

function numbering(ids: readonly string[], from = 1, taken = new Set<number>()): Map<string, number> {
  const numeric = ids.every((id) => /^\d+$/.test(id) && Number(id) > 0 && !taken.has(Number(id))) && new Set(ids).size === ids.length;
  const out = new Map<string, number>();
  let next = from;
  for (const id of ids) {
    if (numeric) { out.set(id, Number(id)); continue; }
    while (taken.has(next)) next++;
    out.set(id, next++);
  }
  return out;
}


export function writeStaad(x: ExchangeModel): { text: string; report: ExchangeReport } {
  const f = new Findings();
  const out: string[] = [];
  const L = (s = '') => out.push(s);
  const nodes = numbering(x.nodes.map((n) => n.id));
  const members = numbering(x.members.map((m) => m.id));
  const shells = numbering(x.shells.map((e) => e.id), Math.max(0, ...members.values()) + 1, new Set(members.values()));
  const coords = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const mid = (id: string) => members.get(id)!;

  L('STAAD SPACE');
  L('START JOB INFORMATION');
  L(`JOB NAME ${x.name.replace(/[\r\n;]/g, ' ').slice(0, 60)}`);
  L('END JOB INFORMATION');
  L('INPUT WIDTH 79');
  L('UNIT METER KN');
  L('JOINT COORDINATES');
  for (const n of x.nodes) {
    const [X, Y, Z] = fromStabileo([n.x, n.y, n.z], false);
    L(`${nodes.get(n.id)} ${fmt(X)} ${fmt(Y)} ${fmt(Z)};`);
  }
  if (x.members.length) {
    L('MEMBER INCIDENCES');
    for (const m of x.members) L(`${mid(m.id)} ${nodes.get(m.i)} ${nodes.get(m.j)};`);
  }
  if (x.shells.length) {
    L('ELEMENT INCIDENCES SHELL');
    for (const e of x.shells) L(`${shells.get(e.id)} ${e.nodes.map((n) => nodes.get(n)).join(' ')};`);
    L('ELEMENT PROPERTY');
    const byT = new Map<number, number[]>();
    for (const e of x.shells) byT.set(e.thickness, [...(byT.get(e.thickness) ?? []), shells.get(e.id)!]);
    for (const [t, ids] of byT) out.push(...wrap('', staadList(ids), `THICKNESS ${fmt(t)}`));
  }

  L('DEFINE MATERIAL START');
  const matName = new Map<string, string>();
  x.materials.forEach((m, k) => {
    const name = `${m.name.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 20) || 'MAT'}${k + 1}`;
    matName.set(m.id, name);
    L(`ISOTROPIC ${name}`);
    L(`E ${fmt(m.e * 1000)}`);
    L(`POISSON ${fmt(m.nu)}`);
    L(`DENSITY ${fmt(m.rho)}`);
    if (m.alpha) L(`ALPHA ${fmt(m.alpha)}`);
    L(`G ${fmt((m.e * 1000) / (2 * (1 + m.nu)))}`);
    if (m.kind === 'steel' || m.kind === 'concrete' || m.kind === 'aluminium') L(`TYPE ${m.kind === 'aluminium' ? 'ALUMINUM' : m.kind.toUpperCase()}`);
    if (m.kind === 'steel' && m.fy) L(`STRENGTH FY ${fmt(m.fy * 1000)}${m.fu ? ` FU ${fmt(m.fu * 1000)}` : ''}`);
    if (m.kind === 'concrete' && m.fc) L(`STRENGTH FCU ${fmt(m.fc * 1000)}`);
  });
  L('END DEFINE MATERIAL');

  if (x.members.length) {
    const sections = new Map(x.sections.map((s) => [s.id, s]));
    const byTable = new Map<string, Map<string, number[]>>();
    const push = (table: string, spec: string, id: number) => {
      const t = byTable.get(table) ?? new Map<string, number[]>();
      t.set(spec, [...(t.get(spec) ?? []), id]);
      byTable.set(table, t);
    };
    for (const m of x.members) {
      const s = sections.get(m.section)!;
      const table = s.catalogue && !s.composition ? staadTableName(s.catalogue) : null;
      if (table) push(table.table, `TABLE ST ${table.name}`, mid(m.id));
      else push('', prismatic(s), mid(m.id));
    }
    for (const [table, specs] of [...byTable].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))) {
      L(`MEMBER PROPERTY${table ? ` ${table}` : ''}`);
      for (const [spec, ids] of specs) out.push(...wrap('', staadList(ids), spec));
    }
    const prismaticCount = x.members.filter((m) => { const s = sections.get(m.section)!; return !(s.catalogue && !s.composition && staadTableName(s.catalogue)); }).length;
    if (prismaticCount) f.approximated('staadOut.prismatic', { count: prismaticCount });
  }

  L('CONSTANTS');
  const byMat = new Map<string, number[]>();
  for (const m of x.members) byMat.set(m.material, [...(byMat.get(m.material) ?? []), mid(m.id)]);
  for (const e of x.shells) byMat.set(e.material, [...(byMat.get(e.material) ?? []), shells.get(e.id)!]);
  for (const [mat, ids] of byMat) out.push(...wrap(`MATERIAL ${matName.get(mat)} MEMB`, staadList(ids), ''));
  const byBeta = new Map<string, number[]>();
  for (const m of x.members) {
    const ex = sub(coords.get(m.j)!, coords.get(m.i)!) as Vec3;
    const beta = betaFromRoll(ex, m.roll ?? 0, false);
    if (beta) byBeta.set(fmt(beta), [...(byBeta.get(fmt(beta)) ?? []), mid(m.id)]);
  }
  for (const [beta, ids] of byBeta) out.push(...wrap(`BETA ${beta} MEMB`, staadList(ids), ''));

  const releases = new Map<string, number[]>();
  for (const m of x.members) {
    for (const [end, r] of [['START', m.releaseI], ['END', m.releaseJ]] as const) {
      if (!r || (!r.t && !r.my && !r.mz)) continue;
      const what = [r.t ? 'MX' : '', r.mz ? 'MY' : '', r.my ? 'MZ' : ''].filter(Boolean).join(' ');
      const key = `${end} ${what}`;
      releases.set(key, [...(releases.get(key) ?? []), mid(m.id)]);
    }
  }
  if (releases.size) {
    L('MEMBER RELEASE');
    for (const [key, ids] of releases) out.push(...wrap('', staadList(ids), key));
  }
  const flag = (title: string, ids: number[]) => { if (ids.length) { L(title); out.push(...wrap('', staadList(ids), '')); } };
  flag('MEMBER TRUSS', x.members.filter((m) => m.kind === 'truss').map((m) => mid(m.id)));
  flag('MEMBER TENSION', x.members.filter((m) => m.behaviour === 'tension').map((m) => mid(m.id)));
  flag('MEMBER COMPRESSION', x.members.filter((m) => m.behaviour === 'compression').map((m) => mid(m.id)));
  const offsets = x.members.filter((m) => m.offset && (m.offset.i || m.offset.j));
  if (offsets.length) {
    L('MEMBER OFFSET');
    for (const m of offsets) {
      const o = m.offset!;
      const v = (p: Vec3): Vec3 => (o.frame === 'global' ? fromStabileo(p, false) : [p[0], p[2], -p[1]]);
      for (const [end, p] of [['START', o.i], ['END', o.j]] as const) if (p) L(`${mid(m.id)} ${end} ${v(p).map(fmt).join(' ')}${o.frame === 'local' ? ' LOCAL' : ''}`);
    }
  }

  if (x.supports.length) {
    L('SUPPORTS');
    const groups = new Map<string, number[]>();
    for (const s of x.supports) {
      const spec = supportSpec(s.fixed, s.springs ?? {});
      groups.set(spec, [...(groups.get(spec) ?? []), nodes.get(s.node)!]);
    }
    for (const [spec, ids] of groups) out.push(...wrap('', staadList(ids), spec));
  }

  const caseNo = new Map(x.loadCases.map((c, k) => [c.id, k + 1]));
  for (const c of x.loadCases) {
    L(`LOAD ${caseNo.get(c.id)} LOADTYPE ${LOADTYPE[c.type]} TITLE ${c.name.replace(/[;\r\n]/g, ' ')}`);
    if (c.selfWeight) {
      const v = fromStabileo(c.selfWeight.axis === 'X' ? [c.selfWeight.factor, 0, 0] : c.selfWeight.axis === 'Y' ? [0, c.selfWeight.factor, 0] : [0, 0, c.selfWeight.factor], false);
      const k = v.findIndex((q) => q !== 0);
      const list = c.selfWeight.members ? ` LIST ${staadList(c.selfWeight.members.map(mid))}` : '';
      L(`SELFWEIGHT ${'XYZ'[k]} ${fmt(v[k]!)}${list}`);
    }
    writeLoads(c.id);
  }

  const repeat = x.analysis?.combinations === 'solveEach';
  x.combinations.forEach((cb, k) => {
    const n = x.loadCases.length + k + 1;
    const pairs = cb.factors.filter((q) => caseNo.has(q.case)).map((q) => `${caseNo.get(q.case)} ${fmt(q.factor)}`);
    if (!pairs.length) return;
    if (repeat) {
      L(`LOAD ${n} LOADTYPE None TITLE ${cb.name.replace(/[;\r\n]/g, ' ')}`);
      L('REPEAT LOAD');
    } else L(`LOAD COMB ${n} ${cb.name.replace(/[;\r\n]/g, ' ')}`);
    out.push(...wrap('', pairs.join(' '), ''));
  });
  L(x.analysis?.pdelta ? 'PDELTA ANALYSIS' : 'PERFORM ANALYSIS');
  L('FINISH');

  function writeLoads(caseId: string) {
    const loads = x.loads.filter((l) => l.case === caseId);
    const joint = loads.filter((l) => l.kind === 'nodal');
    if (joint.length) {
      L('JOINT LOAD');
      for (const l of joint) {
        const F = fromStabileo(l.f, false), M = fromStabileo(l.m, false);
        const parts = [...F.map((v, k) => (v ? `F${'XYZ'[k]} ${fmt(v)}` : '')), ...M.map((v, k) => (v ? `M${'XYZ'[k]} ${fmt(v)}` : ''))].filter(Boolean);
        if (parts.length) L(`${nodes.get(l.node)} ${parts.join(' ')}`);
      }
    }
    const member = loads.filter((l) => l.kind === 'memberLine' || l.kind === 'memberPoint');
    if (member.length) {
      L('MEMBER LOAD');
      for (const l of member) {
        const m = x.members.find((q) => q.id === l.member)!;
        const length = Math.hypot(...sub(coords.get(m.j)!, coords.get(m.i)!));
        const dirs = (v: Vec3, frame: string) => {
          const s: Vec3 = frame === 'local' ? [v[0], v[2], -v[1]] : fromStabileo(v, false);
          const prefix = frame === 'global' ? 'G' : frame === 'projected' ? 'P' : '';
          return s.map((q, k) => ({ dir: `${prefix}${'XYZ'[k]}`, v: q }));
        };
        if (l.kind === 'memberLine') {
          const a = l.a ?? 0, b = l.b ?? length;
          const d1 = dirs(l.q1, l.frame), d2 = dirs(l.q2, l.frame);
          for (let k = 0; k < 3; k++) {
            const w1 = d1[k]!.v, w2 = d2[k]!.v;
            if (!w1 && !w2) continue;
            const partial = a > 1e-9 || Math.abs(b - length) > 1e-9;
            if (Math.abs(w1 - w2) < 1e-12) L(`${mid(m.id)} UNI ${d1[k]!.dir} ${fmt(w1)}${partial ? ` ${fmt(a)} ${fmt(b)}` : ''}`);
            else L(`${mid(m.id)} TRAP ${d1[k]!.dir} ${fmt(w1)} ${fmt(w2)} ${fmt(a)} ${fmt(b)}`);
          }
        } else {
          for (const { dir, v } of dirs(l.p, l.frame)) if (v) L(`${mid(m.id)} CON ${dir} ${fmt(v)} ${fmt(l.a)}`);
          if (l.m) for (const { dir, v } of dirs(l.m, l.frame)) if (v) L(`${mid(m.id)} CMOM ${dir} ${fmt(v)} ${fmt(l.a)}`);
        }
      }
    }
    const floors = loads.filter((l): l is Extract<XLoad, { kind: 'area' }> => l.kind === 'area');
    const written = floors.map((l) => floorRange(l)).filter((r): r is string => r !== null);
    if (written.length) { L('FLOOR LOAD'); for (const r of written) L(r); }
    if (written.length < floors.length) f.approximated('staadOut.areaShape', { count: floors.length - written.length });
    const pressure = loads.filter((l) => l.kind === 'shellPressure');
    if (pressure.length) {
      L('ELEMENT LOAD');
      for (const l of pressure) {
        if (l.frame === 'local' || !l.dir) { L(`${shells.get(l.shell)} PR ${fmt(l.q)}`); continue; }
        const v = fromStabileo(l.dir, false).map((q) => q * l.q);
        const p = l.frame === 'projected' ? 'P' : 'G';
        v.forEach((q, k) => { if (q) L(`${shells.get(l.shell)} PR ${p}${'XYZ'[k]} ${fmt(q)}`); });
      }
    }
    const temp = loads.filter((l) => l.kind === 'memberTemperature');
    if (temp.length) {
      L('TEMPERATURE LOAD');
      for (const l of temp) L(`${mid(l.member)} TEMP ${fmt(l.dt)}${l.dtz || l.dty ? ` ${fmt(-(l.dtz ?? 0))}` : ''}${l.dty ? ` ${fmt(l.dty)}` : ''}`);
    }
  }

  return { text: `${out.join('\n')}\n`, report: { format: 'staad', findings: f.list, counts: countsOf(x) } };
}

/** A horizontal rectangular area load as STAAD's floor load: a thin band at its level, its plan as ranges, the pressure along the vertical. */
function floorRange(l: Extract<XLoad, { kind: 'area' }>): string | null {
  const zs = l.outline.map((p) => p[2]), xs = [...new Set(l.outline.map((p) => p[0].toFixed(6)))], ys = [...new Set(l.outline.map((p) => p[1].toFixed(6)))];
  if (l.outline.length !== 4 || Math.max(...zs) - Math.min(...zs) > 1e-6 || xs.length !== 2 || ys.length !== 2) return null;
  if (Math.abs(l.f[0]) > 1e-12 || Math.abs(l.f[1]) > 1e-12 || l.distribution === 'oneWay') return null;
  const z = zs[0]!, x = l.outline.map((p) => p[0]), y = l.outline.map((p) => p[1]);
  return `YRANGE ${fmt(z - 0.01)} ${fmt(z + 0.01)} FLOAD ${fmt(l.f[2])} XRANGE ${fmt(Math.min(...x))} ${fmt(Math.max(...x))} ZRANGE ${fmt(-Math.max(...y))} ${fmt(-Math.min(...y))} GY`;
}

function prismatic(s: XSection): string {
  const parts = [`AX ${fmt(s.a)}`, `IX ${fmt(s.j ?? 0)}`, `IY ${fmt(s.iz)}`, `IZ ${fmt(s.iy)}`];
  const sheared = (as: number) => (as < RIGID_IN_SHEAR * s.a * (1 - 1e-9) ? as : 0);
  if (s.asy && s.asz) parts.push(`AY ${fmt(sheared(s.asy))}`, `AZ ${fmt(sheared(s.asz))}`);
  if (s.h) parts.push(`YD ${fmt(s.h)}`);
  if (s.b) parts.push(`ZD ${fmt(s.b)}`);
  return `PRIS ${parts.join(' ')}`;
}

const STAAD_DOF: Record<Dof, string> = { tx: 'FX', ty: 'FZ', tz: 'FY', rx: 'MX', ry: 'MZ', rz: 'MY' };

function supportSpec(fixed: Record<Dof, boolean>, springs: Partial<Record<Dof, number>>): string {
  if (DOFS.every((d) => fixed[d])) return 'FIXED';
  if (!springs || !Object.values(springs).some(Boolean)) {
    if (fixed.tx && fixed.ty && fixed.tz && !fixed.rx && !fixed.ry && !fixed.rz) return 'PINNED';
  }
  const released = DOFS.filter((d) => !fixed[d]);
  const parts = released.map((d) => (springs[d] ? `K${STAAD_DOF[d]} ${fmt(springs[d]!)}` : STAAD_DOF[d]));
  return `FIXED BUT ${parts.join(' ')}`;
}
