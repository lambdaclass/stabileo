import { expect, it } from 'vitest';
import de from '../locales/steel/de';
import en from '../locales/steel/en';
import es from '../locales/steel/es';
import fr from '../locales/steel/fr';
import hu from '../locales/steel/hu';
import pt from '../locales/steel/pt';
import tr from '../locales/steel/tr';
import zh from '../locales/steel/zh';

const strict: [string, Record<string, string>, RegExp][] = [
  ['de', de, /strikt zwischen −1 und 0,5/],
  ['en', en, /strictly between −1 and 0\.5/],
  ['es', es, /estrictamente mayor que −1 y menor que 0,5/],
  ['fr', fr, /strictement compris entre −1 et 0,5/],
  ['hu', hu, /szigorúan −1 és 0,5 közé/],
  ['pt', pt, /maior que −1 e menor que 0,5/],
  ['tr', tr, /−1’den büyük ve 0,5’ten küçük/],
  ['zh', zh, /严格介于 −1 和 0\.5 之间/],
];

it.skip.each(strict)('known wrong result: #2491 excludes both Poisson endpoints in %s', (_, dict, bounds) => {
  expect(dict['material.custom.badNu']).toMatch(bounds);
});
