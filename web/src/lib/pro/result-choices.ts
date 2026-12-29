import { TWO_D_INTERNAL_FORCE_LABELS as F2D } from '../geometry/coordinate-system';

/** A result a solved model can show: the ribbon's results menu and the results panel list the same ones, in this order. */
export interface ResultChoice {
  id: string;
  labelKey: string;
  /** A symbol, not translated: N, My, Vz. */
  label?: string;
  icon: string;
  rotate?: number;
  diagram: string;
}

export const RESULT_CHOICES: readonly ResultChoice[] = [
  { id: 'none', labelKey: 'ribbon.noDiagram', icon: 'none', diagram: 'none' },
  { id: 'deformed', labelKey: 'ribbon.deformed', icon: 'deformed', diagram: 'deformed' },
  { id: 'axial', label: F2D.axial, labelKey: 'ribbon.nameAxial', icon: 'axial', diagram: 'axial' },
  { id: 'momentY', label: 'My', labelKey: 'ribbon.nameMomentY', icon: 'moment', diagram: 'momentY' },
  { id: 'shearZ', label: 'Vz', labelKey: 'ribbon.nameShearZ', icon: 'shear', diagram: 'shearZ' },
  { id: 'momentZ', label: 'Mz', labelKey: 'ribbon.nameMomentZ', icon: 'moment', rotate: 90, diagram: 'momentZ' },
  { id: 'shearY', label: 'Vy', labelKey: 'ribbon.nameShearY', icon: 'shear', rotate: 90, diagram: 'shearY' },
  { id: 'torsion', label: 'T', labelKey: 'ribbon.nameTorsion', icon: 'torsion', diagram: 'torsion' },
  { id: 'stress', labelKey: 'pro.varStress', icon: 'stress', diagram: 'colorMap' },
];

/** Which choice the screen shows; null when it shows something else (a mode shape, another colour map). */
export function currentResultChoice(diagram: string, colorMapKind: string): string | null {
  if (diagram === 'colorMap') return colorMapKind === 'stress' ? 'stress' : null;
  return RESULT_CHOICES.some((c) => c.id !== 'stress' && c.diagram === diagram) ? RESULT_CHOICES.find((c) => c.diagram === diagram)!.id : null;
}
