# Marketing

## Description

Measuring advertising: which ads and channels bring accounts, whether those accounts use
Stabileo, and what each one cost. Lives in `stabileo_marketing`; schemas in `stabileo_repo`.
Clicks and the platforms' own attribution stay in the ad platforms' own managers; Stabileo keeps
what only it knows, the real accounts each campaign, ad set and ad brought and what they did, and
the spend it needs to put a cost on them.

## Features

- Advertising consent: the browser loads the Meta, TikTok and X pixels and GTM, and writes the
  `stb_visit` cookie, only after the person accepts advertising cookies; the banner appears only
  when tracking ids are configured. Without consent nothing is stored on the device and nothing
  reaches Meta, TikTok, X or Google. Withdrawing tells the loaded Meta and TikTok pixels and
  GTM to stop, sends X nothing more and keeps its pixel, which has no call for a withdrawal,
  from writing cookies again, and deletes every tracker's cookies. A `ttclid` or `twclid` is
  kept whole or not at all, never cut.
- Where each account came from (`signup_sources`): the UTM tags, `gclid`/`gbraid`/`wbraid`,
  `fbclid`, `ttclid`, `twclid`, `network`, referring host, landing page and first visit, sent with `/google/register`
  as `source`, with `trigger`, what asked for the account (`gate.<action>`, `register.<place>`,
  `account_button`, `link`). With consent they come from the `stb_visit` cookie (30 days). Without
  it the browser sends only `trigger`, and the server keeps only `trigger` whatever arrives: no
  UTM tags, click ids, referrer, landing page or page. A refusal also drops what the arrival
  address said. Global Privacy Control is a refusal, also over an acceptance stored before, and
  nothing can accept while the browser sends it. Saved in the sign-up's transaction
  (`config :stabileo_auth, :after_sign_up`); a source that does not validate is left out and never
  costs the sign-up. Classified into `channel` (google, meta, tiktok, x, search, social, referral,
  email, direct, other), `paid` (nil when only `fbclid` says Meta; true for a `ttclid` or a
  `twclid`, which only ad clicks carry) and `placement`. TikTok and X are told apart by
  `utm_source` (`tiktok`, `x`, `twitter`), by their click id alone, or by the referring host.
- Activity: the first analysis, save, export and finished walkthrough of each account
  (`account_milestones`) and the days it used the app (`account_active_days`), posted by the app to
  `/activity`, recorded only while the account's `usage_analytics` consent is granted. A local file
  save happens in the browser alone, so `first_save` is what the signed-in browser reports, once per
  account. The welcome walkthrough does not count as finishing one: it asks nothing of the reader.
- Two milestones are the server's own and a request cannot claim them: `activation`, the first
  `first_analysis` or `first_tutorial` within 7 days (604 800 s) of signing up, which is the
  conversion the ads optimise for, and `returned`, the first new day of use between days 1 and 7
  after the sign-up day (Buenos Aires days, as the acquisition report counts coming back).
