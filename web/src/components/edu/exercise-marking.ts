import { exerciseRevision, matchesExerciseRevision } from './exercise-variant';
import { assignedAnswers } from './exercise-questions';
import type { ElementForces } from '../../lib/engine/types';
import { t } from '../../lib/i18n';
import type { Variant } from './exercise-params';
import { asksMagnitude, evaluateAnswer, type EduExerciseSpec, type ReactionDof } from './exercise-spec';
import type { Submission, SubmittedAnswer } from './exercise-submission';
import { stressContext } from './exercise-stress';
import { readDisplayedReaction } from './edu-reactions';
import { isParametric, shapeAnswer, solveModel, specModelData, specNodeIds, studentSeed, variantOf } from './exercise-variant';
import { degreeOfSamples, gradeSketch } from './diagram-sketch';
import { sketchTruth } from './sketch-truth';
import { exerciseBars, freeBodyTruth, parseFreeBodyKey } from './free-body-step';

export function answerText(key: string | undefined, answer: string) {
  if (key === 'k' && ['isostatic', 'hyperstatic'].includes(answer)) return t(`edu.${answer}`);
  if (key?.startsWith('s:') && ['zero', 'constant', 'linear', 'quadratic', 'cubic'].includes(answer)) return t(`edu.shape.${answer}`);
  return answer;
}

export const TOLERANCE = 0.05;

export type Outcome = 'correct' | 'incorrect' | 'pending';

export interface EnteredNumber {
  value: number;
  halfWidth: number;
}

