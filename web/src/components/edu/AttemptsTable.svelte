<script lang="ts">
  import { allPages, assignmentsApi, type Assignment, type OwnerAttempt } from '../../lib/api/assignments';
  import { errorText } from '../../lib/api/error-text';
  import { slugifyTabName } from '../../lib/app-mode';
  import { saveFile } from '../../lib/export/save-file';
  import { EXAM_GRACE_MS } from '../../lib/store/exam-lock.svelte';
  import { t, tp } from '../../lib/i18n';
  import type { EduExerciseSpec } from './exercise-spec';
  import { exerciseFromEnvelope, gradeAttempt, gradesCsv, storedSubmission, type Grade } from './exam-grading';
  import { formatWhen } from './exam-time';
  import { initSolver } from '../../lib/engine/wasm-solver';
  import SubmissionReview from './SubmissionReview.svelte';

  interface Props { assignment: Assignment; oncounts?: (id: string, started: number, submitted: number) => void }
  let { assignment, oncounts }: Props = $props();

  type Status = 'submitted' | 'closed' | 'open';
  interface Row { attempt: OwnerAttempt; grade: Grade | null }

  let spec = $state.raw<EduExerciseSpec | null>(null);
  let rows = $state.raw<Row[]>([]);
  let loading = $state(true);
  let error = $state('');
  let opened = $state<string | null>(null);

  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => { now = Date.now(); }, 1000);
    return () => clearInterval(timer);
  });
  const statusOf = (a: OwnerAttempt, at: number): Status =>
    a.submitted_at ? 'submitted' : at > Date.parse(a.deadline_at) + EXAM_GRACE_MS ? 'closed' : 'open';
  const statusText = (s: Status) =>
    s === 'submitted' ? t('exam.attempt.submitted') : s === 'closed' ? t('exam.attempt.closed') : t('exam.attempt.open');

  let generation = 0;
  async function load(id: string) {
    const request = ++generation;
    loading = true;
    error = '';
    try {
      const full = await assignmentsApi.get(id);
      const all = await allPages(params => assignmentsApi.attempts(id, params));
      all.sort((a, b) => a.started_at.localeCompare(b.started_at) || a.id.localeCompare(b.id));
      const solverReady = await initSolver().then(() => true, () => false);
      if (request !== generation) return;
      const submitted = all.filter(a => a.submitted_at).length;
      if (all.length !== assignment.attempt_count || submitted !== assignment.submitted_count) oncounts?.(id, all.length, submitted);
      spec = exerciseFromEnvelope(full.exercise);
      rows = all.map((a) => ({
        attempt: a,
        grade: solverReady && spec && a.submitted_at ? gradeAttempt(spec, a.seed, a.answers, a.student.name ?? a.student.email, assignment.code) : null,
      }));
    } catch (e) {
      if (request === generation) error = errorText(e);
    } finally {
      if (request === generation) loading = false;
    }
  }

  $effect(() => {
    void load(assignment.id);
    return () => { generation++; };
  });

  function exportCsv() {
    const header = [t('exam.csv.name'), t('exam.csv.email'), t('exam.csv.started'), t('exam.csv.submitted'), t('exam.csv.status'), t('exam.csv.correct'), t('exam.csv.total'), t('exam.csv.percent')];
    const csv = gradesCsv(header, rows.map((r) => ({
      name: r.attempt.student.name ?? '',
      email: r.attempt.student.email,
      startedAt: r.attempt.started_at,
      submittedAt: r.attempt.submitted_at,
      status: statusText(statusOf(r.attempt, Date.now())),
      correct: r.grade?.correct ?? null,
      total: r.grade?.total ?? null,
    })));
    const slug = slugifyTabName(assignment.title);
    saveFile(`${slug}-${assignment.code}.csv`, () => new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  }
</script>

<div class="attempts" data-testid="attempts-table">
  {#if loading}
    <p class="muted">{t('exam.loading')}</p>
  {:else if error}
    <p class="warn" role="alert">{error}</p>
  {:else}
    {#if !spec}<p class="warn">{t('exam.unavailable.badExercise')}</p>{/if}
    <button class="act" onclick={() => load(assignment.id)}>{t('exam.refresh')}</button>
    {#if rows.length === 0}
      <p class="muted">{t('exam.mine.noAttempts')}</p>
    {:else}
      <div class="tools">
        <button class="act" onclick={exportCsv} data-testid="attempts-csv">{t('exam.mine.exportCsv')}</button>
      </div>
      <p class="note">{t('exam.mine.gradedHere')}</p>
      <div class="scroll">
        <table>
          <thead><tr><th>{t('exam.csv.name')}</th><th>{t('exam.csv.started')}</th><th>{t('exam.csv.status')}</th><th>{t('exam.mine.score')}</th><th></th></tr></thead>
          <tbody>
            {#each rows as r (r.attempt.id)}
              <tr data-testid="attempt-row">
                <td><div>{r.attempt.student.name ?? '—'}</div><div class="email">{r.attempt.student.email}</div></td>
                <td>{formatWhen(r.attempt.started_at)}</td>
                <td>{statusText(statusOf(r.attempt, now))}{#if r.attempt.submitted_at}<div class="email">{formatWhen(r.attempt.submitted_at)}</div>{/if}</td>
                <td data-testid="attempt-score">{r.grade ? tp('exam.mine.scoreValue', { correct: r.grade.correct, total: r.grade.total }) : r.attempt.submitted_at ? t('exam.cannotGrade') : '—'}</td>
                <td>{#if r.attempt.submitted_at}<button class="act" onclick={() => (opened = opened === r.attempt.id ? null : r.attempt.id)} data-testid="attempt-detail">{t('exam.mine.detail')}</button>{/if}</td>
              </tr>
              {#if opened === r.attempt.id}
                {@const submission = r.grade?.submission ?? storedSubmission(r.attempt.answers)}
                <tr><td colspan="5">
                  {#if r.grade && submission}<SubmissionReview {submission} {spec} onclose={() => (opened = null)} />
                  {:else if submission}
                    {#each submission.answers as row}<div>{row.label} · {row.answer} {row.unit ?? ''}</div>{/each}
                  {:else}<pre>{JSON.stringify(r.attempt.answers, null, 2)}</pre>{/if}
                </td></tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</div>

<style>
  .attempts { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; }
  .muted, .note { color: var(--st-text-3); font-size: 0.75rem; margin: 0; }
  .warn { color: var(--st-warn); font-size: 0.78rem; margin: 0; }
  .tools { display: flex; gap: 6px; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
  th { text-align: left; color: var(--st-text-3); font-weight: 600; padding: 4px 6px; border-bottom: 1px solid var(--st-hair); }
  td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); color: var(--st-text-2); vertical-align: top; }
  .email { color: var(--st-text-3); font-size: 0.7rem; }
  .act { background: none; border: 1px solid var(--st-hair); border-radius: var(--st-radius); color: var(--st-text-2); font-family: var(--st-sans); font-size: 0.7rem; padding: 3px 10px; cursor: pointer; white-space: nowrap; }
</style>
