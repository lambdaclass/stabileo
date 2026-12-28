import { expect, it } from 'vitest';
import { chileanCommune } from '../site/places';

it('reads the commune, not the region of the same name written before it', () => {
  expect(chileanCommune('Los Lagos, Puerto Montt')).toBe('Los Lagos/Puerto Montt');
  expect(chileanCommune('Viña del Mar, Valparaíso')).toBe('Valparaíso/Viña del Mar');
  expect(chileanCommune('Valparaíso')).toBe('Valparaíso/Valparaíso');
  expect(chileanCommune('Los Lagos, Los Ríos')).toBe('Los Ríos/Los Lagos');
  expect(chileanCommune('Lima')).toBeUndefined();
});
