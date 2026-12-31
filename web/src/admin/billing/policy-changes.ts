/** What the form changed of a policy. A rule still undecided is refused by the server when sent back as it was. */
export function policyChanges(saved: Record<string, unknown>, edited: Record<string, unknown>): Record<string, unknown> {
  const wanted: Record<string, unknown> = { ...edited, welcome_expiry_days: edited.welcome_expiry_days ? Number(edited.welcome_expiry_days) : null };
  return Object.fromEntries(Object.entries(wanted).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key] ?? null)));
}
