# Versioning

The server follows semantic versioning on what assistants and files depend on:

| Changes | Version |
|---|---|
| A tool removed or renamed, an argument removed or its meaning changed, an answer field removed or its meaning changed, the bundle format changed | Major (minor while 0.x) |
| A tool, an argument or an answer field added; a refusal for an input that used to be accepted wrongly | Minor (patch while 0.x) |
| Fixes with the same interface; a new engine build with the same results | Patch |

Pre-releases are `0.x.y-beta.n` and are published under the npm `beta` tag.

The engine has its own version (`--version` prints both). A change in the engine's results is not a change of the MCP's interface, but it is recorded in the changelog with the reference tests it moved, and bundles made before it replay as "not identical" with the engine build named.

The bundle format is versioned on its own (`stabileo-bundle/2`); a server reads its own format and refuses others with a message.
