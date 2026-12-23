### Added
#### The first result is the conversion: Activation and ReturnVisit for Meta, TikTok and X, and the tutorials measured card by card (2026-12-21)

An account activates when, within a week of signing up, it solves a model for the first time or
finishes a tutorial (the welcome does not count). The browser's pixels and the server's conversion
APIs report it once, as `Activation` with the same event id on both sides and `via` (`solve` or
`tutorial`), so an ad set can be optimised for people who got a result rather than for sign-ups.
`ReturnVisit` goes from the server to Meta and TikTok when the account comes back on another day of
its first week. X gets `Activation` once `X_ACTIVATION_EVENT_ID` is set. Nothing is sent without
advertising consent, as before.

The admin site shows activated accounts, the hours to activation and the spend per activated account
for every channel, campaign, ad set and ad, an Activated step in the growth funnel, and a Tutorials
panel with the visits that started and finished each tutorial and the cards where it is most often
left. The ads sign-up page now shares anonymous usage unless the person unticks it, as every other
sign-up does; without it none of an account's activity, and no conversion after the sign-up, is
recorded. The privacy policy and the usage-data page list the new events in their 16 languages.

The Advertising page opens with one funnel from spend to the accounts that stay: spend, impressions
and clicks from the ad platforms, then the same accounts in Stabileo (accounts, first result, back in
week 1, stayed), each step inside the one before, with the share between every two steps and what
each costs. Staying is the admin's definition of an active account, met after the first week. A
click on a Stabileo step shows its accounts in the list below, whose counts match the step's.

Below it, the accounts the ads brought, one by one: who each is, the campaign,
ad set and ad, whether it solved a model, only finished a tutorial or did neither, whether it came
back in its first week and kept using Stabileo after it, and where it stands today, with filters,
search, CSV export and a link to the account. Above the list, who stays split by
what they did first (beside the accounts no ad brought), and each sign-up week's use in weeks 1 to 4.
Accounts that share no usage data are counted apart and left out of every rate.

The privacy policy and the usage-data page are dated December 23, 2026, on their own date: the terms
keep theirs, so no account has to accept them again. The usage-data switch, the sign-up box and the
editor's sign-up notice no longer call the data "anonymous": with an account, the same switch also
records the account's activity, and they now say so, in every language.
