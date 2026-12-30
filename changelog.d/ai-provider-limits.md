### Added

#### Stabileo AI: OpenRouter's limit is changed from the admin, and can be raised before it runs out (2026-12-30)

- The people the server names can change the limit of their environment's key from the OpenRouter page. It takes a recent sign-in, shows what would be left, never goes over the authorised maximum nor under the reserve, and counts only once OpenRouter is read and says so.
- A change whose answer is lost is shown as not confirmed and settled by reading. It is never sent twice.
- One of them can authorise raising production's limit automatically, by an amount, up to a cap per period and until a date. It is off by default, stops at anything out of the expected, and says so.
- Every change is recorded with who asked for it and what became of it, and told on the alert channel.
- Signing in to the admin with Google comes back to the page the person was on.
