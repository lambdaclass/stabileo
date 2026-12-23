import { trackUsage } from '../telemetry/usage';
import { milestone } from '../tracking/activity.svelte';

/** Usage events give the drop-off card by card; the first finished walkthrough is the milestone that can activate an account. */
export const tutorialEvents = {
  started(id: string): void {
    trackUsage('tutorial.start', { tutorial: id });
  },
  finished(id: string, activates: boolean): void {
    trackUsage('tutorial.done', { tutorial: id });
    if (activates) milestone('first_tutorial');
  },
  left(id: string, card: number, cards: number): void {
    trackUsage('tutorial.leave', { tutorial: id, at: `${id}:${card}`, card, cards });
  },
};
