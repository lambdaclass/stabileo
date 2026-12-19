export interface GlossaryTopic {
  language: string;
  regions: readonly string[];
}

let open = $state(false);
let glossary = $state.raw<GlossaryTopic | null>(null);
let aiTokens = $state.raw<{ onSent: () => void } | null>(null);
let hosts = 0;

export const feedbackDialog = {
  get open() { return open; },
  set open(v: boolean) {
    open = v;
    if (!v) {
      glossary = null;
      aiTokens = null;
    }
  },
  get glossary() { return glossary; },
  get aiTokens() { return aiTokens; },
  /** Whether a FeedbackDialog is mounted: the public pages run without the application, which mounts one. */
  get hosted() { return hosts > 0; },
  host(): () => void {
    hosts += 1;
    return () => { hosts -= 1; };
  },
  suggestTerm(topic: GlossaryTopic) {
    aiTokens = null;
    glossary = topic;
    open = true;
  },
  requestAiTokens(onSent: () => void = () => {}) {
    glossary = null;
    aiTokens = { onSent };
    open = true;
  },
};

export function glossaryMessage(topic: GlossaryTopic, region: string, text: string): string {
  const tag = region ? `${topic.language}-${region}` : topic.language;
  return `[${tag}] ${text}`;
}
