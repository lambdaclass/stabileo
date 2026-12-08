<script lang="ts">
  import { untrack } from 'svelte';
  import { saveFile } from '../../lib/export/save-file';
  import { resultsStore } from '../../lib/store';
  import type { EduExercise, DiagramShape } from './exercises';
  import { t, tp } from '../../lib/i18n';
  import { eduStore } from './edu-store.svelte';
  import { reactionDofLabel, readSupportReaction, type ReactionDof } from './edu-reactions';
  import type { SolveTimings } from '../../lib/engine/types';
  import {
    toSubmissionFile, handInCode, issuedCode, type IssuedCode,
    type Submission, type SubmittedAnswer,
  } from './exercise-submission';
  import DiagramSketch from './DiagramSketch.svelte';
  import SubmissionReview from './SubmissionReview.svelte';
  import {
    emptySketch, gradeSketch, sketchUnit, type Sketch, type SketchVerdict,
  } from './diagram-sketch';
  import { modelStore } from '../../lib/store';
  import { sketchTruth } from './sketch-truth';
  import { formatAnswer, TOLERANCE, withinTolerance, readAnswer, markDegree, markNumber } from './exercise-marking';
  import FreeBodyStep from './FreeBodyStep.svelte';
  import { freeBodyKeys, freeBodyLabel, freeBodyTruth, freeBodyUnit, parseFreeBodyKey } from './free-body-step';

  // Cubic included: a linearly varying load makes the moment cubic, and the
  // answer has to be on the list for the question to be answerable.
  const SHAPE_OPTIONS: DiagramShape[] = ['zero', 'constant', 'linear', 'quadratic', 'cubic'];

  interface Props {
    exercise: EduExercise;
    /** An exam: no verdicts, hints, reveals or hand-in until it is closed. */
    exam?: boolean;
    initialAnswers?: SubmittedAnswer[];
    onanswers?: (answers: SubmittedAnswer[]) => void;
  }

  let { exercise, exam = false, initialAnswers = [], onanswers }: Props = $props();
  const saved = new Map(initialAnswers.filter((a) => a.key).map((a) => [a.key!, a]));
  const savedText = (key: string) => saved.get(key)?.answer ?? '';

  // ─── Student answers ───────────────────────────────────────
  type ReactionAnswer = Record<string, string>;
  let reactionAnswers = $state<ReactionAnswer[]>(
    exercise.supports.map((s, i) => {
      const ans: ReactionAnswer = {};
      for (const dof of s.dofs) ans[dof] = savedText(`r:${i}:${dof}`);
      return ans;
    })
  );
  let charAnswers = $state<string[]>(exercise.characteristics.map((_, i) => savedText(`c:${i}`)));
  let diagramAnswers = $state<string[]>(exercise.diagramQuestions.map((_, i) => savedText(`d:${i}`)));

  // ─── Kinematic + diagram shape answers ───────────────────────
  const savedKinematic = savedText('k');
  let kinematicAnswer = $state<'isostatic' | 'hyperstatic' | ''>(
    savedKinematic === 'isostatic' || savedKinematic === 'hyperstatic' ? savedKinematic : '',
  );
  let kinematicDegreeAnswer = $state(savedText('kd'));
  let shapeAnswers = $state<(DiagramShape | '')[]>(
    (exercise.diagramShapeQuestions ?? []).map((_, i) => {
      const v = savedText(`s:${i}`);
      return (SHAPE_OPTIONS as string[]).includes(v) ? v as DiagramShape : '';
    })
  );

  // ─── Verification state ────────────────────────────────────
  type VerifState = 'pending' | 'correct' | 'incorrect';
  let reactionVerif = $state<Array<Record<string, VerifState>>>(
    exercise.supports.map(s => {
      const v: Record<string, VerifState> = {};
      for (const dof of s.dofs) v[dof] = 'pending';
      return v;
    })
  );
  let charVerif = $state<VerifState[]>(exercise.characteristics.map(() => 'pending'));
  let diagramVerif = $state<VerifState[]>(exercise.diagramQuestions.map(() => 'pending'));
  let kinematicVerif = $state<VerifState>('pending');
  let kinematicDegreeVerif = $state<VerifState>('pending');
  let shapeVerif = $state<VerifState[]>((exercise.diagramShapeQuestions ?? []).map(() => 'pending'));
  let hints = $state<string[]>([]);
  let diagramHints = $state<string[]>([]);
  let charHints = $state<string[]>([]);

  // ─── Reveal state ──────────────────────────────────────────
  let revealedReactions = $state<Array<Record<string, boolean>>>(
    exercise.supports.map(s => {
      const r: Record<string, boolean> = {};
      for (const dof of s.dofs) r[dof] = false;
      return r;
    })
  );
  let revealedChars = $state<boolean[]>(exercise.characteristics.map(() => false));
  let revealedDiagrams = $state<boolean[]>(exercise.diagramQuestions.map(() => false));


  // ─── Drawn diagrams ────────────────────────────────────────
  //
  // One sketch per question, and the real diagram sampled at the same
  // stations the marker uses. The samples come from the solve, so an exercise
  // never stores a "correct drawing" that could drift from its own structure.
  const sketchQuestions = $derived(exercise.diagramSketchQuestions ?? []);
  let sketchTouched = $state((exercise.diagramSketchQuestions ?? []).map((_, i) => !!saved.get(`sk:${i}`)?.sketch));
  let sketches = $state<Sketch[]>((exercise.diagramSketchQuestions ?? []).map((_, i) => saved.get(`sk:${i}`)?.sketch ?? emptySketch()));
  let verifiedSketches = $state.raw<Array<{ results: typeof eduStore.results; drawing: Sketch; verdict: SketchVerdict } | null>>([]);
  const sketchVerdicts = $derived(sketches.map((drawing, i) => {
    const verified = verifiedSketches[i];
    return verified?.drawing === drawing && verified.results === eduStore.results ? verified.verdict : null;
  }));

  /** Whether the student may reveal an answer. Absent means yes, so every
   *  exercise written before the teacher could choose keeps working. */
  const canReveal = $derived(!exam && exercise.allowReveal !== false);

  function trueSamplesFor(i: number): number[] | null {
    const q = sketchQuestions[i];
    return q ? sketchTruth(q, eduStore.results, modelStore) : null;
  }

  function verifySketches() {
    verifiedSketches = sketchQuestions.map((_, i) => {
      const truth = trueSamplesFor(i);
      if (!truth) return null;
      sketchTouched[i] = true;
      const drawing = sketches[i];
      return { results: eduStore.results, drawing, verdict: gradeSketch(drawing, truth) };
    });
  }

  const sketchesComplete = $derived(
    sketchQuestions.length === 0 ||
    sketchVerdicts.every(v => v !== null && v.curveOk && v.powersOk),
  );

  // Solver insight for educational display
  const timings = $derived<SolveTimings | undefined>(eduStore.results?.timings);

  const freeBody = $derived(exercise.freeBody);
  const fbKeys = $derived(freeBody ? freeBodyKeys(freeBody.bars) : []);
  const blankRecord = <T,>(make: (key: string) => T) =>
    Object.fromEntries((exercise.freeBody ? freeBodyKeys(exercise.freeBody.bars) : []).map((k) => [k, make(k)]));
  let fbAnswers = $state<Record<string, string>>(blankRecord((k) => savedText(k)));
  let verifiedBody = $state.raw<{ results: typeof eduStore.results; values: Record<string, VerifState> } | null>(null);
  const fbVerif = $derived(verifiedBody && verifiedBody.results === eduStore.results ? verifiedBody.values : blankRecord(() => 'pending' as VerifState));
  function recordBodyVerdicts(values: Record<string, VerifState>) {
    verifiedBody = { results: eduStore.results, values };
  }
  let fbRevealed = $state<Record<string, boolean>>(blankRecord(() => false));
  let verdictResult = untrack(() => eduStore.results);
  $effect.pre(() => {
    const results = eduStore.results;
    if (results === verdictResult) return;
    verdictResult = results;
    untrack(() => {
      for (const [i, flags] of revealedReactions.entries()) {
        for (const dof of Object.keys(flags)) {
          if (flags[dof]) reactionAnswers[i][dof] = '';
          flags[dof] = false;
          reactionVerif[i][dof] = 'pending';
        }
      }
      for (const [i, revealed] of revealedChars.entries()) {
        if (revealed) charAnswers[i] = '';
        revealedChars[i] = false;
        charVerif[i] = 'pending';
      }
      for (const [i, revealed] of revealedDiagrams.entries()) {
        if (revealed) diagramAnswers[i] = '';
        revealedDiagrams[i] = false;
        diagramVerif[i] = 'pending';
      }
      for (const key of fbKeys) {
        if (fbRevealed[key]) fbAnswers[key] = '';
        fbRevealed[key] = false;
      }
      shapeVerif = shapeVerif.map(() => 'pending');
      kinematicVerif = 'pending';
      kinematicDegreeVerif = 'pending';
      hints = [];
      diagramHints = [];
      charHints = [];
      issued = null;
    });
  });
  const fbTruth = $derived(freeBody ? freeBodyTruth(freeBody.model, freeBody.bars, eduStore.results?.elementForces) : null);
  const freeBodyComplete = $derived(fbKeys.every((k) => fbVerif[k] === 'correct'));

  // ─── Step completion ───────────────────────────────────────
  const kinematicComplete = $derived(
    !exercise.kinematicQuestion || (
      kinematicVerif === 'correct' &&
      (exercise.kinematicQuestion.classification !== 'hyperstatic' || kinematicDegreeVerif === 'correct')
    )
  );
  const step1Complete = $derived(
    reactionVerif.every(v => Object.values(v).every(s => s === 'correct')) && kinematicComplete
  );
  const shapesComplete = $derived(
    !exercise.diagramShapeQuestions || exercise.diagramShapeQuestions.length === 0 ||
    shapeVerif.every(s => s === 'correct')
  );
  const step2Complete = $derived(
    (exercise.diagramQuestions.length === 0 || diagramVerif.every(s => s === 'correct'))
    && shapesComplete && sketchesComplete
  );
  const step3Complete = $derived(
    charVerif.every(s => s === 'correct')
  );
  const allCorrect = $derived(step1Complete && freeBodyComplete && step2Complete && step3Complete);

  // ─── Which step is on screen ───────────────────────────────
  type StepId = 'reactions' | 'freeBody' | 'diagrams' | 'values' | 'handin';
  let activeStep = $state<StepId>('reactions');

  const STEPS = $derived.by(() => {
    const list: Array<{ id: StepId; label: string; done: boolean }> = [
      { id: 'reactions', label: t('edu.reactions'), done: step1Complete },
      ...(freeBody ? [{ id: 'freeBody' as const, label: t('edu.fb.step'), done: freeBodyComplete }] : []),
      { id: 'diagrams', label: t('edu.diagrams'), done: step2Complete },
      { id: 'values', label: t('edu.values'), done: step3Complete },
      ...(exam ? [] : [{ id: 'handin' as const, label: t('edu.handin.title'), done: false }]),
    ];
    return list.map((step, k) => ({ ...step, n: k + 1, prevDone: k > 0 && list[k - 1]!.done }));
  });

  /** A step's heading carries its place in this exercise's sequence, which shifts when the free-body step is there. */
  const stepTitle = (key: string, id: StepId) => tp(key, { n: STEPS.find((st) => st.id === id)?.n ?? '' });

  /** Finishing a step moves the student on once, so going back to a finished step does not throw them forward again. */
  let advancedFrom = $state<Set<StepId>>(new Set());
  $effect(() => {
    const k = STEPS.findIndex((st) => st.id === activeStep);
    const step = STEPS[k], next = STEPS[k + 1];
    if (exam || !step?.done || !next || advancedFrom.has(activeStep)) return;
    advancedFrom = new Set([...advancedFrom, activeStep]);
    activeStep = next.id;
  });

  // ─── Handing it in ─────────────────────────────────────────
  //
  // The submission is assembled from the same state the panel is showing:
  // every field the student was asked for, what they typed, the verdict the
  // app gave it, and whether they revealed it instead of solving it.
  let studentName = $state('');
  let showFeedback = $state(false);
  let issued = $state<IssuedCode | null>(null);
  const shownCode = $derived(issuedCode(issued, buildSubmission()));
  let handinNote = $state('');

  function collectAnswers(): SubmittedAnswer[] {
    const out: SubmittedAnswer[] = [];
    exercise.supports.forEach((sup, i) => {
      for (const dof of sup.dofs) {
        out.push({
          key: `r:${i}:${dof}`,
          label: `${sup.label} — ${reactionDofLabel(dof)}`,
          answer: reactionAnswers[i][dof] ?? '',
          unit: dof === 'M' ? 'kN·m' : 'kN',
          outcome: reactionVerif[i][dof],
          revealed: revealedReactions[i][dof],
        });
      }
    });
    if (exercise.kinematicQuestion) {
      out.push({
        key: 'k',
        label: t('edu.kinematicQuestion'),
        answer: kinematicAnswer,
        outcome: kinematicVerif,
      });
      if (exam ? kinematicAnswer === 'hyperstatic' : exercise.kinematicQuestion.classification === 'hyperstatic' && exercise.kinematicQuestion.degree !== undefined) {
        out.push({
          key: 'kd',
          label: t('edu.hyperstaticDegree'),
          answer: kinematicDegreeAnswer,
          outcome: kinematicDegreeVerif,
        });
      }
    }
    if (freeBody) {
      for (const key of fbKeys) {
        const k = parseFreeBodyKey(key)!;
        out.push({
          key,
          label: freeBodyLabel(freeBody.bars, key),
          answer: fbAnswers[key] ?? '',
          unit: freeBodyUnit(k.dof),
          outcome: fbVerif[key] ?? 'pending',
          revealed: fbRevealed[key] ?? false,
        });
      }
    }
    (exercise.diagramShapeQuestions ?? []).forEach((q, i) => {
      out.push({
        key: `s:${i}`,
        label: `${t('edu.shapeQuestion')} — ${q.diagram}`,
        answer: shapeAnswers[i] ?? '',
        outcome: shapeVerif[i],
      });
    });
    exercise.diagramQuestions.forEach((q, i) => {
      out.push({
        key: `d:${i}`,
        label: q.question,
        answer: diagramAnswers[i] ?? '',
        unit: q.unit,
        outcome: diagramVerif[i],
        revealed: revealedDiagrams[i],
      });
    });
    sketchQuestions.forEach((q, i) => {
      const v = sketchVerdicts[i];
      out.push({
        key: `sk:${i}`,
        label: `${t('edu.sketch.span')} ${q.diagram}`,
        // The drawing itself, as the ordinates and powers that produced it —
        // a teacher reading the record can see what was drawn, not only
        // whether it passed.
        // The powers read as words, in the language the student worked in —
        // the record is for a person, and `constant` in the middle of a
        // Portuguese table is neither the student's answer nor the app's.
        answer: !sketchTouched[i] ? '' : sketches[i].points
          .map(pt => `${pt.t}:${pt.value}`)
          .join(' ') + ' · ' + sketches[i].powers.map(p => t('edu.sketch.power.' + p)).join('/'),
        outcome: sketchTouched[i] && v ? (v.curveOk && v.powersOk ? 'correct' : 'incorrect') : 'pending',
        ...(sketchTouched[i] ? { sketch: $state.snapshot(sketches[i]), diagram: q.diagram, unit: sketchUnit(q.diagram) } : {}),
      });
    });
    exercise.characteristics.forEach((c, i) => {
      out.push({
        key: `c:${i}`,
        label: c.label,
        answer: charAnswers[i] ?? '',
        unit: c.unit,
        outcome: charVerif[i],
        revealed: revealedChars[i],
      });
    });
    return out;
  }

  function buildSubmission(): Submission {
    return {
      stabileoSubmission: 1,
      exerciseId: exercise.id,
      exerciseRevision: exercise.revision,
      exerciseTitle: exercise.title,
      student: studentName.trim(),
      submittedAt: new Date().toISOString(),
      answers: collectAnswers(),
      ...(exercise.legajo ? { legajo: exercise.legajo } : {}),
      ...(exercise.seed !== undefined ? { seed: exercise.seed } : {}),
      ...(exercise.variant ? { variant: exercise.variant } : {}),
    };
  }

  let answersSeen = false;
  $effect(() => {
    const answers = collectAnswers();
    if (!answersSeen) { answersSeen = true; return; }
    if (onanswers) untrack(() => onanswers(answers));
  });

  const answeredCount = $derived(collectAnswers().filter(a => a.outcome !== 'pending').length);
  const totalCount = $derived(collectAnswers().length);

  function downloadSubmission() {
    const sub = buildSubmission();
    const who = sub.student || sub.legajo ? (sub.student || sub.legajo!).replace(/[^\w\-]+/g, '-').toLowerCase() : 'entrega';
    saveFile(`${who}-${sub.exerciseId}.stabileo-entrega.json`, () => new Blob([toSubmissionFile(sub)], { type: 'application/json' }));
    handinNote = t('edu.handin.downloaded');
  }

  function copySubmissionCode() {
    issued = handInCode(buildSubmission());
    navigator.clipboard?.writeText(issued.code).catch(() => {});
    handinNote = t('edu.handin.codeCopied');
  }

  // ─── Reaction verification ─────────────────────────────────
  /**
   * The expected value for one support/DOF, in the convention the app SHOWS.
   *
   * Delegates to `edu-reactions.ts`: the support's declared `nodeIndex` is
   * resolved through the model's actual node ids (never by array position),
   * and the component is read through the shared display helpers — so a
   * student is graded against exactly what the results table prints.
   *
   * `null` means "cannot be graded" (no results, or no reaction at that node).
   */
  function getCorrectReaction(supportIndex: number, dof: string): number | null {
    const support = exercise.supports[supportIndex];
    if (!support) return null;
    return readSupportReaction(
      eduStore.results,
      support.nodeIndex,
      eduStore.nodeIdsByIndex,
      dof as ReactionDof,
    );
  }

  function checkTolerance(student: number, correct: number, unit: string): VerifState {
    return withinTolerance(student, correct, unit) ? 'correct' : 'incorrect';
  }

  function generateHint(student: number, correct: number, label: string, dof: string): string | null {
    const abs = Math.abs(correct);
    const tol = abs * TOLERANCE;
    if (Math.abs(student - correct) <= tol) return null;

    const prefix = dof ? `${label}, ${reactionDofLabel(dof)}` : label;
    if (Math.abs(Math.abs(student) - Math.abs(correct)) < tol && Math.sign(student) !== Math.sign(correct)) {
      return `${prefix}: ${t('edu.hintSign')}`;
    } else if (Math.abs(Math.abs(student) - Math.abs(correct)) / (abs || 1) > 0.5) {
      return `${prefix}: ${t('edu.hintFarOff')}`;
    }
    return `${prefix}: ${t('edu.hintClose')}`;
  }

  function verifyReactions() {
    hints = [];
    const newVerif = reactionVerif.map(v => ({ ...v }));

    for (let i = 0; i < exercise.supports.length; i++) {
      const sup = exercise.supports[i];
      for (const dof of sup.dofs) {
        if (revealedReactions[i][dof]) { newVerif[i][dof] = 'correct'; continue; }
        const studentVal = readAnswer(reactionAnswers[i][dof]);
        const correct = getCorrectReaction(i, dof);
        // `correct` is null when the reaction cannot be read at all. Grading
        // against a fabricated value is how the old code marked every right
        // answer wrong, so refuse instead and leave the field pending.
        if (correct === null || !Number.isFinite(correct) || studentVal === null) {
          newVerif[i][dof] = 'pending';
          continue;
        }

        newVerif[i][dof] = checkTolerance(studentVal, correct, dof === 'M' ? 'kN·m' : 'kN');
        if (newVerif[i][dof] === 'incorrect') {
          const hint = generateHint(studentVal, correct, sup.label, dof);
          if (hint) hints.push(hint);
        }
      }
    }
    reactionVerif = newVerif;
  }

  function verifyKinematic() {
    const kq = exercise.kinematicQuestion;
    if (!kq) return;
    kinematicVerif = kinematicAnswer === kq.classification ? 'correct' : (kinematicAnswer ? 'incorrect' : 'pending');
    if (kinematicAnswer === 'hyperstatic' && kq.classification === 'hyperstatic' && kq.degree !== undefined) {
      kinematicDegreeVerif = markDegree(kinematicDegreeAnswer, kq.degree);
    } else if (kinematicAnswer === 'hyperstatic' && kq.classification !== 'hyperstatic') {
      // Wrong classification — degree is irrelevant
      kinematicDegreeVerif = 'pending';
    }
  }

  function verifyShapes() {
    const qs = exercise.diagramShapeQuestions;
    const forces = eduStore.results?.elementForces;
    if (!qs || !forces) return;
    shapeVerif = qs.map((q, i) => {
      const correct = q.getCorrect(forces);
      if (!shapeAnswers[i] || !correct) return 'pending';
      return shapeAnswers[i] === correct ? 'correct' : 'incorrect';
    });
  }

  function revealReaction(supIdx: number, dof: string) {
    const correct = getCorrectReaction(supIdx, dof);
    // Guard on finiteness, not just `null`: the previous `=== null` check let
    // `undefined` through and the reveal button threw on `.toFixed(2)`.
    if (correct === null || !Number.isFinite(correct)) return;
    // Clone and reassign all arrays to force Svelte 5 reactivity
    const newRevealed = revealedReactions.map(r => ({ ...r }));
    newRevealed[supIdx][dof] = true;
    revealedReactions = newRevealed;

    const newAnswers = reactionAnswers.map(a => ({ ...a }));
    newAnswers[supIdx][dof] = formatAnswer(correct);
    reactionAnswers = newAnswers;

    const newVerif = reactionVerif.map(v => ({ ...v }));
    newVerif[supIdx][dof] = 'correct';
    reactionVerif = newVerif;

    hints = hints.filter(h => !h.startsWith(`${exercise.supports[supIdx].label}, ${reactionDofLabel(dof)}`));
  }

  // ─── Diagram question verification ─────────────────────────
  function verifyDiagrams() {
    const results = eduStore.results;
    if (!results) return;
    diagramHints = [];
    const newVerif = [...diagramVerif];

    for (let i = 0; i < exercise.diagramQuestions.length; i++) {
      if (revealedDiagrams[i]) { newVerif[i] = 'correct'; continue; }
      const dq = exercise.diagramQuestions[i];
      const studentVal = readAnswer(diagramAnswers[i]);
      if (studentVal === null) { newVerif[i] = 'pending'; continue; }

      const correct = dq.getCorrect(results.elementForces);
      if (correct === null || !Number.isFinite(correct)) { newVerif[i] = 'pending'; continue; }
      newVerif[i] = markNumber(diagramAnswers[i], correct, !dq.magnitude, dq.unit);
      if (newVerif[i] === 'incorrect') {
        const hint = generateHint(studentVal, dq.magnitude ? Math.abs(correct) : correct, dq.question, '');
        if (hint) diagramHints.push(hint);
      }
    }
    diagramVerif = newVerif;
  }

  function revealDiagram(idx: number) {
    const results = eduStore.results;
    if (!results) return;
    const correct = exercise.diagramQuestions[idx].getCorrect(results.elementForces);
    if (correct === null || !Number.isFinite(correct)) return;
    revealedDiagrams = revealedDiagrams.map((v, j) => j === idx ? true : v);
    diagramAnswers = diagramAnswers.map((v, j) => j === idx ? formatAnswer(exercise.diagramQuestions[idx].magnitude ? Math.abs(correct) : correct) : v);
    diagramVerif = diagramVerif.map((v, j) => j === idx ? 'correct' as VerifState : v);
    diagramHints = diagramHints.filter(h => !h.startsWith(exercise.diagramQuestions[idx].question));
  }

  // ─── Characteristic verification ───────────────────────────
  function verifyCharacteristics() {
    const results = eduStore.results;
    if (!results) return;
    charHints = [];
    const newVerif = [...charVerif];

    for (let i = 0; i < exercise.characteristics.length; i++) {
      if (revealedChars[i]) { newVerif[i] = 'correct'; continue; }
      const ch = exercise.characteristics[i];
      const studentVal = readAnswer(charAnswers[i]);
      if (studentVal === null) { newVerif[i] = 'pending'; continue; }

      const correct = ch.getCorrect(results.elementForces);
      if (correct === null || !Number.isFinite(correct)) { newVerif[i] = 'pending'; continue; }
      newVerif[i] = markNumber(charAnswers[i], correct, !ch.magnitude, ch.unit);
      if (newVerif[i] === 'incorrect') {
        const hint = generateHint(studentVal, ch.magnitude ? Math.abs(correct) : correct, ch.label, '');
        if (hint) charHints.push(hint);
      }
    }
    charVerif = newVerif;
  }

  function revealChar(idx: number) {
    const results = eduStore.results;
    if (!results) return;
    const correct = exercise.characteristics[idx].getCorrect(results.elementForces);
    if (correct === null || !Number.isFinite(correct)) return;
    revealedChars = revealedChars.map((v, j) => j === idx ? true : v);
    charAnswers = charAnswers.map((v, j) => j === idx ? formatAnswer(exercise.characteristics[idx].magnitude ? Math.abs(correct) : correct) : v);
    charVerif = charVerif.map((v, j) => j === idx ? 'correct' as VerifState : v);
    charHints = charHints.filter(h => !h.startsWith(exercise.characteristics[idx].label));
  }

  function verifClass(state: VerifState): string {
    if (state === 'correct') return 'verif-correct';
    if (state === 'incorrect') return 'verif-incorrect';
    return '';
  }

  // When step 1 completes, show reactions in the viewport
  $effect(() => {
    if (step1Complete) {
      resultsStore.showReactions = true;
    }
  });

  // When all steps complete, show moment diagram as a reward
  $effect(() => {
    if (allCorrect) {
      resultsStore.diagramType = 'moment';
    }
  });
