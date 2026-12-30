/** A member checked by NBR 8800:2024's own module (`codes/brazil/nbr8800`), as sheet rows. */
import { fromVerifStatus, type CheckRow } from '../../design-contract';
import type { EngineMessage } from '../../codes/message';
import type { SteelStatus, SteelVerification } from '../codes/argentina/cirsoc301';
import { NBR8800_CODE } from './nbr8800';

interface Ran { ratio: number; status: SteelStatus; clauseRef?: string; messages?: readonly EngineMessage[] }
type Combo = { comboName: string; t?: number };

const COMBINED: Readonly<Record<string, string>> = {
  '5.5.1.2-a': 'NSd/NRd + (8/9)·(Mx,Sd/Mx,Rd + My,Sd/My,Rd) ≤ 1',
  '5.5.1.2-b': 'NSd/(2·NRd) + (Mx,Sd/Mx,Rd + My,Sd/My,Rd) ≤ 1',
  '5.5.2.1': 'TSd ≤ TRd',
  '5.5.2.2': '(NSd/NRd + MSd/MRd) + (VSd/VRd + TSd/TRd)² ≤ 1',
  '5.5.2.3': 'NSd/NRd + Mx,Sd/Mx,Rd + My,Sd/My,Rd ≤ 1',
};

export function nbr8800NativeRows(v: SteelVerification): CheckRow[] {
  const g = v.governingCombos;
  const base = (c: Ran, clause: string, kind: string, title: string, formula: string, at?: Combo): CheckRow => ({
    code: NBR8800_CODE, edition: '2024', clause: c.clauseRef || clause, title, titleKey: `steelSheet.check.${kind}`, formula, inputs: [],
    ...(c.status === 'held' ? { status: 'unsupported' as const, ratio: null } : { status: fromVerifStatus(c.status), ratio: c.ratio }),
    ...(at ? { combination: at.comboName } : {}), ...(at?.t !== undefined ? { location: `t = ${at.t.toFixed(3)}` } : {}),
    ...(c.messages?.length ? { derivationMessages: c.messages } : {}),
  });
  const row = (c: Ran, demand: number, capacity: number, unit: string, clause: string, kind: string, title: string, sd: string, rd: string, at?: Combo): CheckRow => ({
    ...base(c, clause, kind, title, `${sd} ≤ ${rd}`, at), demand: Math.abs(demand), unit,
    ...(c.status === 'held' ? {} : { capacity }),
    inputs: [{ symbol: sd, value: Math.abs(demand), unit }, ...(c.status === 'held' ? [] : [{ symbol: rd, value: capacity, unit }])],
  });
  const out: CheckRow[] = [];
  if (v.tension) out.push(row(v.tension, v.tension.Pu, v.tension.phiPn, 'kN', '5.2.2', 'tension', 'Tension', 'Nt,Sd', 'Nt,Rd', g?.tension ?? g?.axial));
  if (v.compression) out.push(row(v.compression, v.compression.Pu, v.compression.phiPn, 'kN', '5.3.2', 'compression', 'Compression', 'Nc,Sd', 'Nc,Rd', g?.compression ?? g?.axial));
  out.push(row(v.flexureZ, v.flexureZ.Mu, v.flexureZ.phiMn, 'kN·m', '5.4.2', 'flexureStrong', 'Flexure, strong axis', 'Mx,Sd', 'Mx,Rd', g?.flexure));
  if (v.flexureY) out.push(row(v.flexureY, v.flexureY.Mu, v.flexureY.phiMn, 'kN·m', '5.4.2', 'flexureWeak', 'Flexure, weak axis', 'My,Sd', 'My,Rd', g?.flexureY));
  out.push(row(v.shear, v.shear.Vu, v.shear.phiVn, 'kN', '5.4.3', 'shear', 'Shear', 'VSd', 'VRd', g?.shear));
  if (v.shearWeak) out.push(row(v.shearWeak, v.shearWeak.Vu, v.shearWeak.phiVn, 'kN', '5.4.3.5', 'shear', 'Shear, weak axis', 'Vx,Sd', 'Vx,Rd', g?.shearWeak));
  if (v.interaction) out.push(base(v.interaction, '5.5.1.2', 'interaction', 'Axial and flexure', COMBINED[v.interaction.clauseRef ?? ''] ?? COMBINED['5.5.1.2-b']!, g?.interaction));
  return out;
}
