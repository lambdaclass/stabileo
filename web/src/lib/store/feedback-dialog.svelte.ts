export interface GlossaryTopic {
  language: string;
  regions: readonly string[];
}

let open = $state(false);
let glossary = $state.raw<GlossaryTopic | null>(null);
let hosts = 0;

export const feedbackDialog = {
  get open() { return open; },
  set open(v: boolean) {
    open = v;
    if (!v) glossary = null;
  },
  get glossary() { return glossary; },
  /** Whether a FeedbackDialog is mounted: the public pages run without the application, which mounts one. */
  get hosted() { return hosts > 0; },
  host(): () => void {
    hosts += 1;
    return () => { hosts -= 1; };
  },
  suggestTerm(topic: GlossaryTopic) {
    glossary = topic;
    open = true;
  },
};

export function glossaryMessage(topic: GlossaryTopic, region: string, text: string): string {
  const tag = region ? `${topic.language}-${region}` : topic.language;
  return `[${tag}] ${text}`;
}
