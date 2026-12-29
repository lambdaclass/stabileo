import { describe, it, expect } from 'vitest';
import { fold, searchTutorials, type SearchEntry } from '../tutorial-search';

const entries: SearchEntry[] = [
  { id: 'basics-2d', title: 'Primeros pasos', desc: 'Abrir un ejemplo, calcularlo y ver los resultados.', body: 'El pórtico. Calcular.' },
  { id: 'modelling-2d', title: 'Dibujar una viga', desc: 'De un lienzo vacío a una viga calculada.', body: 'Nodos. La barra. Apoyos. <strong>Losa</strong> no.' },
  { id: 'pro-building', title: 'Edificio por plantas', desc: 'Plantas, ejes, columnas, vigas y losas.', body: 'Escaleras y rampas.' },
];

describe('searching the tutorials', () => {
  it('ignores case, accents and the markup inside the cards', () => {
    expect(fold('Pórtico <strong>Ñandú</strong>')).toBe('portico  nandu ');
    expect(searchTutorials(entries, 'PORTICO')).toEqual(['basics-2d']);
    expect(searchTutorials(entries, 'strong')).toEqual([]);
  });

  it('needs every word, and ranks a title over a description over the cards', () => {
    expect(searchTutorials(entries, 'viga')).toEqual(['modelling-2d', 'pro-building']);
    expect(searchTutorials(entries, 'losa')).toEqual(['pro-building', 'modelling-2d']);
    expect(searchTutorials(entries, 'losa escaleras')).toEqual(['pro-building']);
    expect(searchTutorials(entries, 'viga sismo')).toEqual([]);
  });

  it('lists everything, in order, for an empty query', () => {
    expect(searchTutorials(entries, '   ')).toEqual(['basics-2d', 'modelling-2d', 'pro-building']);
  });
});
