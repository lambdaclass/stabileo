import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const stop = 'totdat zowel de steunposities als het momentdiagram van het werkelijke segment voor dezelfde combinatie bekend zijn.';

it.each([
  'docs/releases/v0.6.1.nl.md',
  'web/src/lib/blog/translations/nl/safety-advisories.ts',
  'web/src/lib/blog/translations/nl/stabileo-0-6-1.ts',
])('%s keeps Cb = 1 until both the brace positions and the moment diagram are known', (path) => {
  const text = readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
  expect(text).toContain(stop);
  expect(text).not.toContain('zolang de steunposities en het momentdiagram');
});

it.each([
  'docs/releases/v0.6.0.nl.md',
  'docs/releases/v0.6.1.nl.md',
  'docs/releases/v0.6.2.nl.md',
  'web/src/lib/blog/translations/nl/stabileo-0-6-0.ts',
  'web/src/lib/blog/translations/nl/stabileo-0-6-1.ts',
])('%s forbids entering a missing design demand as zero', (path) => {
  const text = readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
  expect(text).toContain('een ontbrekende snedekracht of een ontbrekend moment mag je in een ontwerptoetsing niet als nul aannemen.');
  expect(text).not.toContain('geen nulbelasting');
});

const multicell: [string, string, number][] = [
  ['web/src/lib/blog/posts/torsion-theories.ts', 'requiere el flujo de corte de cada celda', 1],
  ['web/src/lib/blog/posts/torsion-theories.ts', 'needs the shear flow of each cell', 1],
  ['web/src/lib/blog/posts/torsion-theories.ts', 'exige o fluxo de cisalhamento de cada célula', 1],
  ['web/src/lib/blog/translations/de/torsion-bredt-saint-venant.ts', 'erfordern den Schubfluss jeder Zelle', 2],
  ['web/src/lib/blog/translations/fr/torsion-bredt-saint-venant.ts', 'exige le flux de cisaillement de chaque cellule', 2],
  ['web/src/lib/blog/translations/hu/torsion-bredt-saint-venant.ts', 'minden cella nyírási folyamát meg kell határozni', 2],
  ['web/src/lib/blog/translations/tr/torsion-bredt-saint-venant.ts', 'her hücrenin kayma akışı ayrıca bulunmalıdır', 2],
  ['web/src/lib/blog/translations/zh/torsion-bredt-saint-venant.ts', '多室截面需要求出每个室的剪力流', 2],
  ['web/src/lib/blog/translations/nl/torsion-bredt-saint-venant.ts', 'een meercellige doorsnede vraagt de schuifstroom van elke cel', 1],
];

it.each(multicell)('%s limits Bredt to one thin-walled closed cell (%s)', (path, phrase, count) => {
  const text = readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
  expect(text.split(phrase).length - 1).toBe(count);
  expect(text).not.toMatch(/form a closed circuit\?|forma un circuito cerrado\?|forma um circuito fechado\?|geschlossenen Umlauf\?|forme-t-elle un circuit fermé|Zárt kört alkot|kapalı bir devre oluşturuyor|是否构成闭合回路|Für geschlossene dünnwandige Querschnitte\.|Pour les sections fermées à parois minces\.|Zárt, vékony falú keresztmetszetekre\.|Kapalı ince cidarlı kesitler için\.|适用于闭口薄壁截面。|Voor gesloten dunwandige doorsneden\./);
});

it('Dutch SA-2026-071 checks every applicable active combination before choosing the governing one', () => {
  const text = readFileSync(new URL('../translations/nl/safety-advisories.ts', import.meta.url), 'utf8');
  expect(text).toContain('van elke van toepassing zijnde actieve combinatie voordat je de maatgevende kiest');
  expect(text).not.toContain('momenten uit de maatgevende combinatie (#2096)');
});

it('Chinese flexure article says minimum steel often governs at low design moments, not always', () => {
  const text = readFileSync(new URL('../translations/zh/verificacion-flexion-cirsoc-201.ts', import.meta.url), 'utf8');
  expect(text).toContain('设计弯矩较小时它往往起控制作用');
  expect(text).not.toContain('它总是被达到');
});

it('SA-2026-092 limits the passing check to the cancelling fibre in es, en and pt', () => {
  const text = readFileSync(new URL('../posts/safety-advisories.ts', import.meta.url), 'utf8');
  for (const phrase of ['la verificación de la sección tiene que incluirla', 'the section check must include that fibre', 'a verificação da seção precisa incluí-la']) {
    expect(text).toContain(phrase);
  }
});

const dutchPosts = import.meta.glob<{ default: { blocks?: { k: string; rows?: string[][] }[] } }>('../translations/nl/*.ts', { eager: true });

it.each(Object.keys(dutchPosts))('%s writes numeric table cells with a Dutch decimal comma', (path) => {
  const cells = (dutchPosts[path].default.blocks ?? []).flatMap(b => b.k === 'table' ? (b.rows ?? []).flat() : []);
  expect(cells.filter(cell => /^[−-]?\d+\.\d+(\s?\S{0,4})?$/.test(cell))).toEqual([]);
});

it('the Dutch 0.4.0 notes keep heavy cables as a limitation to verify independently', () => {
  const text = readFileSync(new URL('../../../../../docs/releases/v0.4.0.nl.md', import.meta.url), 'utf8');
  expect(text).not.toContain('Dit beantwoordt de 0.3.0-beperking');
  expect(text).not.toContain('behalve zware kabels');
  expect(text).toContain('Controleer de trekkracht in zware kabels onafhankelijk, inclusief het eigengewicht.');
});

it.each([
  'docs/releases/v0.6.0.nl.md',
  'web/src/lib/provenance/result-change-translations/nl.json',
  'web/src/lib/blog/translations/nl/stabileo-0-6-0.ts',
])('%s says the solver refuses invalid contacts and keeps the range of the mass matrix', (path) => {
  const text = readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
  expect(text).toContain('De solver weigert ongeldige bevroren contacten en analyses die kabels als staven behandelen');
  expect(text).toContain('Modale analyse behoudt het bereik van de massamatrix');
  expect(text).not.toMatch(/fysieke massabereik|kabelstaaf\w* worden achtergehouden/);
});