</script>

<!--
  `data-solved` states, in the DOM, whether the results the marking needs have
  arrived. Every answer here is graded against the solve, so "not solved yet"
  and "wrong" look identical from outside — this is what tells them apart, for
  a spec and for anyone debugging a verdict that will not appear.
-->
<div class="exercise-view" data-solved={eduStore.results ? 'yes' : 'no'}>
  <div class="progress-bar" class:many={STEPS.length > 4} role="tablist">
    {#each STEPS as s (s.id)}
      {#if s.n > 1}<div class="progress-line" class:done={s.prevDone && !exam}></div>{/if}
      <button
        class="progress-step"
        class:done={s.done && !exam}
        class:current={activeStep === s.id}
        role="tab"
        aria-selected={activeStep === s.id}
        title={s.label}
        onclick={() => (activeStep = s.id)}
        data-testid="edu-step-{s.id}"
      >
        <span class="step-check">{s.done && !exam ? '\u2713' : s.n}</span>
        <span class="step-label">{s.label}</span>
      </button>
    {/each}
  </div>

  {#if activeStep !== 'handin'}<p class="step-info">{t('edu.numberFormat')}</p>{/if}

  <!-- An exercise with no statement draws no card: an empty bordered box
       reads as something that failed to load. -->
  {#if exercise.description?.trim()}
    <div class="exercise-description">
      <p>{exercise.description}</p>
    </div>
  {/if}

  {#if exercise.variant && !exam}
    <p class="variant-who" data-testid="edu-variant-who">
      {exercise.legajo ? tp('edu.params.yourVariant', { legajo: exercise.legajo }) : t('edu.params.practiceVariant')}
    </p>
  {/if}

  <!-- Section data (given info for strength/advanced exercises) -->
  {#if exercise.sectionData && exercise.sectionData.length > 0}
    <div class="section-data-card">
      <span class="section-data-title">{t('edu.sectionDataTitle')}</span>
      <div class="section-data-grid">
        {#each exercise.sectionData as item}
          <div class="section-data-item">
            <span class="section-data-label">{item.label}</span>
            <span class="section-data-value">{item.value}</span>
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Solver insight (educational) -->
  {#if timings}
    <div class="solver-insight">
      <span class="solver-insight-icon">{'\u2139'}</span>
      <span>
        {t('edu.solverInsight')
          .replace('{dofs}', String(timings.nFree))
          .replace('{total}', String(timings.nTotal))
          .replace('{solver}', timings.solverType === 'cholesky' ? 'Cholesky' : 'LU')
          .replace('{time}', timings.totalMs.toFixed(1))}
      </span>
    </div>
  {/if}

  <!-- Step 1: Reactions -->
  {#if activeStep === 'reactions'}
  <section class="step-section" class:completed={step1Complete && !exam}>
    <h3 class="step-title">
      {stepTitle('edu.step1Title', 'reactions')}
      {#if step1Complete && !exam}<span class="step-done">✓</span>{/if}
    </h3>
    <p class="step-info sign-legend">{t('edu.signs')}</p>

    {#each exercise.supports as sup, i}
      <div class="support-row">
        <span class="support-label">{sup.label}</span>
        <div class="dof-inputs">
          {#each sup.dofs as dof}
            <div class="input-group {verifClass(reactionVerif[i][dof])}">
              <label class="dof-input">
                <span class="dof-name">{reactionDofLabel(dof)} =</span>
                <input
                  type="text"
                  inputmode="decimal"
                  placeholder="0.00"
                  value={reactionAnswers[i][dof]}
                  oninput={(e) => { reactionAnswers[i][dof] = (e.target as HTMLInputElement).value; }}
                  class={verifClass(reactionVerif[i][dof])}
                  class:revealed={revealedReactions[i][dof]}
                  readonly={revealedReactions[i][dof]}
                />
                <span class="dof-unit">{dof === 'M' ? 'kN·m' : 'kN'}</span>
              </label>
              {#if canReveal && reactionVerif[i][dof] === 'incorrect' && !revealedReactions[i][dof]}
                <button class="reveal-btn" onclick={() => revealReaction(i, dof)} title={t('edu.reveal')}>
                  {t('edu.reveal')}
                </button>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}

    <!-- Kinematic classification -->
    {#if exercise.kinematicQuestion}
      <div class="kinematic-section">
        <span class="kinematic-label">{t('edu.kinematicQuestion')}</span>
        <div class="kinematic-options">
          <label class="radio-option" class:verif-correct={kinematicVerif === 'correct' && kinematicAnswer === 'isostatic'} class:verif-incorrect={kinematicVerif === 'incorrect' && kinematicAnswer === 'isostatic'}>
            <input type="radio" name="kinematic" value="isostatic" bind:group={kinematicAnswer} disabled={kinematicVerif === 'correct'} />
            {t('edu.isostatic')}
          </label>
          <label class="radio-option" class:verif-correct={kinematicVerif === 'correct' && kinematicAnswer === 'hyperstatic'} class:verif-incorrect={kinematicVerif === 'incorrect' && kinematicAnswer === 'hyperstatic'}>
            <input type="radio" name="kinematic" value="hyperstatic" bind:group={kinematicAnswer} disabled={kinematicVerif === 'correct'} />
            {t('edu.hyperstatic')}
          </label>
        </div>
        {#if kinematicAnswer === 'hyperstatic'}
          <div class="kinematic-degree">
            <span class="dof-name">{t('edu.hyperstaticDegree')}</span>
            <input
              type="text"
              inputmode="numeric"
              placeholder="0"
              bind:value={kinematicDegreeAnswer}
              class={verifClass(kinematicDegreeVerif)}
              readonly={kinematicDegreeVerif === 'correct'}
            />
          </div>
        {/if}
      </div>
    {/if}

    {#if !exam}
    <button class="verify-btn" onclick={() => { verifyReactions(); verifyKinematic(); }} disabled={step1Complete}>
      {step1Complete ? '\u2713 ' + t('edu.verified') : t('edu.verifyReactions')}
    </button>
    {/if}

    {#if hints.length > 0}
      <div class="hints">
        {#each hints as hint}
          <p class="hint">{hint}</p>
        {/each}
      </div>
    {/if}
  </section>
  {/if}

  {#if activeStep === 'freeBody' && freeBody}
  <section class="step-section" class:completed={freeBodyComplete && !exam}>
    <h3 class="step-title">
      {stepTitle('edu.fb.title', 'freeBody')}
      {#if freeBodyComplete && !exam}<span class="step-done">✓</span>{/if}
    </h3>
    <FreeBodyStep
      model={freeBody.model}
      bars={freeBody.bars}
      truth={fbTruth}
      bind:answers={fbAnswers}
      bind:verif={() => fbVerif, recordBodyVerdicts}
      bind:revealed={fbRevealed}
      {exam}
      {canReveal}
      complete={freeBodyComplete}
    />
  </section>
  {/if}

  {#if activeStep === 'diagrams'}
  <section class="step-section" class:completed={step2Complete && !exam}>
    <h3 class="step-title">
      {stepTitle('edu.step2Title', 'diagrams')}
      {#if step2Complete && !exam}<span class="step-done">✓</span>{/if}
    </h3>

    <!-- Diagram shape questions -->
    {#if exercise.diagramShapeQuestions && exercise.diagramShapeQuestions.length > 0}
      <p class="step-info">{t('edu.shapeQuestion')}</p>
      <div class="shape-questions">
        {#each exercise.diagramShapeQuestions as sq, i}
          <div class="shape-row" class:verif-correct={shapeVerif[i] === 'correct'} class:verif-incorrect={shapeVerif[i] === 'incorrect'}>
            <span class="shape-diagram-label">{t('edu.diagram')} {sq.diagram}:</span>
            <div class="shape-options">
              {#each SHAPE_OPTIONS as opt}
                <label class="radio-option radio-small" class:selected={shapeAnswers[i] === opt}>
                  <input type="radio" name={`shape-${i}`} value={opt} bind:group={shapeAnswers[i]} disabled={shapeVerif[i] === 'correct'} />
                  {t(`edu.shape.${opt}`)}
                </label>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      {#if !exam}
      <button class="verify-btn verify-btn-small" onclick={verifyShapes} disabled={shapesComplete}>
        {shapesComplete ? '\u2713 ' + t('edu.verified') : t('edu.verifyShapes')}
      </button>
      {/if}
    {/if}

    <!--
      Drawing it.
      ───────────
      Naming a shape checks recognition; drawing checks whether the student can
      say where it jumps, which way it goes and what power each piece has. The
      two verdicts are reported separately because they are separate mistakes,
      and the real diagram is only drawn behind the answer once it has been
      marked — before that it would be the answer key.
    -->
    {#each sketchQuestions as sq, i (i)}
      <div class="sketch-block">
        <p class="step-info">
          {t('edu.sketch.prompt').replace('{diagram}', sq.diagram)}
        </p>
        <DiagramSketch
          bind:sketch={sketches[i]}
          onchange={() => { sketchTouched[i] = true; }}
          unit={sketchUnit(sq.diagram)}
          positiveDown={sq.diagram === 'M'}
          reference={sketchVerdicts[i] ? trueSamplesFor(i) : null}
        />
        {#if exam}
          <button type="button" aria-pressed={sketchTouched[i]} onclick={() => { sketchTouched[i] = true; }}>{t('edu.sketch.commit')}</button>
        {/if}
        {#if sketchVerdicts[i]}
          {@const v = sketchVerdicts[i]!}
          <div class="sketch-verdict">
            <span class={v.curveOk ? 'sv-ok' : 'sv-bad'}>
              {v.curveOk ? '✓' : '✗'} {t('edu.sketch.curve')}
            </span>
            <span class={v.powersOk ? 'sv-ok' : 'sv-bad'}>
              {v.powersOk ? '✓' : '✗'} {t('edu.sketch.powers')}
            </span>
          </div>
          {#if !v.curveOk && v.worst}
            <p class="sketch-worst">
              {t('edu.sketch.worst')
                .replace('{t}', v.worst.t.toFixed(2))
                .replace('{side}', t('edu.sketch.side.' + v.worst.side))}
            </p>
          {/if}
          {#if !v.powersOk}
            <ul class="sketch-notes">
              {#each v.powers as p, k}
                {#if !p.ok}
                  <li>
                    {t('edu.sketch.spanWrong')
                      .replace('{n}', String(k + 1))
                      .replace('{chose}', t('edu.sketch.power.' + p.chose))
                      .replace('{correct}', t('edu.sketch.power.' + p.correct))}
                  </li>
                {/if}
              {/each}
            </ul>
          {/if}
        {/if}
      </div>
    {/each}
    {#if sketchQuestions.length > 0}
      {#if !exam}
      <button class="verify-btn verify-btn-small" onclick={verifySketches} disabled={sketchesComplete}>
        {sketchesComplete ? '\u2713 ' + t('edu.verified') : t('edu.sketch.verify')}
      </button>
      {/if}
    {/if}

    {#if exercise.diagramQuestions.length > 0}
      <p class="step-info">{t('edu.step2DescNew')}</p>

      <div class="diagram-questions">
        {#each exercise.diagramQuestions as dq, i}
          <div class="input-group {verifClass(diagramVerif[i])}">
            <label class="char-input">
              <span class="char-name">{dq.question}</span>
              <input
                type="text"
                inputmode="decimal"
                placeholder="0.00"
                value={diagramAnswers[i]}
                oninput={(e) => { diagramAnswers[i] = (e.target as HTMLInputElement).value; }}
                class={verifClass(diagramVerif[i])}
                class:revealed={revealedDiagrams[i]}
                readonly={revealedDiagrams[i]}
              />
              <span class="char-unit">{dq.unit}</span>
            </label>
            {#if canReveal && diagramVerif[i] === 'incorrect' && !revealedDiagrams[i]}
              <button class="reveal-btn" onclick={() => revealDiagram(i)} title={t('edu.reveal')}>
                {t('edu.reveal')}
              </button>
            {/if}
          </div>
        {/each}
      </div>

      {#if !exam}
      <button class="verify-btn" onclick={verifyDiagrams} disabled={step2Complete}>
        {step2Complete ? '\u2713 ' + t('edu.verified') : t('edu.verifyDiagrams')}
      </button>
      {/if}

      {#if diagramHints.length > 0}
        <div class="hints">
          {#each diagramHints as hint}
            <p class="hint">{hint}</p>
          {/each}
        </div>
      {/if}
    {:else}
      <p class="step-info step-info-auto">{t('edu.noDiagramQuestions')}</p>
    {/if}
  </section>
  {/if}

  <!-- Step 3: Characteristic values -->
  {#if activeStep === 'values'}
  <section class="step-section" class:completed={step3Complete && !exam}>
    <h3 class="step-title">
      {stepTitle('edu.step3Title', 'values')}
      {#if step3Complete && !exam}<span class="step-done">✓</span>{/if}
    </h3>

    <div class="char-inputs">
      {#each exercise.characteristics as ch, i}
        <div class="input-group {verifClass(charVerif[i])}">
          <label class="char-input">
            <span class="char-name">{ch.label} =</span>
            <input
              type="text"
              inputmode="decimal"
              placeholder="0.00"
              value={charAnswers[i]}
              oninput={(e) => { charAnswers[i] = (e.target as HTMLInputElement).value; }}
              class={verifClass(charVerif[i])}
              class:revealed={revealedChars[i]}
              readonly={revealedChars[i]}
            />
            <span class="char-unit">{ch.unit}</span>
          </label>
          {#if canReveal && charVerif[i] === 'incorrect' && !revealedChars[i]}
            <button class="reveal-btn" onclick={() => revealChar(i)} title={t('edu.reveal')}>
              {t('edu.reveal')}
            </button>
          {/if}
        </div>
      {/each}
    </div>

    {#if !exam}
    <button class="verify-btn" onclick={verifyCharacteristics} disabled={step3Complete}>
      {step3Complete ? '\u2713 ' + t('edu.verified') : t('edu.verifyValues')}
    </button>
    {/if}

    {#if charHints.length > 0}
      <div class="hints">
        {#each charHints as hint}
          <p class="hint">{hint}</p>
        {/each}
      </div>
    {/if}
  </section>
  {/if}

  {#if allCorrect}
    <div class="success-banner">
      {t('edu.exerciseSolved')}
    </div>
  {/if}

  {#if !exam && activeStep === 'handin'}
  <section class="handin" data-testid="edu-handin">
    <h3 class="handin-title">{t('edu.handin.title')}</h3>
    <label class="handin-name">
      {t('edu.handin.name')}
      <input type="text" bind:value={studentName} placeholder={t('edu.handin.namePlaceholder')} />
    </label>
    <p class="step-info">
      {t('edu.handin.summary')
        .replace('{answered}', String(answeredCount))
        .replace('{total}', String(totalCount))}
    </p>
    <div class="handin-actions">
      <button class="handin-btn" onclick={downloadSubmission} data-testid="edu-handin-file">
        {t('edu.handin.download')}
      </button>
      <button class="handin-btn" onclick={copySubmissionCode} data-testid="edu-handin-code">
        {t('edu.handin.copyCode')}
      </button>
    </div>
    <!--
      What the teacher will see, from here.
      ─────────────────────────────────────
      "Hand it in" ended at a downloaded file, and neither side could picture
      what happened next. This is the same table the teacher opens, built from
      the answers as they stand — so the loop is visible in any exercise,
      including the built-in ones, without anyone having to send anything.
    -->
    <button class="handin-btn preview-btn" onclick={() => (showFeedback = !showFeedback)} data-testid="edu-feedback-preview">
      {showFeedback ? t('edu.handin.hideFeedback') : t('edu.handin.showFeedback')}
    </button>
    {#if showFeedback}
      <div class="handin-feedback">
        <SubmissionReview submission={buildSubmission()} onclose={() => (showFeedback = false)} />
      </div>
    {/if}
    {#if handinNote}<p class="handin-note">{handinNote}</p>{/if}
    {#if shownCode}
      <textarea class="handin-code" readonly rows="3" value={shownCode}></textarea>
    {/if}
  </section>
  {/if}
</div>

<style>
  .exercise-view {
    padding: 12px 14px;
    overflow-y: auto;
    flex: 1;
    container-type: inline-size;
  }

  /* ─── The stepper ───────────────────────────────────────────────────
     Three states, and each one has to be legible on its own: the step you
     are on (accent), a step you finished (ok), and one you have not
     reached (text-3). It is a row of buttons now, so it also has to reset
     the button chrome the browser supplies.
     ─────────────────────────────────────────────────────────────────── */
  .progress-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    margin-bottom: 16px;
    padding: 10px 0;
  }

  .progress-step {
    display: flex;
    align-items: center;
    gap: 5px;
    background: none;
    border: none;
    padding: 2px 4px;
    font-family: inherit;
    cursor: pointer;
    border-radius: var(--st-radius);
  }

  .progress-step:hover .step-label { color: var(--st-text); }

  .step-check {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.7rem;
    font-weight: 700;
    background: var(--st-surface-3);
    color: var(--st-text-3);
    border: 1.5px solid var(--st-hair);
    transition: background 0.2s, color 0.2s, border-color 0.2s;
  }

  .progress-step.done .step-check {
    background: color-mix(in srgb, var(--st-ok) 12%, transparent);
    color: var(--st-ok);
    border-color: var(--st-ok);
  }

  .progress-step.current .step-check {
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
    border-color: var(--st-accent-fill);
  }

  .step-label {
    font-size: 0.65rem;
    color: var(--st-text-3);
    white-space: nowrap;
    transition: color 0.2s;
  }

  @container (max-width: 480px) {
    .progress-bar.many .progress-step:not(.current) .step-label { display: none; }
  }

  .progress-step.done .step-label { color: var(--st-ok); }
  .progress-step.current .step-label { color: var(--st-text); font-weight: 600; }

  .progress-line {
    flex: 0 1 30px;
    min-width: 10px;
    height: 2px;
    background: var(--st-hair);
    margin: 0 6px;
    transition: background 0.2s;
  }

  .progress-line.done { background: var(--st-ok); }

  /* ─── Exercise description ─── */
  .exercise-description {
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    padding: 10px 14px;
    margin-bottom: 16px;
  }

  .exercise-description p {
    font-size: 0.78rem;
    color: var(--st-text-2);
    margin: 0;
    line-height: 1.5;
  }

  .variant-who {
    font-family: var(--st-mono);
    font-size: 0.66rem;
    letter-spacing: 0.06em;
    color: var(--st-value);
    margin: 0 0 12px;
  }

  /* ─── Solver insight ─── */
  .solver-insight {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    padding: 8px 12px;
    margin-bottom: 16px;
    font-size: 0.72rem;
    color: var(--st-text-2);
    line-height: 1.4;
  }

  .solver-insight-icon {
    font-size: 1rem;
    color: var(--st-value);
    flex-shrink: 0;
  }

  /* ─── Steps ─── */
  .step-section {
    margin-bottom: 20px;
  }

  /* A finished step is no longer dimmed: it is the only thing on screen
     when you navigate back to it, and reading your own answers through
     70% opacity is not a reward. */
  .step-section.completed { opacity: 1; }

  .step-title {
    font-family: var(--st-mono);
    font-size: 0.68rem;
    font-weight: 400;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--st-text-2);
    margin: 0 0 10px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--st-hair);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .step-done {
    color: var(--st-ok);
    font-size: 0.9rem;
  }

  .step-info {
    font-size: 0.72rem;
    color: var(--st-text-3);
    margin: 0 0 10px;
    line-height: 1.4;
  }

  .step-info-auto {
    color: var(--st-ok);
    font-style: italic;
  }

  /* ─── Inputs ─── */
  .support-row { margin-bottom: 10px; }

  .support-label {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--st-text-2);
    display: block;
    margin-bottom: 4px;
  }

  .dof-inputs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .input-group {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .dof-input, .char-input {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 0.72rem;
  }

  .dof-name, .char-name {
    color: var(--st-text-2);
    font-weight: 500;
    min-width: 28px;
  }

  .dof-input input, .char-input input {
    width: 70px;
    padding: 4px 6px;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.75rem;
    font-family: var(--st-mono);
    text-align: right;
  }

  .dof-input input:focus, .char-input input:focus {
    outline: none;
    border-color: var(--st-focus);
  }

  .dof-unit, .char-unit {
    color: var(--st-text-3);
    font-size: 0.65rem;
  }

  /* ─── Verification ───────────────────────────────────────────────────
     Right, wrong and revealed are three OUTCOMES, so they are the three
     semantic tokens — never colour alone: correct and incorrect also carry
     a tick and a cross in the markup, and a revealed value is italic.
     ─────────────────────────────────────────────────────────────────── */
  .verif-correct input, input.verif-correct {
    border-color: var(--st-ok) !important;
    background: color-mix(in srgb, var(--st-ok) 10%, transparent);
  }

  .verif-incorrect input, input.verif-incorrect {
    border-color: var(--st-danger) !important;
    background: color-mix(in srgb, var(--st-danger) 10%, transparent);
  }

  input.revealed {
    color: var(--st-warn) !important;
    font-style: italic;
    cursor: default;
    background: color-mix(in srgb, var(--st-warn) 10%, transparent) !important;
    border-color: var(--st-warn) !important;
  }

  /* ─── Buttons ────────────────────────────────────────────────────────
     Verifying is the action of the step, so it is the one thing on the
     accent. Revealing the answer is the opposite of what the exercise is
     for: hairline, quiet, and it never competes.
     ─────────────────────────────────────────────────────────────────── */
  .verify-btn {
    margin-top: 8px;
    padding: 6px 16px;
    background: var(--st-accent-fill);
    border: 1px solid var(--st-accent-fill);
    border-radius: var(--st-radius);
    color: var(--st-text-on-accent);
    font-family: var(--st-sans);
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }

  .verify-btn:hover:not(:disabled) {
    background: var(--st-accent-fill-hover);
    border-color: var(--st-accent-fill-hover);
  }

  .verify-btn:disabled {
    background: none;
    color: var(--st-ok);
    border-color: var(--st-ok);
    cursor: default;
  }

  .reveal-btn {
    padding: 2px 8px;
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-3);
    font-family: var(--st-sans);
    font-size: 0.6rem;
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s;
    white-space: nowrap;
  }

  .reveal-btn:hover {
    color: var(--st-warn);
    border-color: var(--st-warn);
  }

  /* ─── Hints ─── */
  .hints { margin-top: 8px; }

  .hint {
    font-size: 0.7rem;
    color: var(--st-warn);
    margin: 2px 0;
    line-height: 1.4;
  }

  /* ─── Question groups ─── */
  .diagram-questions, .char-inputs {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* ─── Section data card ─── */
  .section-data-card {
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    padding: 10px 14px;
    margin-bottom: 16px;
  }

  .section-data-title {
    font-family: var(--st-mono);
    font-size: 0.66rem;
    font-weight: 400;
    color: var(--st-text-2);
    text-transform: uppercase;
    letter-spacing: 0.11em;
    display: block;
    margin-bottom: 8px;
  }

  .section-data-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 6px;
  }

  .section-data-item {
    display: flex;
    gap: 6px;
    align-items: baseline;
    font-size: 0.72rem;
  }

  .section-data-label {
    color: var(--st-text-3);
    font-weight: 500;
  }

  /* Given data IS a computed number — the one job of the value token. */
  .section-data-value {
    color: var(--st-value);
    font-family: var(--st-mono);
  }

  /* ─── Kinematic classification ─── */
  .kinematic-section {
    margin: 12px 0;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
  }

  .kinematic-label {
    font-size: 0.72rem;
    color: var(--st-text-2);
    font-weight: 600;
    display: block;
    margin-bottom: 8px;
  }

  .kinematic-options {
    display: flex;
    gap: 12px;
    margin-bottom: 4px;
  }

  .kinematic-degree {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 0.72rem;
  }

  .kinematic-degree input {
    width: 50px;
    padding: 4px 6px;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.75rem;
    font-family: var(--st-mono);
    text-align: center;
  }

  .kinematic-degree input:focus {
    outline: none;
    border-color: var(--st-focus);
  }

  /* ─── Radio options ─── */
  .radio-option {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 0.72rem;
    color: var(--st-text-2);
    cursor: pointer;
    padding: 3px 8px;
    border-radius: var(--st-radius);
    border: 1px solid transparent;
    transition: background 0.15s, border-color 0.15s, color 0.15s;
  }

  .radio-option:hover { background: var(--st-surface-3); }

  .radio-option input[type="radio"] {
    accent-color: var(--st-accent);
    margin: 0;
  }

  .radio-option.verif-correct {
    border-color: var(--st-ok);
    background: color-mix(in srgb, var(--st-ok) 10%, transparent);
    color: var(--st-ok);
  }

  .radio-option.verif-incorrect {
    border-color: var(--st-danger);
    background: color-mix(in srgb, var(--st-danger) 10%, transparent);
    color: var(--st-danger);
  }

  .radio-small {
    font-size: 0.65rem;
    padding: 2px 6px;
  }

  /* ─── Shape questions ─── */
  .shape-questions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 8px;
  }

  .shape-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 4px 8px;
    border-radius: var(--st-radius);
    border: 1px solid transparent;
    transition: background 0.15s, border-color 0.15s;
  }

  .shape-row.verif-correct {
    border-color: var(--st-ok);
    background: color-mix(in srgb, var(--st-ok) 8%, transparent);
  }

  .shape-row.verif-incorrect {
    border-color: var(--st-danger);
    background: color-mix(in srgb, var(--st-danger) 8%, transparent);
  }

  .shape-diagram-label {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--st-text-2);
    min-width: 60px;
  }

  .shape-options {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  .verify-btn-small {
    font-size: 0.68rem;
    padding: 4px 12px;
    margin-bottom: 12px;
  }

  /* ─── The drawn diagram ─── */
  .sketch-block { margin: 10px 0 6px; }

  .sketch-verdict {
    display: flex;
    gap: 12px;
    font-size: 0.7rem;
    margin-top: 6px;
  }

  .sv-ok { color: var(--st-ok); }
  .sv-bad { color: var(--st-danger); }

  .sketch-worst {
    margin: 4px 0 0;
    font-size: 0.68rem;
    color: var(--st-warn);
    line-height: 1.4;
  }

  .sketch-notes {
    margin: 4px 0 0;
    padding-left: 16px;
    font-size: 0.68rem;
    color: var(--st-warn);
    line-height: 1.4;
  }

  /* ─── Handing it in ─── */
  /* Same treatment as a step heading — it is a heading in the same panel —
     without pretending to be one. */
  .handin-title {
    font-family: var(--st-mono);
    font-size: 0.68rem;
    font-weight: 400;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--st-text-2);
    margin: 0 0 10px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--st-hair);
  }

  .handin { margin-top: 4px; }

  .handin-name {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.72rem;
    color: var(--st-text-2);
    margin-bottom: 8px;
  }

  .handin-name input {
    flex: 1;
    padding: 4px 6px;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-family: var(--st-sans);
    font-size: 0.75rem;
  }

  .handin-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /*
     Hairline, not accent. "Verify" is the action of the step on screen and
     owns the accent; handing in is available from the first answer and would
     otherwise sit beside it claiming to be equally what you came to do.
  */
  .handin-btn {
    background: none;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-family: var(--st-sans);
    font-size: 0.72rem;
    padding: 5px 12px;
    cursor: pointer;
    transition: border-color 0.12s, color 0.12s;
  }

  .handin-btn:hover { border-color: var(--st-hair-strong); color: var(--st-text); }

  .preview-btn { margin-top: 8px; }

  .handin-feedback {
    margin-top: 10px;
    padding: 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
  }

  .handin-code {
    width: 100%;
    margin-top: 8px;
    padding: 6px;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-family: var(--st-mono);
    font-size: 0.6rem;
    resize: vertical;
  }

  /* Its own name: `.hint` is the pedagogical hint — "check the sign" — and it
     is deliberately warn-coloured. A second rule with the same selector at the
     bottom of the file quietly repainted every one of them the colour of
     incidental text. */
  .handin-note {
    font-size: 0.68rem;
    color: var(--st-text-3);
    margin: 6px 0 0;
  }

  /* ─── Success banner ─── */
  .success-banner {
    background: color-mix(in srgb, var(--st-ok) 12%, transparent);
    border: 1px solid var(--st-ok);
    border-radius: var(--st-radius-lg);
    padding: 12px 16px;
    text-align: center;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--st-ok);
  }
</style>
