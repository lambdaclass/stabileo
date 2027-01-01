# Versioning

The server follows semantic versioning on what assistants and files depend on:

| Changes | Version |
|---|---|
| A tool removed or renamed, an argument removed or its meaning changed, an answer field removed or its meaning changed, the bundle format changed | Major (minor while 0.x) |
| A tool, an argument or an answer field added; a refusal for an input that used to be accepted wrongly | Minor (patch while 0.x) |
| Fixes with the same interface; a new engine build with the same results | Patch |

Pre-releases are `0.x.y-beta.n`. npm gives the version tagged `latest` to `npx -y @stabileo/mcp`. While there is no stable version, that is the newest beta; from the first stable one on, betas go under `beta` and only who asks for `@stabileo/mcp@beta` gets them. A version older than one already out goes under `release-<major>.<minor>`. `release.mjs` decides it from what npm has.

A version is published once and never changed. A bad one is deprecated on npm and in the MCP Registry, with the version to use instead, and stays downloadable so that bundles made with it can be replayed.

The engine has its own version (`--version` prints both). A change in the engine's results is not a change of the MCP's interface, but it is recorded in the changelog with the reference tests it moved, and bundles made before it replay as "not identical" with the engine build named.

The bundle format is versioned on its own (`stabileo-bundle/2`); a server reads its own format and refuses others with a message.
