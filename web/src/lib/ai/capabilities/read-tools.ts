/**
 * Tools that read the model and its results without changing them. The panel makes one call per
 * request, so it cannot hand a tool's result back within the turn; these are offered only where a
 * loop does (`readToolsOffered`), and their answers are the same digest a correction carries.
 */
import { findingLine, resultsDigest, type DigestInput, type Pointed } from '../feedback';

export const RESULTS_SUMMARY_TOOL = 'results_summary';
export const FAILED_CHECKS_TOOL = 'failed_checks';
export const READ_TOOLS: readonly string[] = [RESULTS_SUMMARY_TOOL, FAILED_CHECKS_TOOL];

/** Whether the caller hands tool results back to the model within a turn; the panel's single call does not. */
export const readToolsOffered = (loop: boolean): boolean => loop;

export function readToolDefinitions() {
  return [
    {
      name: RESULTS_SUMMARY_TOOL,
      description: 'Read the solved model in numbers: largest displacement and where, reactions, the highest code-check ratio and its members, the worst deflection, the steel weight. Changes nothing',
      input_schema: { type: 'object', properties: {}, required: [] },
    },
    {
      name: FAILED_CHECKS_TOOL,
      description: 'Read the checks that do not pass or need a look, each with the ids of its members and nodes, so a fix can name them. Changes nothing',
      input_schema: { type: 'object', properties: {}, required: [] },
    },
  ];
}

/** A read tool's answer from what is on hand; null for a name that is not one of them. */
export function runReadTool(name: string, on: DigestInput): string | null {
  if (name === RESULTS_SUMMARY_TOOL) return resultsDigest({ ...on, failing: [] }) || 'The model has no results; solve it first.';
  if (name === FAILED_CHECKS_TOOL) {
    const failing: readonly Pointed[] = on.failing ?? [];
    return failing.length ? failing.map((f) => `- ${findingLine(f)}`).join('\n') : 'Every check that ran passes.';
  }
  return null;
}
