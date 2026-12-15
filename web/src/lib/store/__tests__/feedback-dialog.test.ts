import { describe, expect, it } from 'vitest';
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

  it('tags the message with the language and the country it is about', () => {
    const topic = { language: 'es', regions: ['AR', 'UY'] };
    expect(glossaryMessage(topic, 'UY', 'encadenado: viga de amarre')).toBe('[es-UY] encadenado: viga de amarre');
    expect(glossaryMessage(topic, '', 'zuncho: viga collar')).toBe('[es] zuncho: viga collar');
  });
});
