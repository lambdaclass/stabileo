import { describe, expect, it } from 'vitest';
import { defaultRegulations, migrateRegulations } from '../roles';

describe('a file saved without codes opens on the ones it was generated with', () => {
  it('the stored stack of a project with none is the Argentine one it always had, whatever the reader\'s country', () => {
    expect(migrateRegulations(null).stored.roles).toEqual(defaultRegulations());
    expect(defaultRegulations().basis.adapterId).toBe('cirsoc101-2025-basis');
  });
});
