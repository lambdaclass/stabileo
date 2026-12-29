/** Shear lag where a specification writes it otherwise than CIRSOC 301 D.3, whose net area the engine gives. */
import type { SteelSpec } from '../codes/argentina/cirsoc301';
import type { EngineMessage } from '../../codes/message';
import { line, note, round } from '../codes/brazil/nbr8800/section';
import type { EndNetArea, MemberEnd, TensionSectionInput } from './tension-connection';

/** A plate welded along both edges: AISC 360-16 and 360-22 Table D3.1 case 4, NBR 8800:2024 5.2.5-d. */
export const weldedPlateLag = (l: number, w: number, t: number): number => 3 * l * l / (3 * l * l + w * w) * (1 - t / (2 * l));

const PLATE_FORMULA: ReadonlySet<SteelSpec> = new Set<SteelSpec>(['aisc360-22', 'cythye-2018', 'sni1729-2020', 'nbr8800-2024']);

interface EndResult { at: MemberEnd; result: EndNetArea }

function endArea(section: TensionSectionInput, r: EndNetArea, spec: SteelSpec): { Ae: number; steps: EngineMessage[] } {
  const plate = r.clause === 'D.3.5' && r.L !== undefined;
  if (plate) {
    const [w, t] = [Math.max(section.h!, section.b!), Math.min(section.h!, section.b!)], Ct = weldedPlateLag(r.L!, w, t), Ae = Ct * r.Ag;
    return { Ae, steps: [line(spec === 'nbr8800-2024' ? 'Ct' : 'U', `3·ℓ²/(3·ℓ² + w²)·(1 − t/(2·ℓ)), ℓ = ${round(r.L! * 1e3, 0)} mm, w = ${round(w * 1e3, 0)} mm`, Ct), line('Ae', `${round(Ct)}·Ag`, Ae * 1e6, 'mm²', 0)] };
  }
  if (spec !== 'nbr8800-2024') return { Ae: r.Ae, steps: r.messages };
  const lagged = r.xBar !== undefined && r.L !== undefined && r.L > 0;
  // 5.2.5 has no 0.90 cap on 1 − ec/ℓc; `U` still carries its floor Ac/Ag.
  const Ct = lagged ? Math.max(r.U, 1 - r.xBar! / r.L!) : r.U, Ae = lagged ? Ct * r.An : r.Ae;
  return { Ae, steps: [
    line('An', '5.2.4', r.An * 1e6, 'mm²', 0),
    line('Ct', lagged ? `1 − ec/ℓc ≥ Ac/Ag, ec = ${round(r.xBar! * 1e3, 1)} mm, ℓc = ${round(r.L! * 1e3, 0)} mm` : '5.2.5', r.An > 0 ? Ae / r.An : 0),
    line('Ae', 'Ct·An', Ae * 1e6, 'mm²', 0),
  ] };
}

/** The effective area over the ends by `spec`; null when D.3's own stands. */
export function shearLagBySpec(section: TensionSectionInput, ends: readonly EndResult[], spec: SteelSpec | undefined): { Ae: number; steps: string[]; messages: EngineMessage[] } | null {
  if (!spec || !PLATE_FORMULA.has(spec)) return null;
  if (spec !== 'nbr8800-2024' && !ends.some((e) => e.result.clause === 'D.3.5')) return null;
  const read = ends.map((e) => ({ e, ...endArea(section, e.result, spec) }));
  return {
    Ae: Math.min(...read.map((x) => x.Ae)), steps: [],
    messages: read.flatMap((x) => [note('t.end', { id: x.e.at.elementId, end: x.e.at.end.toUpperCase() }), ...x.steps]),
  };
}
