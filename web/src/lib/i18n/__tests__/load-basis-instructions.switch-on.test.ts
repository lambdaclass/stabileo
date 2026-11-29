import { expect, it } from 'vitest';
import en from '../locales/en';
import es from '../locales/es';
import pt from '../locales/pt';
import de from '../locales/de';
import fr from '../locales/fr';
import hu from '../locales/hu';
import tr from '../locales/tr';
import zh from '../locales/zh';

const languages = [
  [en, 'terrain roughness', 'nearly horizontal'],
  [es, 'rugosidad del terreno', 'casi horizontales'],
  [pt, 'rugosidade do terreno', 'quase horizontais'],
  [de, 'Geländerauigkeit', 'annähernd horizontale'],
  [fr, 'rugosité du terrain', 'presque horizontaux'],
  [hu, 'terep érdessége', 'közel vízszintes'],
  [tr, 'arazi pürüzlülüğüne', 'yataya yakın'],
  [zh, '地形粗糙度', '近水平'],
] as const;

it.skip.each([
  ['loads.ec.reduction.alphaA', /A, B: αA = min\(1; r\).*C, D: αA = max\(0[.,]6; min\(1; r\)\)/],
  ['loads.asce7.seismic.derivation.cs', /max\(0[.,]044·SDS·Ie; 0[.,]01\) = \{min\}/],
  ['loads.tr.seismic.derivation.vertical', /\(4\.11\) G \+ \{kv\}·G.*\(4\.12\) 0[.,]9G − \{kv\}·G/],
  ['loads.tr.seismic.note.verticalElements', /DTS 1, 1a, 2, 2a/],
] as const)('known wrong result: #2670 — %s gives the applicable bounds and conditions', (key, expression) => {
  for (const [dictionary] of languages) expect(dictionary[key]).toMatch(expression);
});

it.skip('known wrong result: #2670 — roof snow exposure refers to the surrounding terrain', () => {
  for (const [dictionary, terrain] of languages) expect(dictionary['loads.asce7.snow.assumption.ce']).toContain(terrain);
});

it.skip.each(['loads.ec.seismic.verticalWhole', 'loads.ec.seismic.verticalOff', 'loads.ec.ui.verticalAbove'])(
  'known wrong result: #2670 — %s includes nearly horizontal members', key => {
    for (const [dictionary, , orientation] of languages) expect(dictionary[key]).toContain(orientation);
  },
);

it.skip('known wrong result: #2670 — the assembly occupancy label includes dormitories, sports facilities and cinemas', () => {
  for (const use of ['学生宿舍', '体育设施', '电影院']) expect(zh['loads.tr.seismic.use.assembly']).toContain(use);
});
