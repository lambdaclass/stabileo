/** The words of the NBR 8800:2024 working in one language; its symbols and numbers are the same in all. */
export interface Nbr88Words {
  flange: string; web: string; stem: string; wall: string; legs: string; full: string; recommended: string; principal: string; bothStems: string;
  flt: string; flm: string; fla: string; wallBuckling: string; stemCompressed: string; tensionFlange: string; plastic: string; elastic: string;
  topLoad: string; cap: string; torsionSmall: string; end: string;
  length: string; dimensions: string; shape: string; ends: string; angleData: string; angleEnds: string; angleRatio: string; angleWall: string; angleSlender: string;
  connectorSpacing: string; connectorKind: string; connectorFar: string; tubeWall: string; webTooSlender: string; webArea: string; channelWeb: string; teeWeak: string; torsionWall: string;
  scope: string;
  stabTitle: string;
  stabHint: string;
  swaySmall: string;
  swayMedium: string;
  swayLarge: string;
  stabUsed: string;
  stabNone: string;
  stabUnstable: string; stabAgain: string;
  crippling: string;
  webBuckling: string;
  baseFriction: string;
  nbrAnchors: string;
  minimumForce: string;
  boltSpacing: string;
  boltEdge: string;
  weldThinner: string;
}

const range = 'λ = {lam}, λp = {lp}, λr = {lr} → Mn = {Mn} kN·m';
const effective = 'b/t = {bt} > {lim} → bef = {bef} mm (b = {b} mm)';

export const nbr88Texts = (w: Nbr88Words): Record<string, string> => ({
  'nbr88.eq': '  {s} = {e} = {v} {u}',
  'nbr88.demand': '  {what} = {value}; Sd/Rd = {ratio}',
  'nbr88.notEvaluated': '  {reason}',
  'nbr88.angle.principal': `  ${w.principal}: θ = {theta}°, χFLT = {chi}, Mw,Rd = {mw} kN·m, Mz,Rd = {mz} kN·m`,
  'nbr88.c.flange': `  ${w.flange}: ${effective}`, 'nbr88.c.web': `  ${w.web}: ${effective}`, 'nbr88.c.stem': `  ${w.stem}: ${effective}`, 'nbr88.c.wall': `  ${w.wall}: ${effective}`,
  'nbr88.c.legs': `  ${w.legs}: b/t = {bt} > {lim} → Ag − Aef = {lost} mm²`,
  'nbr88.c.full': `  ${w.full}: Aef = Ag`,
  'nbr88.c.slenderness': `  L/r = {value} (${w.recommended}: ≤ {limit})`,
  'nbr88.m.stem': `  ${w.bothStems}`,
  'nbr88.m.flt': `  ${w.flt} (FLT): ${range}`, 'nbr88.m.flm': `  ${w.flm} (FLM): ${range}`, 'nbr88.m.fla': `  ${w.fla} (FLA): ${range}`, 'nbr88.m.wall': `  ${w.wallBuckling}: ${range}`,
  'nbr88.m.fltStem': `  ${w.flt} (FLT), ${w.stemCompressed}: λ = {lam} → Mn = {Mn} kN·m`,
  'nbr88.m.tensionFlange': `  ${w.tensionFlange}: Mn = Wxt·fy = {Mn} kN·m`,
  'nbr88.m.plastic': `  ${w.plastic}: Mn = Mpl = {Mn} kN·m`, 'nbr88.m.yield': `  ${w.elastic}: Mn = W·fy = {Mn} kN·m`,
  'nbr88.m.cb': '  Lb = {Lb} m, Cb = {Cb}', 'nbr88.m.cbTop': `  Lb = {Lb} m, Cb = {base}/1.4 = {Cb} (${w.topLoad})`,
  'nbr88.m.cap': `  ${w.cap}: Mn ≤ 1.50·W·fy = {Mn} kN·m (5.4.2.2)`,
  'nbr88.v.plate': '  λ = {lam}, kv = {kv}, λp = {lp}, λr = {lr} → Cv = {Cv}',
  'nbr88.i.torsionSmall': `  TSd/TRd = {t} ≤ 0.20: ${w.torsionSmall} (5.5.2.2)`,
  'nbr88.t.end': `  ${w.end} {end}, {id}`,
  'nbr88.refuse.length': w.length, 'nbr88.refuse.dimensions': w.dimensions, 'nbr88.refuse.shape': `${w.shape}: {shape}`, 'nbr88.refuse.ends': `${w.ends} (5.2.3)`,
  'nbr88.refuse.angleData': w.angleData, 'nbr88.refuse.angleEnds': `${w.angleEnds} (5.3.5.4)`, 'nbr88.refuse.angleRatio': `${w.angleRatio}: {ratio} > 1.7 (5.3.5.4.1)`,
  'nbr88.refuse.angleWall': `${w.angleWall}: b/t = {bt} > {lim} (5.3.5.4.1)`, 'nbr88.refuse.angleSlender': `${w.angleSlender}: {value} > 200 (5.3.5.4.1)`,
  'nbr88.refuse.connectorSpacing': `${w.connectorSpacing} (5.3.6)`, 'nbr88.refuse.connectorKind': `${w.connectorKind} (5.3.6)`, 'nbr88.refuse.connectorFar': `${w.connectorFar}: ℓ/rmin = {value} > {lim} (5.3.6)`,
  'nbr88.refuse.tubeWall': `${w.tubeWall}: D/t = {dt} > {lim}`, 'nbr88.refuse.webTooSlender': `${w.webTooSlender}: h/tw = {ht} > {lim} (E.1)`, 'nbr88.refuse.webArea': `${w.webArea}: ar = {ar} > 10 (E.2)`,
  'nbr88.refuse.channelWeb': `${w.channelWeb}: h/tw = {ht} > {lim}`, 'nbr88.refuse.teeWeak': `${w.teeWeak} (b/2tf = {lam}, 0.56·√(E/fy) = {lim})`, 'nbr88.refuse.torsionWall': `${w.torsionWall}: h/t > 260 (5.5.2.1.3)`,
  'nbr88.scope': w.scope,
  'nbr88.stab.title': w.stabTitle,
  'nbr88.stab.hint': w.stabHint,
  'nbr88.stab.class.small': w.swaySmall,
  'nbr88.stab.class.medium': w.swayMedium,
  'nbr88.stab.class.large': w.swayLarge,
  'nbr88.stab.used': w.stabUsed,
  'nbr88.stab.none': w.stabNone,
  'nbr88.stab.unstable': w.stabUnstable,
  'nbr88.stab.again': w.stabAgain,
  'joint.typ.check.webCrippling': w.crippling,
  'joint.typ.check.webBuckling': w.webBuckling,
  'joint.typ.check.base.friction': w.baseFriction,
  'joint.typ.assume.nbrAnchors': w.nbrAnchors,
  'joint.typ.assume.minimumForce': w.minimumForce,
  'bolt.minSpacing.nbr': w.boltSpacing,
  'bolt.minEdge.nbr': w.boltEdge,
  'weld.note.minimumFromThinner': w.weldThinner,
});
