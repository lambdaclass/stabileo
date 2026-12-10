### Changed
#### The editor downloads its texts in English and in the language being read, not in three languages (2026-12-10)

Opening the editor downloaded the Spanish, English and Portuguese dictionaries whatever the language (4.3 MB of JavaScript, 0.84 MB compressed). It now downloads English, which every language falls back on, and the language being read: 0.54 MB less to download before the editor opens in English or in any of the thirteen languages that already loaded on demand, 0.21 MB less in Spanish or Portuguese. Listings and sheet sets written in a language other than the interface's wait for that language before they are exported.
