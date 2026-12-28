import { describe, expect, it } from 'vitest';
import { reference, tally, verdict } from './measure';

describe.each(['reference-v1.json', 'reference-earlier.json'])('%s', (file) => {
  const cases = reference(file);

  it('no request is read as anything but what it states', () => {
    expect(cases.filter((c) => verdict(c) === 'misread' || verdict(c) === 'wrongly-read').map((c) => `${c.id} ${verdict(c)}: ${c.text}`)).toEqual([]);
  });

  it('what is read and what is left unread, by language and kind', () => {
    console.log(file, JSON.stringify(tally(cases)));
    console.log(cases.filter((c) => c.kind === 'valid' && verdict(c) === 'abstained').map((c) => `${c.id}: ${c.text}`).join('\n'));
  });
});
