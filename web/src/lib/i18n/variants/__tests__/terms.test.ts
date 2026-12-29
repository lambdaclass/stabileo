import { describe, expect, it } from 'vitest';
import { applyTermRules } from '../concepts';
import { variantOverlays } from '../build';
import { TERM_FIXES, VARIANT_TERMS } from '../terms';
import es from '../../locales/es';

const overlays = variantOverlays();
const base = es as Record<string, string>;
const peru = VARIANT_TERMS['es-PE'];
const mexico = VARIANT_TERMS['es-MX'];
const spain = VARIANT_TERMS['es-ES'];

describe('the terms of each country\'s codes', () => {
  it('replace a word only where the English entry is about that concept', () => {
    expect(applyTermRules('Corte en el alma', 'Web shear', peru)).toBe('Cortante en el alma');
    expect(applyTermRules('Corte A–A', 'Section A–A', peru)).toBe('Corte A–A');
    expect(applyTermRules('Flecha del vano', 'Span deflection', peru)).toBe('Deflexión del vano');
    expect(applyTermRules('4 m de flecha', 'a 4 m rise', peru)).toBe('4 m de flecha');
    expect(applyTermRules('Tabique liviano', 'Light partition wall', peru)).toBe('Tabique liviano');
    expect(applyTermRules('Tabiques y muros', 'Walls', peru)).toBe('Tabiques y muros');
  });

  it('carry the new noun\'s gender to the words beside it', () => {
    expect(applyTermRules('La armadura inferior X necesaria y mínima', 'Required reinforcement', peru)).toBe('El refuerzo inferior X necesario y mínimo');
    expect(applyTermRules('Falta de la armadura colocada en cada cara', 'reinforcement', peru)).toBe('Falta del refuerzo colocado en cada cara');
    expect(applyTermRules('ninguna de las armaduras, con la mayor armadura y las dos armaduras', 'reinforcement', peru)).toBe('ninguno de los refuerzos, con el mayor refuerzo y los dos refuerzos');
    expect(applyTermRules('la segunda columna, la próxima columna y una sola columna', 'columns', spain)).toBe('el segundo pilar, el próximo pilar y un solo pilar');
    expect(applyTermRules('Todos los esfuerzos internos', 'All internal forces', peru)).toBe('Todas las fuerzas internas');
    expect(applyTermRules('{n} columna(s) y cabriadas', '{n} column(s) and trusses', spain)).toBe('{n} pilar(es) y cabriadas');
  });

  it('leave the verb «flechar» and the columns of a table, a sheet or a matrix alone', () => {
    expect(overlays['es-CO']['float.thermalGradientTip'] ?? 'se flecha').toContain('se flecha');
    const data = /^(?:xls\.(?!err\.duplicatePhysicalColumn)|csvSections\.|dsm\.step2\.why|fm\.mx\.hinges|pro\.paste|pro\.shellTableLegend|pro\.th\.|project\.importHelp|shellFaces\.note|tables\.|svc\.engine|design\.forcesReport\.(?:magnitudes|note)|conn\.gap\.torsion|seismic\.assumed\.groupCAsB|profileTable\.)/;
    expect(Object.entries(overlays['es-ES']).filter(([key, text]) => data.test(key) && /pilar/i.test(text)).map(([key]) => key)).toEqual([]);
    expect(overlays['es-ES']['footing.run.noColumn']).toContain('pilar');
    expect(overlays['es-ES']['ex.pro-canopy-toll.purpose']).toContain('una fila de pilares');
  });

  it('do not chain: México\'s tracción is tensión and its tensión is esfuerzo', () => {
    expect(applyTermRules('Tensión de tracción en el ala', 'Tension stress in the flange', mexico)).toBe('Esfuerzo de tensión en el patín');
  });

  it('leave placeholders and code alone', () => {
    expect(applyTermRules('{armadura} `armadura` armadura', 'reinforcement', peru)).toBe('{armadura} `armadura` refuerzo');
  });

  it('reach the interface each engineer reads', () => {
    expect(overlays['es-PE']['results.shearYTooltip']).toBe('Cortante en Y (Vy)');
    expect(overlays['es-CL']['results.shearYTooltip']).toBeUndefined();
    expect(overlays['es-EC']['results.shearYTooltip']).toBe('Cortante en Y (Vy)');
    expect(overlays['es-MX']['memo.qty.bolts']).toBe('Tornillos');
    expect(overlays['es-CL']['memo.qty.bolts']).toBe('Pernos');
    expect(overlays['es-ES']['memo.kind.column']).toBe('Pilar');
    expect(overlays['es-ES']['fdn.kind.pileCap']).toBe('Encepado');
    expect(overlays['es-ES']['footing.general.noPiles']).toContain('El encepado {footing}');
    expect(Object.entries(overlays['es-ES']).filter(([k, v]) => k.startsWith('bridge.') && /encepado/i.test(v as string))).toEqual([]);
  });

  it('never leave an article or an adjacent adjective in the old gender', () => {
    const wrong: Record<string, RegExp> = {
      'es-PE': /\b(?:[Ll]as?|[Uu]nas?|[Ee]stas?|ninguna(?: de los?)?|ambas|otra|[Ll]a (?:mayor|menor|segunda|próxima|última)|[Ll]as dos|una solo) (?:refuerzos?|esfuerzos?)\b|\b(?:[Ll]os|[Ee]l|[Uu]n|del|al) fuerzas?\b|\brefuerzos? \p{L}+[ai]das?\b/u,
      'es-CO': /\b(?:[Ll]as?|[Uu]nas?|[Ee]stas?|ninguna(?: de los?)?|ambas|otra|[Ll]a (?:mayor|menor|segunda|próxima|última)|[Ll]as dos|una solo) (?:refuerzos?|esfuerzos?)\b|\b(?:[Ll]os|[Ee]l|[Uu]n|del|al) fuerzas?\b/u,
      'es-MX': /\b(?:[Ll]as?|[Uu]nas?|[Ee]stas?|ninguna(?: de los?)?|ambas|otra|[Ll]a (?:mayor|menor|segunda|próxima|última)|[Ll]as dos|una solo) (?:refuerzos?|esfuerzos?|patín|patines|largueros?)\b|\b(?:[Ll]os|[Ee]l|[Uu]n|del|al) fuerzas?\b/u,
      'es-ES': /\b(?:[Ll]as?|[Uu]nas?|[Ee]stas?|ninguna(?: de los?)?|ambas|otra|[Ll]a (?:mayor|menor|segundo|próximo|último)|[Ll]as dos|una solo) pilar(?:es)?\b|\bpilar(?:es)? \p{L}+[ai]das\b/u,
    };
    for (const [id, pattern] of Object.entries(wrong)) {
      expect(Object.entries(overlays[id]).filter(([, text]) => pattern.test(text)).map(([key]) => key), id).toEqual([]);
    }
    for (const overlay of Object.values(overlays)) for (const text of Object.values(overlay)) expect(text).not.toMatch(/\bcado\b/);
  });

  it('need every fix that is listed', () => {
    const texts = Object.values(overlays).flatMap((overlay) => Object.values(overlay)).join('\n');
    expect(Object.values(TERM_FIXES).flat().filter(([, right]) => !texts.includes(right))).toEqual([]);
  });

  it('fix agreement only where the noun changed', () => {
    const key = 'ex.pro-elevated-steel-tank.desc';
    expect(overlays['es-ES'][key]).toContain('tangentes, arriostrados');
    expect(overlays['es-MX'][key] ?? base[key]).toContain('tangentes, arriostradas');
  });
});
