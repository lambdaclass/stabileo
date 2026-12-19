# Dependencies and licences

The npm package has no runtime dependencies: these packages are bundled into it at build time. The list is written by the build (`mcp/dist/bundled-packages.json`) and the packaging refuses a licence outside MIT, ISC, BSD, Apache-2.0, MPL-2.0 and public-domain equivalents. Full licence texts are in `THIRD_PARTY_NOTICES.md` inside the package.

The supervisor (`supervisor.mjs`, since 0.3.0-beta.4) uses Node's built-in modules only and adds no package.

Stabileo itself, including the engine, is AGPL-3.0; the engine's Rust dependencies are listed in the repository's `THIRD_PARTY_NOTICES.md`, which the package includes.

| Package | Version | Licence | Comes with |
|---|---|---|---|
| @modelcontextprotocol/sdk | 1.32.2 | MIT | MCP SDK and its validation |
| ajv | 8.20.0 | MIT | MCP SDK and its validation |
| ajv-formats | 3.0.1 | MIT | MCP SDK and its validation |
| dxf-parser | 1.1.2 | MIT | The Stabileo app |
| fast-deep-equal | 3.1.3 | MIT | MCP SDK and its validation |
| fast-uri | 3.1.9 | BSD-3-Clause | MCP SDK and its validation |
| fflate | 0.8.3 | MIT | The Stabileo app |
| json-schema-traverse | 1.0.0 | MIT | MCP SDK and its validation |
| loglevel | 1.9.2 | MIT | The Stabileo app |
| polygon-clipping | 0.15.7 | MIT | The Stabileo app |
| robust-predicates | 3.0.3 | Unlicense | The Stabileo app |
| splaytree | 3.2.3 | MIT | The Stabileo app |
| svelte | 5.57.3 | MIT | The Stabileo app |
| three | 0.186.1 | MIT | The Stabileo app |
| zod | 4.6.7 | MIT | MCP SDK and its validation |
| zod-to-json-schema | 3.25.2 | ISC | MCP SDK and its validation |

All of them allow redistribution inside an AGPL-3.0 work with their notices kept, which `THIRD_PARTY_NOTICES.md` does. `ajv` is overridden to 8.20.0 for GHSA-2g4f-4pwh-qvx6. Build tools (Vite, Svelte compiler, TypeScript, Vitest, Playwright) are not distributed. The bundle also carries Svelte's runtime (MIT), which the app's compiled stores use.
