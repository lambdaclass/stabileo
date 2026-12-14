import { authStore } from '../store/auth.svelte';
import { accountGate } from '../store/account-gate.svelte';
import { feedbackDialog } from '../store/feedback-dialog.svelte';

export function canSendFeedback(): boolean {
  return __PUBLIC_FEATURES__.accounts && (authStore.isAuthenticated || authStore.userLoginEnabled);
}

export function openFeedback(): void {
  accountGate.requireSignIn('feedback', () => (feedbackDialog.open = true));
}
