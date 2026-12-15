import { describe, expect, it } from 'vitest';

describe.concurrent('tests that finish in the same event-loop turn each get their afterEach drain resolved', () => {
  for (const name of ['first', 'second', 'third']) {
    it(`${name} test`, () => {
      expect(name).toBeTruthy();
    });
  }
});
