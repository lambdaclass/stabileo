import type { AiImage } from '../attachments.svelte';
import type { AiIntent } from '../modes';
import type { ReviewedModel } from './reviewed';

/** A request to the AI, as the panel sends it: the words shown and what goes with them. */
export interface Asked {
  text?: string;
  /** What the AI reads instead of the words shown. */
  prompt?: string;
  checks?: string[];
  /** `checks` are sizes that can come down, not faults. */
  smaller?: boolean;
  digest?: string;
  /** `prompt` corrects what a review found (`repair.ts`): what comes of it is carried on. */
  repair?: true;
  intent?: AiIntent;
  keepReading?: boolean;
  appTurn?: number;
  images?: AiImage[];
  /** Work on this model and not on the one on the canvas. */
  on?: ReviewedModel;
  /** What the engine said of the model as last solved: sent for the AI to fix. */
  solver?: boolean;
}
