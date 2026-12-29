let closed = $state(false);

/** The "Under audit" notice of the panels, closed in all of them until the app is opened again. Diagnostics keeps listing it. */
export const auditNotice = {
  get closed() { return closed; },
  close(): void { closed = true; },
  reopen(): void { closed = false; },
};
