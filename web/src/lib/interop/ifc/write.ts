import { guid, real, str } from '../../ifc/ifc-writer';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { DOFS, type ExchangeModel, type XCaseType, type XSection, type Vec3 } from '../exchange';
import { norm, stabileoAxes, sub, unit } from '../axes';

/** IFC4 load groups name the source of an action from a fixed list. */
const SOURCE: Record<XCaseType, [string, string]> = {
  D: ['PERMANENT_G', 'DEAD_LOAD_G'], L: ['VARIABLE_Q', 'LIVE_LOAD_Q'], Lr: ['VARIABLE_Q', 'LIVE_LOAD_Q'], S: ['VARIABLE_Q', 'SNOW_S'],
  W: ['VARIABLE_Q', 'WIND_W'], E: ['EXTRAORDINARY_A', 'EARTHQUAKE_E'], T: ['VARIABLE_Q', 'TEMPERATURE_T'], R: ['VARIABLE_Q', 'RAIN'], other: ['NOTDEFINED', 'NOTDEFINED'],
};

class Step {
  lines: string[] = [];
  private n = 0;
  add(e: string): string { this.n++; this.lines.push(`#${this.n}=${e};`); return `#${this.n}`; }
}

const KN = 1000;
const list = (refs: string[]) => `(${refs.join(',')})`;

/**
 * The exchange model as an IFC4 file in the structural analysis view: point connections with
 * their supports, curve members with their axis and profile, surface members with their
 * thickness, releases on the member-to-node relations, load cases with their actions, and
 * combinations as groups assigned by factor. SI units (m, N, Pa), as IFC states them.
 */
