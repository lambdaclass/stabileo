import { describe, expect, it, vi } from 'vitest';
import { feedbackDialog, glossaryMessage } from '../feedback-dialog.svelte';

describe('feedback dialog', () => {
  it('opens on a glossary suggestion and forgets it when closed', () => {
    feedbackDialog.suggestTerm({ language: 'es', regions: ['AR', 'UY'] });
    expect(feedbackDialog.open).toBe(true);
    expect(feedbackDialog.glossary).toEqual({ language: 'es', regions: ['AR', 'UY'] });

    feedbackDialog.open = false;
    expect(feedbackDialog.glossary).toBeNull();

    feedbackDialog.open = true;
    expect(feedbackDialog.glossary).toBeNull();
    feedbackDialog.open = false;
  });

  it('opens for AI tokens, runs the callback it was given, and forgets it when closed', () => {
    const sent = vi.fn();
    feedbackDialog.suggestTerm({ language: 'es', regions: ['AR'] });
    feedbackDialog.requestAiTokens(sent);
    expect(feedbackDialog.open).toBe(true);
    expect(feedbackDialog.glossary).toBeNull();
    feedbackDialog.aiTokens?.onSent();
    expect(sent).toHaveBeenCalledOnce();

    feedbackDialog.suggestTerm({ language: 'es', regions: ['AR'] });
    expect(feedbackDialog.aiTokens).toBeNull();

    feedbackDialog.requestAiTokens();
    feedbackDialog.open = false;
    expect(feedbackDialog.aiTokens).toBeNull();
  });

  it('tags the message with the language and the country it is about', () => {
    const topic = { language: 'es', regions: ['AR', 'UY'] };
    expect(glossaryMessage(topic, 'UY', 'encadenado: viga de amarre')).toBe('[es-UY] encadenado: viga de amarre');
    expect(glossaryMessage(topic, '', 'zuncho: viga collar')).toBe('[es] zuncho: viga collar');
  });
});
