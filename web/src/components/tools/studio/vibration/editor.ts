import type { SolverInput } from '../../../../lib/engine/types';
import type { EditorOptions } from '../../share';
import { STEEL, type Section } from '../kit/catalog';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { massOf, vibrationModel } from './solve';
import type { VibrationState } from './state';

/** m/s², with which the editor turns a unit weight into a mass. */
const EDITOR_GRAVITY = 9.81;
/** The editor divides each again when it looks for modes. */
const BARS = 4;

/** The beam as the editor opens it. What it carries is a load and also part of the weight of its material, so that its modes are the ones of the tool. */
export function vibrationForEditor(s: VibrationState, section: Section): { model: SolverInput; options: EditorOptions } {
  const steel = steelOf(STEEL[s.code].beam, section), rho = massOf(s, section) / section.a * EDITOR_GRAVITY / 1000;
  return { model: vibrationModel(s, section, BARS), options: { sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, { ...steel, rho }]]) } };
}