- Conversions API: `CompleteRegistration` (event id = the account's id) on sign-up, `FirstSave`
  (`first_save-<account id>`) on the first save, `Activation` (`activation-<account id>`, with
  `custom_data.via` `solve` or `tutorial`) on activation and `ReturnVisit` (`return-<account id>`)
  on coming back, the last only from the server, queued with Oban only when `attribution` carries
  `consent: true` and the pixel id and token are configured, with the test event code when set. The
  pixel sends the same events with the same ids, so Meta counts each once. Email and account id go
  hashed (SHA-256), with the IP, user agent and `_fbp`/`_fbc`.
- TikTok gets the same four conversions and X the first three, each only when its own settings are complete, as
  one Oban job per platform. TikTok's Events API (`/open_api/v1.3/event/track/`, event source
  `web`) takes `CompleteRegistration` and the custom `FirstSave`, `Activation` (with `properties.via`) and `ReturnVisit` with the same event ids, the
  hashed email and account id, the IP, user agent, `_ttp` and `ttclid`, and the test event code
  when set. X's Conversions API (`/12/measurement/conversions/:pixel_id`, authenticated with the
  pixel's `X-Pixel-Token`) takes one conversion per event configured in X Events Manager
  (`X_SIGN_UP_EVENT_ID`, `X_FIRST_SAVE_EVENT_ID`, `X_ACTIVATION_EVENT_ID`), with the same id as `conversion_id`, the
  hashed email, the IP, user agent and `twclid`. Their pixels send the same events
  with the same ids. Both pixels load with their automatic reports off (TikTok's route changes;
  X's clicks, form fields, data layer and dwell time).
- Settings are deploy secrets: `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` (secret),
  `META_CAPI_TEST_EVENT_CODE`, `GTM_CONTAINER_ID`, `TIKTOK_PIXEL_ID`,
  `TIKTOK_EVENTS_ACCESS_TOKEN` (secret), `TIKTOK_TEST_EVENT_CODE`, `X_PIXEL_ID`,
  `X_CONVERSIONS_ACCESS_TOKEN` (secret), `X_SIGN_UP_EVENT_ID`, `X_FIRST_SAVE_EVENT_ID`,
  `X_ACTIVATION_EVENT_ID`. A
  malformed id counts as unset. The admin site shows them read-only (a token only as set or
  not), with the URL parameters to paste into every ad.
- Acquisition, from our database alone: per channel, trigger and campaign, the period's new accounts
  and how many activated, finished a walkthrough, solved, saved, exported and came back between days
  1 and 7, with the median hours to the first save and to activation; each campaign opens into
  its ad sets and ads by UTM (`utm_campaign`, `utm_term`, `utm_content`). Days are Buenos Aires days.
- Spend (`ad_spend`): what a campaign, ad set or ad cost between two days, from three sources:
  Meta's Marketing API (`StabileoMarketing.Workers.MetaSpendSync`, daily at 09:00 UTC in
  production and on demand anywhere, one sync at a time, the last 30 days per ad and day), a CSV
  exported from Ads Manager (English or Spanish headers; the amount column names the currency;
  rows of a file with the same names and days are added up), or typed by an admin. A line is
  unique per source, level, span, currency and the platform's ad id, and writing it again
  replaces the amount. A sync reads its window a calendar month at a time and, only once every
  page arrived, replaces the window in one transaction: Meta revises recent days and stops
  reporting some. Its lines carry Meta's campaign, ad set and ad ids; spend is still matched
  to accounts by name, so lines outside the window keep the names they were read with. When Meta refuses for too many calls the job is not retried and no sync calls
  it again until the wait it gave is over. A campaign's day counts once: Meta's lines win over an
  import, and an import over what was typed.
  The acquisition report puts the window's spend, prorated by the days a line
  shares with it, on every channel, campaign, ad set and ad, matched by channel and by the
  case-insensitive names the ads send; a campaign or ad that spent without bringing an account
  shows too. The admin site divides it by accounts, or by those that activated, solved, saved or exported.
  Settings: `META_ADS_ACCOUNT_ID`, and `META_ADS_ACCESS_TOKEN` (a system user's, with `ads_read`;
  without it the Conversions API token is used). The last sync's outcome is kept in the
  `meta_ad_spend_sync` setting.

## Data Model

