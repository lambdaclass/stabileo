import type { GradeEntry } from '../../grades/catalogue';
import type { GeneratorMaterial } from './emit';

/**
 * The generated members' material from a catalogued grade. `fy` and `fu` are the headline values,
 * the first thickness band: the generator places profiles and does not size them.
 */
export function gradeMaterial(grade: GradeEntry): GeneratorMaterial {
  return { name: grade.designation, e: grade.eMPa, nu: grade.nu, rho: grade.rhoKNM3, fy: grade.fyMPa, fu: grade.fuMPa, gradeId: grade.id };
}
