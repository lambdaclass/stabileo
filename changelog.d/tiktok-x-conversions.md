### Added
#### Accounts that came from TikTok or X ads are recognised, and both platforms are told of sign-ups and first saves (2026-12-10)

An account now keeps the TikTok or X click id it arrived with (`ttclid`, `twclid`) and is filed
under its own channel, TikTok or X, in the admin's users, acquisition and spend pages, by the ad's
`utm_source`, by the click id alone, or by the referring site. With `TIKTOK_PIXEL_ID` and
`TIKTOK_EVENTS_ACCESS_TOKEN`, or `X_PIXEL_ID`, `X_CONVERSIONS_ACCESS_TOKEN` and the event ids
(`X_SIGN_UP_EVENT_ID`, `X_FIRST_SAVE_EVENT_ID`), the browser loads that platform's pixel and the
server reports each new account and first saved project to it, with the same event id on both
sides so it counts once. As with Meta, nothing loads and nothing is sent before the person accepts
advertising cookies, and withdrawing stops the trackers and deletes their cookies. The consent
banner and the privacy policy name TikTok and X, their cookies and where their data goes. Unset,
none of it is active.