| Table | Fields | Notes |
|---|---|---|
| `signup_sources` | `account_id` (unique), `channel`, `paid`, `utm_*`, `gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`, `twclid`, `network`, `referrer` (host), `landing_path`, `first_seen_at`, `trigger`, `placement` | One per account, written once |
| `account_milestones` | `account_id`, `kind` (`first_analysis`, `first_save`, `first_export`, `first_tutorial`; the server's `activation`, `returned`), `occurred_at` | Unique per account and kind |
| `account_active_days` | `account_id`, `day` (Buenos Aires) | Unique per account and day |
| `ad_spend` | `source` (`meta_api`, `manual`, `import`), `channel`, `campaign`, `ad_set` and `ad` (empty for the level above), `campaign_external_id`, `ad_set_external_id` and `ad_external_id` (the platform's ids, empty for a CSV or typed line), `day_from`, `day_to`, `amount` (decimal), `currency`, `impressions` and `clicks` (link clicks; nil for a CSV or typed line), `created_by_id` | Unique per source, level, span, currency and `ad_external_id` |
| `oban_jobs` | Oban | Queues `ad_conversions` and `ad_spend`; `Lifeline` rescues jobs a deploy left executing; `Cron` runs the daily spend sync |

## Endpoints

| Method | Path | Auth | Answer |
|---|---|---|---|
| `GET` | `/api/v1/marketing/tracking` | public | `{meta_pixel_id, gtm_container_id, tiktok_pixel_id, x_pixel_id, x_sign_up_event_id, x_first_save_event_id, x_activation_event_id}` (X's events as `tw-<pixel>-<event>`), cacheable 5 min |
| `POST` | `/api/v1/marketing/activity` | account | `{milestones?: [kind] (≤4), attribution?, page?}` → `{recorded: [kind]}`, the server's `activation` and `returned` included when this call reached them; 422 for anything but a short list of names; 429 past 30 a minute from one address |
| `GET` | `/api/v1/admin/marketing/settings` | admin | `{meta_pixel_id, gtm_container_id, meta_capi_access_token: bool, meta_capi_test_event_code, tiktok_pixel_id, tiktok_events_access_token: bool, tiktok_test_event_code, x_pixel_id, x_conversions_access_token: bool, x_sign_up_event_id, x_first_save_event_id, x_activation_event_id}` |
| `GET` | `/api/v1/admin/marketing/acquisition` | admin | `days` (1 to 366, 30) or `from`/`to`; `campaigns[].ad_sets[].ads[]`; every level and the totals carry `spend: [{currency, amount}]`, `impressions` and `clicks` (nil where no line has them); `totals.ads` counts only the accounts an ad brought |
| `GET` | `/api/v1/admin/marketing/ad-accounts` | admin | Same period as acquisition. The accounts an ad brought, newest first and at most 1000 (`truncated` says when there were more): each with its ad, `outcome` (`solved`, `tutorial`, `none`, or `untracked` when it shares no usage data and reached nothing), the first-result, save and export times, whether Activation was reported, coming back in days 1 to 7, `retained` (met the admin's active definition from day 8 on, counting only the days from day 8, with `retained_on` the first day it did), days used and today's lifecycle category. `totals` and `organic` (the period's accounts no ad brought) sum them; their rates leave untracked accounts out and count an account only once the days they ask about have ended (`{count, of}`). `retention` gives the definition used and `judged_after`, the day after sign-up from which staying is judged: a week past the first day the definition could be met. `so_far` is the funnel, each step inside the one before and whatever the account's age: `first_result`, then `returned_week1`, then `retained`. `retained_by_outcome` splits staying by what the account did first; `cohorts` group by sign-up week (Monday) with weeks 1 to 4 |
| `GET` | `/api/v1/admin/marketing/lifecycle` | admin | same period, optional `institution`, and optionally a definition of active (below; without one, the panel's) → `daily[{date, signups, active}]`, `categories` (`new`, `active`, `occasional`, `dormant`, `never_returned`, `untracked`) on the last day, `definition`; 422 with `details.definition` |
| `GET` | `/api/v1/admin/marketing/active-definition` | admin | the panel's definition of active: `{min_days, window, weeks, min_weeks, require}` |
| `PUT` | `/api/v1/admin/marketing/active-definition` | admin | a definition → the saved one, for every admin; 422 with `details.definition`; audited as `active_definition.update` |
| `GET` | `/api/v1/admin/marketing/spend` | admin | `{data, meta}`; `source`, `channel`, `search` |
| `POST` | `/api/v1/admin/marketing/spend` | admin | a manual line → 201; 422 for a bad one; audited as `ad_spend.create` |
| `DELETE` | `/api/v1/admin/marketing/spend/:id` | admin | 200, 404; audited as `ad_spend.delete` |
| `POST` | `/api/v1/admin/marketing/spend/import` | admin | `{csv, channel}` → `{lines}`; 422 with `details.csv`; audited as `ad_spend.import` |
| `POST` | `/api/v1/admin/marketing/spend/sync` | admin | `{days}` (1 to 400) → 202, queues the Meta sync; 422 when it is not configured |

`/google/register` (accounts) also takes `source` and `attribution` (`{consent, fbp, fbc, ttp, ttclid, twclid}`); the
admin's `/users` rows carry `signup_source` and `milestones`, and `/users?channel=` filters by
channel (`unknown` for accounts without a source). Auth does not read marketing tables: both go
through `config :stabileo_auth, :admin_accounts, StabileoMarketing.AdminAccounts`.

### Who is active

A definition is one of two, read by `StabileoMarketing.ActiveDefinition`:

- days in a period: `min_days` (1 to 31, 2) of the last `window` days (1 to 90, 30);
- a weekly habit, when `weeks` is given (2 to 12): `min_days` days a week (1 to 7, 1) in `min_weeks`
  of the last `weeks` weeks (all of them by default). Weeks are blocks of 7 days counted back from
  the day looked at, so the figure does not depend on the day of the week. `window` is answered as
  `weeks * 7`.

Either may add `require`: a milestone reached by that day, however long ago, since only the first of
each kind is kept. The panel's definition lives in the `active_definition` setting and is what
`/lifecycle` and `/users` use when the request brings none; a request's own applies to it alone.

## Permissions

Tracking ids are public. Activity is the signed-in account's own. Everything under
`/admin/marketing` is for every admin.

## Concurrency Invariants and Idempotency

- `signup_sources.account_id`, `account_milestones (account_id, kind)` and
  `account_active_days (account_id, day)` are unique indexes; milestones and days are written with
  `ON CONFLICT DO NOTHING`, so `FirstSave`, `Activation` and `ReturnVisit` are queued only by the
  request that inserted their row, and the day, the milestones and the jobs are written in one
  transaction.
- `active_definition` is one row of `system_settings`, replaced whole: of two admins saving at once
  the last wins, and both are in the audit log.

## Non-functional Requirements

- Nothing is sent to Meta, TikTok, X or Google without consent and the ids; the browser loads no
  tracker for an automated browser, with the accounts feature off, inside the register page's
  editor frame, or without ids; a tracker's failure never breaks a sign-up. No pixel and no GTM
  event ever receives the URL fragment, where a shared model lives: the TikTok and X pixels
  report the address as they start, so they are not started, nor told anything, while it carries
  one.
- Conversion calls go through `StabileoMarketing.HttpClient` (`:httpc` with peer
  verification), replaceable in tests. A 4xx other than 429 cancels the job; anything else
  retries. TikTok answers a refusal with HTTP 200 and a `code` in the body: 0 and 20001 are
  sent, 40100 (too many calls) and codes outside 40000 to 49999 retry, any other 4xxxx cancels.

## Dependencies

`stabileo_auth` (sign-up hook, admin plug, consents), Oban, Meta Conversions API, TikTok Events
API, X Conversions API.

## Demo Data

None: the seeds create no sources.

## Test Scenarios

| Scenario | Expected |
|---|---|
| Sign-up from a Meta ad with consent, pixel and token configured | Source row (meta, paid, campaign), one `CompleteRegistration` job with the account id, hashed email, fbp/fbc; no token in the args |
| Sign-up from a TikTok or an X ad with consent and that platform's settings | Source row (tiktok or x, paid, click id), one job for that platform alone with the account's hashed id as the event or conversion id; no token in the args |
| Sign-up with every platform set | One job each for Meta, TikTok and X |
| X without an event id for the conversion | No X job |
| Sign-up without advertising consent | Source row kept, no job |
| Sign-up without pixel or token | Source row (direct), no job |
| A source that does not validate, a NUL in a cookie | The account is created; the field is cut or dropped |
| Activity twice with `first_save`, with usage consent | Recorded once, one `FirstSave` job (with advertising consent), one active day |
| Activity from an account that does not share usage | Nothing recorded, no job |
| The first analysis or finished walkthrough in the first week | `activation` recorded once, one `Activation` job per configured platform with `via`; none after the first week; recorded without advertising consent, sent nowhere |
| A request naming `activation` or `returned` | Ignored |
| The first new day between days 1 and 7 | `returned` once, one `ReturnVisit` job for Meta and TikTok, none for X; nothing on the sign-up day or after day 7 |
| Acquisition | Campaigns open into ad sets and ads, with accounts and saves; days cut at 03:00 UTC |
| Spend | Lines spanning days count in proportion to the days in the window; every level carries its spend per currency; a campaign that spent without accounts appears; Ads Manager CSVs in English or Spanish import, thousands separators read in either convention, same-named rows add up, and importing again replaces; a campaign's day counts once across sources |
| Meta spend sync | Asks a month at a time, follows the API's pages and fails rather than save part; replaces its window; keeps Meta's ids; a rate limit is not retried and is waited out; the daily run only in production; does nothing without an ad account |
