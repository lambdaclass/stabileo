### Added

#### Stabileo AI: OpenRouter's quota is watched, and somebody is told in time (2026-12-30)

- The admin has an OpenRouter page: what each environment's key has spent and has left, how long that lasts at the current pace, what the account's balance is when it may be read, and what is missing for a shortage to be seen in time.
- Alerts go to an ntfy topic as well as the page: at 70, 85 and 95 % of the limit, when what is left no longer covers the time somebody needs to step in, when it would run out before it renews, and when OpenRouter refuses a request over our own account. Critical ones nobody marks as seen are escalated.
- Production shows staging's totals beside its own, over a channel that can only read.
- None of it is in the path of a request: a monitor that fails changes no answer.
