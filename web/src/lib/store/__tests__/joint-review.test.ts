import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import { jointReview, offerJointReview, runJointReview, fixJointsNow, dismissJoint, restoreJoint, recommendedJoints, closeJointPrompt, refreshJoints } from '../joint-review.svelte';

function crossingBeams() {
  const n = (x: number, y: number) => modelStore.addNode(x, y, 3);
  modelStore.addElement(n(0, 0), n(4, 0));
  modelStore.addElement(n(2, -2), n(2, 2));
  modelStore.addElement(n(6, 0), n(10, 0));
  modelStore.addElement(n(8, -2), n(8, 2));
}

describe('the joint review', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); refreshJoints(); jointReview.neverAsk = false; });

  it('asks once a session, only when there is something to review, and not again once told never', () => {
    offerJointReview();
    expect(jointReview.prompt, 'nothing to review: not asked').toBe('closed');
    crossingBeams();
    offerJointReview();
    expect(jointReview.prompt).toBe('ask');
    closeJointPrompt();
    offerJointReview();
    expect(jointReview.prompt, 'not now holds for the session').toBe('closed');
    modelStore.clear(); crossingBeams();
    offerJointReview();
    expect(jointReview.prompt, 'another project is asked again').toBe('ask');
    closeJointPrompt(true);
    modelStore.clear(); crossingBeams();
    offerJointReview();
    expect(jointReview.prompt).toBe('closed');
  });

  it('fixes the recommended but the ones set aside, in one undo step, and says what it made', async () => {
    crossingBeams();
    await runJointReview();
    expect(jointReview.findings).toHaveLength(2);
    const [kept, set] = jointReview.findings;
    dismissJoint(set!.key);
    expect(recommendedJoints().map((f) => f.key)).toEqual([kept!.key]);
    const before = modelStore.elements.size;
    const r = fixJointsNow(recommendedJoints().map((f) => f.key));
    expect(r.fixed).toEqual([kept!.key]);
    expect(modelStore.elements.size).toBe(before + 2);
    expect(jointReview.findings.map((f) => f.key), 'the one set aside is still there, still set aside').toEqual([set!.key]);
    expect(jointReview.fixed.map((f) => f.key)).toEqual([kept!.key]);
    restoreJoint(set!.key);
    expect(recommendedJoints()).toHaveLength(1);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(before);
  });
});
