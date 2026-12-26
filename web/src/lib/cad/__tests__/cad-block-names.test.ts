import { describe, expect, it } from 'vitest';
import { nameWords, readBlockName } from '../block-names';

describe('door and window blocks by their names', () => {
  it.each([
    ['PUERTA 80', 'door'], ['PUERTA80', 'door'], ['puerta_doble', 'door'], ['D-DOOR', 'door'], ['DoorSingle', 'door'], ['door-90', 'door'],
    ['PTA 0.80', 'door'], ['PORTÓN', 'door'], ['Porta de abrir', 'door'], ['TÜR', 'door'],
    ['VENTANA', 'window'], ['Ventana corrediza 150', 'window'], ['WINDOW-150', 'window'], ['W_WINDOW_2', 'window'], ['JANELA', 'window'],
    ['FENÊTRE', 'window'], ['Ventanal', 'window'], ['WDW120', 'window'],
  ])('%s is a %s', (name, kind) => {
    expect(readBlockName(name)?.kind).toBe(kind);
  });

  it.each([
    'PUERTO', 'PUERTOLLANO', 'VENTILACION', 'VENTILADOR', 'VENTAS', 'DOORBELL', 'WINDOWSILL', 'PORTATIL', 'PORTAL', 'VENT-120',
    'WIN', 'DR-01', 'P80', 'MESA', 'CAMA', 'COL30', '*U12', '*D3', '', 'A$C7F2E1B0',
  ])('%s says nothing', (name) => {
    expect(readBlockName(name)).toBeNull();
  });

  it('a legend, a label or a view of a door or window is no opening in plan', () => {
    for (const name of ['LEYENDA PUERTA', 'PUERTA ELEVACION', 'WINDOW TAG', 'VENTANA-DETALLE', 'Door elevation', 'SIMBOLO VENTANA']) expect(readBlockName(name), name).toBeNull();
  });

  it('a French window is a door, said with less confidence', () => {
    expect(readBlockName('PUERTA-VENTANA')).toEqual({ kind: 'door', word: 'PUERTA+VENTANA', confidence: 'medium' });
    expect(readBlockName('PORTE-FENETRE')?.kind).toBe('door');
  });

  it('reads an anonymous name\'s attributes, never the anonymous name, and a legend attribute vetoes', () => {
    expect(readBlockName('BLK1', [{ tag: 'TIPO', value: 'PUERTA' }])?.kind).toBe('door');
    expect(readBlockName('*U4', [{ tag: 'TIPO', value: 'PUERTA' }])).toBeNull();
    expect(readBlockName('VENTANA', [{ tag: 'USO', value: 'LEYENDA' }])).toBeNull();
  });

  it('splits names at every boundary, accents dropped', () => {
    expect(nameWords('DoorSingle90cm')).toEqual(['DOOR', 'SINGLE', '90', 'CM']);
    expect(nameWords('PUERTA80_izq')).toEqual(['PUERTA', '80', 'IZQ']);
    expect(nameWords('Fenêtre-Ø120')).toEqual(['FENETRE', '120']);
  });

  it('never reads a width from the number in a name', () => {
    expect(readBlockName('PUERTA 80')).toEqual({ kind: 'door', word: 'PUERTA', confidence: 'high' });
  });
});