export function readEntered(raw: string): EnteredNumber | null {
  const digits = raw.trim().replace(/^[\u061c\u200e\u200f](?=[+-])/, '').replace(/[٠-٩۰-۹०-९]/g, ch => {
    const code = ch.charCodeAt(0);
    return String(code - (code >= 0x966 ? 0x966 : code >= 0x6f0 ? 0x6f0 : 0x660));
  });
  if (/^[+-]?[1-9]\d{0,2},\d{3}(?:e[+-]?\d+)?$/i.test(digits)) return null;
  const token = digits.replace(/[٫,]/, '.');
  const parts = /^[+-]?(?:\d+(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i.exec(token);
  if (!parts) return null;
  const value = Number(token);
  if (!Number.isFinite(value)) return null;
  const decimals = (parts[1] ?? parts[2] ?? '').length;
  return { value, halfWidth: decimals === 0 ? 0 : 0.5 * 10 ** (Number(parts[3] ?? 0) - decimals) };
}

export function readAnswer(raw: string): number | null {
  return readEntered(raw)?.value ?? null;
}

export function markDegree(raw: string, expected: number): Outcome {
  const value = readAnswer(raw);
  return !Number.isSafeInteger(value) ? 'pending' : value === expected ? 'correct' : 'incorrect';
}

const siUnitsPerAnswerUnit = new Map([
  ['kN', 1000], ['kN·m', 1000], ['MPa', 1_000_000], ['m³', 1],
]);

export function withinTolerance(student: number, correct: number, unit?: string): boolean {
  if (correct === 0) {
    const factor = unit === undefined ? undefined : siUnitsPerAnswerUnit.get(unit);
    return Math.abs(student) <= (factor === undefined ? 0 : Number.EPSILON / factor);
  }
  const abs = Math.abs(correct);
  if (student * correct < 0) return false;
  const tol = abs * TOLERANCE;
  return Math.abs(student - correct) <= tol;
}

export function markNumber(answer: string, correct: number | null, signed: boolean, unit?: string): Outcome {
  const v = readAnswer(answer);
  if (correct === null || !Number.isFinite(correct) || v === null) return 'pending';
  return (signed || v >= 0) && withinTolerance(v, signed ? correct : Math.abs(correct), unit) ? 'correct' : 'incorrect';
}

export interface RemarkedAnswer extends SubmittedAnswer {
  expected?: string;
  recorded: Outcome;
}

export interface Remark {
  answers: RemarkedAnswer[];
  variant: Variant | null;
  changed: number;
  seedMismatch: boolean;
}

/** The legajo wins over a carried seed: the seed is the part of a file a student could edit without it showing. */
export function submissionVariant(spec: EduExerciseSpec, sub: Submission): { which?: number | Variant; seedMismatch: boolean } {
  if (!isParametric(spec)) return { seedMismatch: false };
  if (sub.legajo) {
    const seed = studentSeed(spec.id, sub.legajo);
    return { which: seed, seedMismatch: sub.seed !== undefined && sub.seed !== seed };
  }
  if (sub.seed !== undefined) return { which: sub.seed, seedMismatch: false };
  if (sub.variant) return { which: sub.variant, seedMismatch: false };
  return { seedMismatch: false };
}

export function formatAnswer(value: number): string {
  const rounded = value.toFixed(2);
  return withinTolerance(Number(rounded), value) ? rounded : String(value);
}

const fixed = (v: number | null) => (v === null || !Number.isFinite(v) ? undefined : formatAnswer(v));

export function matchingSubmissionSpec(candidates: EduExerciseSpec[], sub: Submission): EduExerciseSpec | null {
  const matches = new Map<string, EduExerciseSpec>();
  for (const spec of candidates) {
    if (spec.id !== sub.exerciseId) continue;
    try {
      const resolved = variantOf(spec, submissionVariant(spec, sub).which);
      if (sub.exerciseRevision && !matchesExerciseRevision(resolved, sub.exerciseRevision)) continue;
      const revision = exerciseRevision(resolved);
      if (!matches.has(revision)) matches.set(revision, spec);
    } catch {
      if (!sub.exerciseRevision) return null;
    }
  }
  return matches.size === 1 ? matches.values().next().value ?? null : null;
}

/** Rebuilds the variant the submission was made against, solves it and marks every keyed answer again. Null when it cannot. */
export function remarkSubmission(spec: EduExerciseSpec, sub: Submission): Remark | null {
  if (spec.questionsOnly) return null;
  const { which, seedMismatch } = submissionVariant(spec, sub);
  if (isParametric(spec) && which === undefined) return null;
  let ex;
  try { ex = variantOf(spec, which); } catch { return null; }
  if (sub.exerciseRevision !== undefined && !matchesExerciseRevision(ex, sub.exerciseRevision)) return null;
  if (sub.answers.some(a => !a.key)) return null;
  const results = solveModel(ex.model, ex.solverType);
  if (typeof results === 'string') return null;
  const forces = results.elementForces as ElementForces[];
  const ctx = stressContext(ex.model.profile, ex.model.fy);
  const ids = specNodeIds(ex.model);
  const bars = exerciseBars(ex);
  const barTruth = bars.length ? freeBodyTruth(ex.model, bars, forces) : null;

  const mark = (a: SubmittedAnswer): { outcome: Outcome; expected?: string } | null => {
    const [kind, i, dof] = (a.key ?? '').split(':');
    const n = Number(i);
    switch (kind) {
      case 'r': {
        const s = ex.supports[n];
        if (!s) return null;
        const v = readDisplayedReaction(results, ids[s.nodeIndex] ?? null, dof as ReactionDof);
        return { outcome: markNumber(a.answer, v, true, a.unit), expected: fixed(v) };
      }
      case 'd':
      case 'c': {
        const q = kind === 'd' ? ex.diagramQuestions[n] : ex.characteristics[n];
        if (!q) return null;
        const v = evaluateAnswer(q.answer, forces, ctx);
        const magnitude = asksMagnitude(q.answer);
        return { outcome: markNumber(a.answer, v, !magnitude, a.unit), expected: fixed(magnitude && v !== null ? Math.abs(v) : v) };
      }
      case 'k': {
        const k = ex.kinematicQuestion;
        if (!k) return null;
        return { outcome: a.answer ? (a.answer === k.classification ? 'correct' : 'incorrect') : 'pending', expected: answerText(a.key, k.classification) };
      }
      case 'kd': {
        const k = ex.kinematicQuestion;
        if (!k) return null;
        const deg = k.classification === 'hyperstatic' ? k.degree : 0;
        if (deg === undefined) return null;
        return { outcome: markDegree(a.answer, deg), expected: String(deg) };
      }
      case 's': {
        const q = ex.diagramShapeQuestions?.[n];
        const shape = q ? shapeAnswer(q, forces) : null;
        if (!shape) return null;
        return { outcome: a.answer ? (a.answer === shape ? 'correct' : 'incorrect') : 'pending', expected: answerText(a.key, shape) };
      }
      case 'sk': {
        const q = ex.diagramSketchQuestions?.[n];
        const truth = q ? sketchTruth(q, results, specModelData(ex.model)) : null;
        if (!truth) return null;
        if (!a.sketch) return { outcome: 'pending', expected: t(`edu.sketch.power.${degreeOfSamples(truth)}`) };
        const v = gradeSketch(a.sketch, truth);
        return { outcome: v.curveOk && v.powersOk ? 'correct' : 'incorrect', expected: t(`edu.sketch.power.${degreeOfSamples(truth)}`) };
      }
      case 'fb': {
        const k = parseFreeBodyKey(a.key!);
        const v = k ? barTruth?.[k.bar]?.[k.end]?.[k.dof] ?? null : null;
        return v === null ? null : { outcome: markNumber(a.answer, v, true, a.unit), expected: fixed(v) };
      }
      default:
        return null;
    }
  };

  let changed = 0;
  const answers = assignedAnswers(ex, sub.answers).map((a): RemarkedAnswer => {
    // A submission is the student's own file or request: an outcome the solver did not mark again earns nothing.
    const checked = mark(a);
    const m = { expected: checked?.expected, outcome: a.revealed ? 'incorrect' as const : checked?.outcome ?? 'pending' as const };
    if (m.outcome !== a.outcome) changed++;
    return { ...a, outcome: m.outcome, expected: m.expected, recorded: a.outcome };
  });
  if (answers.some(a => a.expected === undefined)) return null;
  return { answers, variant: ex.variant ?? null, changed, seedMismatch };
}
