import type { AppCommandDoc } from '../capabilities/app-tool';
import type { StudyOutcome } from '../../store/study-runs';

/** How a command ended; `stays`: what it opened is what was asked for, so the chat does not come back over it. */
export interface CommandEnd extends StudyOutcome { stays?: boolean }

/** What only the chat can do, for the commands that are about its draft. */
export interface ChatHost { draft: boolean; apply(): Promise<StudyOutcome>; discard(): void }

export interface AppCommand extends AppCommandDoc {
  label: string;
  /** It reads or calculates the model, so a draft still waiting is applied first. */
  onModel?: boolean;
  /** Its numbers are the answer: the assistant is told them even when it asked for nothing after the steps. */
  reads?: boolean;
  run(settings: Readonly<Record<string, unknown>>, host: ChatHost): CommandEnd | Promise<CommandEnd>;
}
