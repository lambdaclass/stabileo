/**
 * The steel sheets' keys whose right translation is the English text, by language, kept apart from
 * the shared lists so that edits to those never meet these; `withSteelSame` adds them, and the AISC
 * wording that reads as the English (`withA360Same`), to a language's shared list.
 */
import { withA360Same } from '../steel/a360';

type SteelLang = 'de' | 'fr' | 'hu' | 'it' | 'nl' | 'tr';

const STEEL_SAME: Record<SteelLang, readonly string[]> = {
  de: [
    'steelSheet.bracing.lb',
    'steelSheet.deflection.read',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.col.axial',
    'steelSheet.col.shear',
    'steelSheet.col.interaction',
    'steelSheet.picker.weight',
    'steelSheet.filter',
    'steelSheet.cut.withWaste',
    'steelSheet.dd.weldL',
  ],
  fr: [
    'steelSheet.bracing.lb',
    'steelSheet.deflection.read',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.col.axial',
    'steelSheet.col.shear',
    'steelSheet.col.interaction',
    'steelSheet.picker.weight',
    'steelSheet.country.EU',
    'steelSheet.check.compression',
    'steelSheet.fix.total',
    'steelSheet.cut.withWaste',
    'steelSheet.cut.total',
    'steelSheet.dd.unify',
    'steelSheet.dd.weldL',
    'steelSheet.order.net',
  ],
  hu: [
    'steelSheet.bracing.lb',
    'steelSheet.deflection.read',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.col.axial',
    'steelSheet.col.shear',
    'steelSheet.col.interaction',
    'steelSheet.picker.weight',
    'steelSheet.cut.withWaste',
    'steelSheet.dd.weldL',
  ],
  it: [
    'steelSheet.bracing.lb',
    'steelSheet.deflection.read',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.col.axial',
    'steelSheet.col.shear',
    'steelSheet.col.interaction',
    'steelSheet.picker.weight',
    'steelSheet.country.AR',
    'steelSheet.count.incomplete',
    'steelSheet.cut.withWaste',
    'steelSheet.dd.weldL',
  ],
  nl: [
    'steelSheet.bracing.lb',
    'steelSheet.col.axial',
    'steelSheet.col.interaction',
    'steelSheet.col.shear',
    'steelSheet.cut.withWaste',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.deflection.read',
    'steelSheet.filter',
    'steelSheet.picker.weight',
    'steelSheet.dd.weldL',
    'steelSheet.unify.criteria',
  ],
  tr: [
    'steelSheet.bracing.lb',
    'steelSheet.deflection.read',
    'steelSheet.deflection.limit',
    'steelSheet.deflection.ratio',
    'steelSheet.col.axial',
    'steelSheet.col.shear',
    'steelSheet.col.interaction',
    'steelSheet.picker.weight',
    'steelSheet.dd.weldL',
    'steelSheet.order.net',
  ],
};

export function withSteelSame(list: readonly string[], lang: SteelLang): string[] {
  return withA360Same([...list, ...STEEL_SAME[lang]], lang);
}