export function writeIfcAnalysis(x: ExchangeModel, opts: { app?: string; time?: string } = {}): { text: string; report: ExchangeReport } {
  const f = new Findings();
  const s = new Step();
  const app = opts.app ?? 'Stabileo';
  const g = (seed: string) => str(guid(`${x.name}:${seed}`));
  const pt = (p: Vec3) => s.add(`IFCCARTESIANPOINT((${real(p[0])},${real(p[1])},${real(p[2])}))`);
  const dir = (d: Vec3) => s.add(`IFCDIRECTION((${real(d[0])},${real(d[1])},${real(d[2])}))`);
  const origin = s.add(`IFCAXIS2PLACEMENT3D(${pt([0, 0, 0])},$,$)`);
  const units = [
    s.add('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), s.add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'),
    s.add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), s.add('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)'),
    s.add('IFCSIUNIT(*,.FORCEUNIT.,$,.NEWTON.)'), s.add('IFCSIUNIT(*,.PRESSUREUNIT.,$,.PASCAL.)'),
    s.add('IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.)'), s.add('IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.KELVIN.)'),
  ];
  const ua = s.add(`IFCUNITASSIGNMENT(${list(units)})`);
  const ctx = s.add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${origin},$)`);
  const project = s.add(`IFCPROJECT(${g('project')},$,${str(x.name)},$,$,$,$,(${ctx}),${ua})`);
  const placement = s.add(`IFCLOCALPLACEMENT($,${origin})`);
  const site = s.add(`IFCSITE(${g('site')},$,'Site',$,$,${placement},$,$,.ELEMENT.,$,$,$,$,$)`);
  const building = s.add(`IFCBUILDING(${g('building')},$,${str(x.name)},$,$,${placement},$,$,.ELEMENT.,$,$,$)`);
  s.add(`IFCRELAGGREGATES(${g('agg-site')},$,$,$,${project},(${site}))`);
  s.add(`IFCRELAGGREGATES(${g('agg-building')},$,$,$,${site},(${building}))`);

  const coords = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const vertex = new Map<string, string>();
  for (const n of x.nodes) vertex.set(n.id, s.add(`IFCVERTEXPOINT(${pt([n.x, n.y, n.z])})`));
  const items: string[] = [];

  const supports = new Map(x.supports.map((q) => [q.node, q]));
  const connection = new Map<string, string>();
  for (const n of x.nodes) {
    const rep = s.add(`IFCTOPOLOGYREPRESENTATION(${ctx},'Reference','Vertex',(${vertex.get(n.id)}))`);
    const shape = s.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const sp = supports.get(n.id);
    let cond = '$';
    if (sp) {
      const restraint = (d: (typeof DOFS)[number], rot: boolean) => (sp.springs?.[d]
        ? `${rot ? 'IFCROTATIONALSTIFFNESSMEASURE' : 'IFCLINEARSTIFFNESSMEASURE'}(${real(sp.springs[d]! * KN)})`
        : `IFCBOOLEAN(${sp.fixed[d] ? '.T.' : '.F.'})`);
      cond = s.add(`IFCBOUNDARYNODECONDITION(${str(`Support ${n.id}`)},${restraint('tx', false)},${restraint('ty', false)},${restraint('tz', false)},${restraint('rx', true)},${restraint('ry', true)},${restraint('rz', true)})`);
    }
    const c = s.add(`IFCSTRUCTURALPOINTCONNECTION(${g(`node:${n.id}`)},$,${str(n.name ?? n.id)},$,$,${placement},${shape},${cond},$)`);
    connection.set(n.id, c);
    items.push(c);
  }

  const materials = new Map<string, string>();
  for (const m of x.materials) {
    const mat = s.add(`IFCMATERIAL(${str(m.name)},$,${str(m.kind)})`);
    materials.set(m.id, mat);
    const mech = [
      s.add(`IFCPROPERTYSINGLEVALUE('YoungModulus',$,IFCMODULUSOFELASTICITYMEASURE(${real(m.e * 1e6)}),$)`),
      s.add(`IFCPROPERTYSINGLEVALUE('PoissonRatio',$,IFCPOSITIVERATIOMEASURE(${real(m.nu)}),$)`),
      s.add(`IFCPROPERTYSINGLEVALUE('ShearModulus',$,IFCMODULUSOFELASTICITYMEASURE(${real((m.e * 1e6) / (2 * (1 + m.nu)))}),$)`),
      ...(m.alpha ? [s.add(`IFCPROPERTYSINGLEVALUE('ThermalExpansionCoefficient',$,IFCTHERMALEXPANSIONCOEFFICIENTMEASURE(${real(m.alpha)}),$)`)] : []),
    ];
    s.add(`IFCMATERIALPROPERTIES('Pset_MaterialMechanical',$,${list(mech)},${mat})`);
    s.add(`IFCMATERIALPROPERTIES('Pset_MaterialCommon',$,(${s.add(`IFCPROPERTYSINGLEVALUE('MassDensity',$,IFCMASSDENSITYMEASURE(${real((m.rho * KN) / 9.80665)}),$)`)}),${mat})`);
    if (m.fy) {
      const steel = [s.add(`IFCPROPERTYSINGLEVALUE('YieldStress',$,IFCPRESSUREMEASURE(${real(m.fy * 1e6)}),$)`), ...(m.fu ? [s.add(`IFCPROPERTYSINGLEVALUE('UltimateStress',$,IFCPRESSUREMEASURE(${real(m.fu * 1e6)}),$)`)] : [])];
      s.add(`IFCMATERIALPROPERTIES('Pset_MaterialSteel',$,${list(steel)},${mat})`);
    }
    if (m.fc) s.add(`IFCMATERIALPROPERTIES('Pset_MaterialConcrete',$,(${s.add(`IFCPROPERTYSINGLEVALUE('CompressiveStrength',$,IFCPRESSUREMEASURE(${real(m.fc * 1e6)}),$)`)}),${mat})`);
  }

  const profiles = new Map<string, string>();
  for (const sec of x.sections) profiles.set(sec.id, profile(s, sec));
  const profileSets = new Map<string, string>();
  const profileSet = (section: string, material: string) => {
    const key = `${section}|${material}`;
    if (!profileSets.has(key)) {
      const sec = x.sections.find((q) => q.id === section)!;
      const mp = s.add(`IFCMATERIALPROFILE(${str(sec.name)},$,${materials.get(material)},${profiles.get(section)},$,$)`);
      profileSets.set(key, s.add(`IFCMATERIALPROFILESET(${str(sec.name)},$,(${mp}),$)`));
    }
    return profileSets.get(key)!;
  };

  const memberRef = new Map<string, string>();
  const byProfileSet = new Map<string, string[]>();
  for (const m of x.members) {
    const a = coords.get(m.i)!, b = coords.get(m.j)!;
    const ex = unit(sub(b, a) as Vec3);
    const { ez } = stabileoAxes(ex, m.roll ?? 0);
    const edge = s.add(`IFCEDGE(${vertex.get(m.i)},${vertex.get(m.j)})`);
    const rep = s.add(`IFCTOPOLOGYREPRESENTATION(${ctx},'Reference','Edge',(${edge}))`);
    const shape = s.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const type = m.kind === 'truss' ? (m.behaviour === 'tension' ? 'TENSION_MEMBER' : m.behaviour === 'compression' ? 'COMPRESSION_MEMBER' : 'PIN_JOINED_MEMBER') : 'RIGID_JOINED_MEMBER';
    if (m.kind === 'frame' && m.behaviour) f.on('approximated', 'ifcOut.frameBehaviour', 'member', m.id);
    const ref = s.add(`IFCSTRUCTURALCURVEMEMBER(${g(`member:${m.id}`)},$,${str(m.name ?? m.id)},$,$,${placement},${shape},.${type}.,${dir(ez)})`);
    memberRef.set(m.id, ref);
    items.push(ref);
    const ps = profileSet(m.section, m.material);
    byProfileSet.set(ps, [...(byProfileSet.get(ps) ?? []), ref]);
    if (m.offset && (m.offset.i || m.offset.j)) f.on('skipped', 'ifcOut.offset', 'member', m.id);
    for (const [end, rel] of [['i', m.releaseI], ['j', m.releaseJ]] as const) {
      const node = end === 'i' ? m.i : m.j;
      const released = rel && (rel.t || rel.my || rel.mz);
      const cond = released
        ? s.add(`IFCBOUNDARYNODECONDITION('Release',IFCBOOLEAN(.T.),IFCBOOLEAN(.T.),IFCBOOLEAN(.T.),IFCBOOLEAN(${rel!.t ? '.F.' : '.T.'}),IFCBOOLEAN(${rel!.my ? '.F.' : '.T.'}),IFCBOOLEAN(${rel!.mz ? '.F.' : '.T.'}))`)
        : '$';
      s.add(`IFCRELCONNECTSSTRUCTURALMEMBER(${g(`conn:${m.id}:${end}`)},$,$,$,${ref},${connection.get(node)},${cond},$,$,$)`);
    }
  }
  for (const [ps, refs] of byProfileSet) s.add(`IFCRELASSOCIATESMATERIAL(${g(`mat:${ps}`)},$,$,$,${list(refs)},${ps})`);

  const shellRef = new Map<string, string>();
  const byMaterial = new Map<string, string[]>();
  for (const e of x.shells) {
    const loop = s.add(`IFCPOLYLOOP(${list(e.nodes.map((n) => pt(coords.get(n)!)))})`);
    const face = s.add(`IFCFACE((${s.add(`IFCFACEOUTERBOUND(${loop},.T.)`)}))`);
    const rep = s.add(`IFCTOPOLOGYREPRESENTATION(${ctx},'Reference','Face',(${face}))`);
    const shape = s.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const ref = s.add(`IFCSTRUCTURALSURFACEMEMBER(${g(`shell:${e.id}`)},$,${str(e.id)},$,$,${placement},${shape},.SHELL.,${real(e.thickness)})`);
    shellRef.set(e.id, ref);
    items.push(ref);
    byMaterial.set(e.material, [...(byMaterial.get(e.material) ?? []), ref]);
    e.nodes.forEach((n, k) => s.add(`IFCRELCONNECTSSTRUCTURALMEMBER(${g(`sconn:${e.id}:${k}`)},$,$,$,${ref},${connection.get(n)},$,$,$,$)`));
  }
  for (const [mat, refs] of byMaterial) s.add(`IFCRELASSOCIATESMATERIAL(${g(`smat:${mat}`)},$,$,$,${list(refs)},${materials.get(mat)})`);

  const groups: string[] = [];
  const caseGroup = new Map<string, string>();
  for (const c of x.loadCases) {
    const [action, source] = SOURCE[c.type];
    const sw = c.selfWeight;
    if (sw && sw.members) f.on('approximated', 'ifcOut.selfWeightMembers', 'load', c.name);
    const coeffs = sw ? `(${(['X', 'Y', 'Z'] as const).map((a) => real(a === sw.axis ? sw.factor : 0)).join(',')})` : '$';
    const grp = s.add(`IFCSTRUCTURALLOADCASE(${g(`case:${c.id}`)},$,${str(c.name)},$,$,.LOAD_CASE.,.${action}.,.${source}.,$,$,${coeffs})`);
    caseGroup.set(c.id, grp);
    groups.push(grp);
  }

  const actionsByCase = new Map<string, string[]>();
  const addAction = (caseId: string, action: string, on: string) => {
    s.add(`IFCRELCONNECTSSTRUCTURALACTIVITY(${g(`act:${action}`)},$,$,$,${on},${action})`);
    actionsByCase.set(caseId, [...(actionsByCase.get(caseId) ?? []), action]);
  };
  x.loads.forEach((l, k) => {
    if (!caseGroup.has(l.case)) return;
    const name = str(`${l.kind} ${k + 1}`);
    switch (l.kind) {
      case 'nodal': {
        const load = s.add(`IFCSTRUCTURALLOADSINGLEFORCE(${name},${l.f.map((v) => real(v * KN)).join(',')},${l.m.map((v) => real(v * KN)).join(',')})`);
        addAction(l.case, s.add(`IFCSTRUCTURALPOINTACTION(${g(`load:${k}`)},$,${name},$,$,${placement},$,${load},.GLOBAL_COORDS.,$)`), connection.get(l.node)!);
        break;
      }
      case 'memberLine': {
        const m = x.members.find((q) => q.id === l.member)!;
        const length = norm(sub(coords.get(m.j)!, coords.get(m.i)!) as Vec3);
        const lin = (q: Vec3) => s.add(`IFCSTRUCTURALLOADLINEARFORCE($,${q.map((v) => real(v * KN)).join(',')},0.,0.,0.)`);
        const config = s.add(`IFCSTRUCTURALLOADCONFIGURATION(${name},(${lin(l.q1)},${lin(l.q2)}),((${real(l.a ?? 0)}),(${real(l.b ?? length)})))`);
        const proj = l.frame === 'projected' ? 'PROJECTED_LENGTH' : 'TRUE_LENGTH';
        const frame = l.frame === 'local' ? 'LOCAL_COORDS' : 'GLOBAL_COORDS';
        addAction(l.case, s.add(`IFCSTRUCTURALCURVEACTION(${g(`load:${k}`)},$,${name},$,$,${placement},$,${config},.${frame}.,$,.${proj}.,.LINEAR.)`), memberRef.get(l.member)!);
        break;
      }
      case 'memberPoint': {
        const m = x.members.find((q) => q.id === l.member)!;
        const a = coords.get(m.i)!, b = coords.get(m.j)!;
        const ex = unit(sub(b, a) as Vec3);
        const at: Vec3 = [a[0] + ex[0] * l.a, a[1] + ex[1] * l.a, a[2] + ex[2] * l.a];
        const where = s.add(`IFCLOCALPLACEMENT(${placement},${s.add(`IFCAXIS2PLACEMENT3D(${pt(at)},$,$)`)})`);
        const mm = l.m ?? [0, 0, 0];
        const load = s.add(`IFCSTRUCTURALLOADSINGLEFORCE(${name},${l.p.map((v) => real(v * KN)).join(',')},${mm.map((v) => real(v * KN)).join(',')})`);
        addAction(l.case, s.add(`IFCSTRUCTURALPOINTACTION(${g(`load:${k}`)},$,${name},$,$,${where},$,${load},.${l.frame === 'local' ? 'LOCAL_COORDS' : 'GLOBAL_COORDS'}.,$)`), memberRef.get(l.member)!);
        break;
      }
      case 'area':
        f.skipped('out.areaLoad', { case: l.case });
        break;
      case 'shellPressure': {
        const v: Vec3 = l.frame === 'local' || !l.dir ? [0, 0, l.q] : [l.dir[0] * l.q, l.dir[1] * l.q, l.dir[2] * l.q];
        const load = s.add(`IFCSTRUCTURALLOADPLANARFORCE(${name},${v.map((q) => real(q * KN)).join(',')})`);
        addAction(l.case, s.add(`IFCSTRUCTURALSURFACEACTION(${g(`load:${k}`)},$,${name},$,$,${placement},$,${load},.${l.frame === 'local' ? 'LOCAL_COORDS' : 'GLOBAL_COORDS'}.,$,.${l.frame === 'projected' ? 'PROJECTED_LENGTH' : 'TRUE_LENGTH'}.,.CONST.)`), shellRef.get(l.shell)!);
        break;
      }
      case 'memberTemperature':
        f.on('skipped', 'ifcOut.temperature', 'member', l.member);
        break;
    }
  });
  for (const [caseId, acts] of actionsByCase) s.add(`IFCRELASSIGNSTOGROUP(${g(`grp:${caseId}`)},$,$,$,${list(acts)},$,${caseGroup.get(caseId)})`);

  for (const c of x.combinations) {
    const grp = s.add(`IFCSTRUCTURALLOADGROUP(${g(`combo:${c.id}`)},$,${str(c.name)},$,$,.LOAD_COMBINATION.,.NOTDEFINED.,.NOTDEFINED.,$,$)`);
    groups.push(grp);
    const byFactor = new Map<number, string[]>();
    for (const q of c.factors) if (caseGroup.has(q.case)) byFactor.set(q.factor, [...(byFactor.get(q.factor) ?? []), caseGroup.get(q.case)!]);
    for (const [factor, refs] of byFactor) s.add(`IFCRELASSIGNSTOGROUPBYFACTOR(${g(`combo:${c.id}:${factor}`)},$,$,$,${list(refs)},$,${grp},${real(factor)})`);
  }

  const model = s.add(`IFCSTRUCTURALANALYSISMODEL(${g('model')},$,${str(x.name)},$,$,.LOADING_3D.,$,${groups.length ? list(groups) : '$'},$,${placement})`);
  s.add(`IFCRELASSIGNSTOGROUP(${g('model-items')},$,$,$,${list(items)},$,${model})`);
  s.add(`IFCRELSERVICESBUILDINGS(${g('model-building')},$,$,$,${model},(${building}))`);

  const text = [
    'ISO-10303-21;', 'HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [StructuralAnalysisView]'),'2;1');",
    `FILE_NAME(${str(`${x.name}.ifc`)},${str(opts.time ?? '1970-01-01T00:00:00')},(''),(''),${str(app)},${str(app)},'');`,
    "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', 'DATA;', ...s.lines, 'ENDSEC;', 'END-ISO-10303-21;', '',
  ].join('\n');
  return { text, report: { format: 'ifc', findings: f.list, counts: countsOf(x) } };
}

function profile(s: Step, sec: XSection): string {
  const n = str(sec.name);
  let def: string;
  if ((sec.shape === 'I' || sec.shape === 'H') && sec.b && sec.h && sec.tw && sec.tf) def = s.add(`IFCISHAPEPROFILEDEF(.AREA.,${n},$,${real(sec.b)},${real(sec.h)},${real(sec.tw)},${real(sec.tf)},$,$,$)`);
  else if (sec.shape === 'rect' && sec.b && sec.h) def = s.add(`IFCRECTANGLEPROFILEDEF(.AREA.,${n},$,${real(sec.b)},${real(sec.h)})`);
  else if (sec.shape === 'circle' && sec.h) def = s.add(`IFCCIRCLEPROFILEDEF(.AREA.,${n},$,${real(sec.h / 2)})`);
  else if (sec.shape === 'CHS' && sec.h && sec.t) def = s.add(`IFCCIRCLEHOLLOWPROFILEDEF(.AREA.,${n},$,${real(sec.h / 2)},${real(sec.t)})`);
  else if (sec.shape === 'RHS' && sec.b && sec.h && sec.t) def = s.add(`IFCRECTANGLEHOLLOWPROFILEDEF(.AREA.,${n},$,${real(sec.b)},${real(sec.h)},${real(sec.t)},$,$)`);
  else def = s.add(`IFCPROFILEDEF(.AREA.,${n})`);
  const props = [
    s.add(`IFCPROPERTYSINGLEVALUE('CrossSectionArea',$,IFCAREAMEASURE(${real(sec.a)}),$)`),
    s.add(`IFCPROPERTYSINGLEVALUE('MomentOfInertiaY',$,IFCMOMENTOFINERTIAMEASURE(${real(sec.iy)}),$)`),
    s.add(`IFCPROPERTYSINGLEVALUE('MomentOfInertiaZ',$,IFCMOMENTOFINERTIAMEASURE(${real(sec.iz)}),$)`),
    ...(sec.j ? [s.add(`IFCPROPERTYSINGLEVALUE('TorsionalConstantX',$,IFCMOMENTOFINERTIAMEASURE(${real(sec.j)}),$)`)] : []),
  ];
  s.add(`IFCPROFILEPROPERTIES('Pset_ProfileMechanical',$,${list(props)},${def})`);
  return def;
}

