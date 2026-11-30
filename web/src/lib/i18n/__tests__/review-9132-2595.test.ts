import { expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const italian = allDictFor('it');

it('names the composite As/Ag check a minimum steel percentage, not a steel web', () => {
  expect(italian['check.composite.steelRatio']).toBe('Percentuale minima di acciaio');
});

it.each([
  'beamSkin.title',
  'beamSkin.none',
  'beamSkin.add',
  'beamSkin.remove',
  'plan.det.beam-skin.t',
])('calls beam side-face bars skin reinforcement in %s, never wall reinforcement', (key) => {
  expect(italian[key]).toMatch(/di pelle/);
  expect(italian[key]).not.toMatch(/di parete/);
});

it.each(['fx.note.creepAnnexB', 'otherCodes.coverage.ec3'])('translates Annex B as Allegato B in %s', (key) => {
  expect(italian[key]).toMatch(/Allegato B/);
  expect(italian[key]).not.toMatch(/Annex/);
});

it('translates Tabla 22.4.2.1 as Tabella', () => {
  const text = italian['design.reason.insufficiency.axialCapacityAtMaxSteel'];
  expect(text).toMatch(/Tabella 22\.4\.2\.1/);
  expect(text).not.toMatch(/Tabla/);
});

it('the plane DSM banner names the X–Z plane degrees of freedom ux, uz, θy', () => {
  expect(italian['dsm.mode2dBanner3dof']).toContain('(ux, uz, θy)');
});

it('the column face-bar limit names bars per face, not beam skin reinforcement', () => {
  expect(italian['design.batch.perFaceOutOfRange']).toMatch(/^Barre di faccia per lato \{perFace\}/);
  expect(italian['design.batch.perFaceOutOfRange']).not.toMatch(/di pelle/);
});

it.fails.each(['steps.deformation.req.constraints'])('known wrong result: #2595 — %s names internal constraints, not the supports every model has', (key) => {
  expect(italian[key]).toContain('vincoli interni o connettori');
});
