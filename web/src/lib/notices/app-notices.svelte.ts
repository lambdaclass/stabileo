import { tokensReceived } from '../ai/tokens-received.svelte';
import { i18n } from '../i18n';
import { communityInvite } from '../community/invite.svelte';
import { shouldShowDisclaimer, acknowledgeDisclaimer } from '../legal/disclaimer';
import { markVideosOffered, publishedVideos, videosOffered } from '../pro/videos';
import { dismissWhatsNew, isFirstVisit, shouldShowWhatsNew } from '../release/whats-new';
import { authStore } from '../store/auth.svelte';
import { jointReview } from '../store/joint-review.svelte';
import { uiStore } from '../store/ui.svelte';
import { workspaceSaveStatus } from '../store/workspace-save-status.svelte';
import { usageConsent } from '../telemetry/consent.svelte';
import { solveSignal } from '../telemetry/solve-signal.svelte';
import { adConsent } from '../tracking/ad-consent.svelte';
import { nextNotice, type AppNotice } from './notice-order';

// The notices that are asked once are not shown to automated browsers, so they cannot sit over what an end-to-end test clicks.
const automated = typeof navigator !== 'undefined' && navigator.webdriver === true;

if (!automated && isFirstVisit()) dismissWhatsNew();

let whatsNew = $state(!automated && shouldShowWhatsNew());
let disclaimer = $state(!automated && shouldShowDisclaimer());
let videos = $state(!videosOffered());

export const appNotices = {
  closeWhatsNew(): void { dismissWhatsNew(); whatsNew = false; },
  closeDisclaimer(): void { acknowledgeDisclaimer(); disclaimer = false; },
  closeVideos(): void { markVideosOffered(); videos = false; },

  /** `restore`: a saved project is on offer. `exam`: an exam room. `quiet`: embedded, or behind the public site. `crowded`: a phone's panel or the tour is open. */
  next({ restore, exam, quiet, crowded }: { restore: boolean; exam: boolean; quiet: boolean; crowded: boolean }): AppNotice | null {
    const accounts = __PUBLIC_FEATURES__.accounts && !quiet;
    return nextNotice({
      saveFailed: __PUBLIC_FEATURES__.proPlatesUnified ? workspaceSaveStatus.shown : workspaceSaveStatus.failed,
      liveCalcFailed: !!uiStore.liveCalcError,
      disclaimer: accounts && !exam && disclaimer && solveSignal.count > 0 && solveSignal.lastOk,
      joints: jointReview.prompt !== 'closed' && uiStore.analysisMode === 'pro',
      restore,
      whatsNew: !quiet && !exam && whatsNew,
      tokensReceived: accounts && !exam && authStore.aiServiceEnabled && tokensReceived.micros !== null,
      usage: accounts && !automated && !usageConsent.decided && authStore.usageTelemetryEnabled,
      community: accounts && !exam && !uiStore.viewerMode && communityInvite.waiting,
      videos: !quiet && videos && uiStore.appMode === 'pro' && !uiStore.viewerMode && !!publishedVideos(i18n.locale)[0],
    }, crowded || adConsent.asking);
  },
};
