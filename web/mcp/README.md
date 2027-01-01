# Stabileo MCP Local (beta)

Structural analysis for AI assistants, on your machine. Stabileo MCP Local gives an assistant that speaks the Model Context Protocol (Claude Desktop, Claude Code, Codex, Cursor and others) the tools to build 3D models of frames, trusses, slabs and walls and analyse them with [Stabileo](https://stabileo.com)'s open-source engine, which runs locally as WebAssembly.

- No cost during the beta, commercial use included. Open source under the AGPL-3.0, like the rest of Stabileo.
- No Stabileo account, no credits, no keys of any AI provider.
- No telemetry: the server makes no network connection.
- Every result says whether the engine proved a bound on its error ("certified") or not.
- The model opens in the Stabileo web app to keep editing it.

<!-- until-published -->
> Not on npm yet. Its terms will be announced before launch.
<!-- /until-published -->

Status: beta. Read [what it does not do](docs/LIMITATIONS.md) before relying on a result.

## What it does

| | |
|---|---|
| Build | 13 generators from Stabileo PRO (trusses, sheds, plane and space frames, grids, vaults, domes), models written member by member, slabs and walls with openings and elastic soil, or a Stabileo file |
| Change | Nodes, members, sections, end releases, tension-only members, supports, nodal and member loads, support settlements, load cases, combinations; rigid diaphragms, self-weight and mass; undo |
| Analyse | Linear static (every case and combination), modal, linear buckling and P-Delta under a named case or combination, response spectrum on a spectrum you give; every number with the engine's evidence of its own kind |
| Check | The app's Diagnostics on the model; numbers from another program or a hand calculation compared with the model |
| Exchange | Read and write SAP2000, ETABS, STAAD.Pro, SAF and IFC models; compare a SAP2000 or ETABS model with that program's own results; write an OpenSees script that checks the results with another engine |
| Keep | Reproducibility bundles that replay bit for bit, PDF calculation reports, .ded project files, a link that opens the model in Stabileo |

It does not check members, connections or foundations against a design code, and it does not generate wind or earthquake loads from a code. Nonlinear materials, staged construction and moving loads are not offered.

## Install

Claude Desktop: open the `.mcpb` file of the [latest release](https://github.com/lambdaclass/stabileo/releases?q=mcp). It brings everything it needs.

Other assistants need Node.js 20 or later ([nodejs.org](https://nodejs.org)) and one line:

```bash
claude mcp add --scope user stabileo -- npx -y @stabileo/mcp   # Claude Code
codex mcp add stabileo -- npx -y @stabileo/mcp                 # Codex
```

Cursor, VS Code, Gemini CLI and any other client, updates and removal: [docs/INSTALL.md](docs/INSTALL.md).

Check an installation with:

```bash
npx -y @stabileo/mcp --doctor
```

## Files

The server reads and writes in one folder: `Stabileo MCP` in your Documents, or the folder set in `STABILEO_MCP_DIR`. It never reads or writes outside it, and it does not replace a file unless asked to.

## Documentation

- [Installation](docs/INSTALL.md)
- [Over the network, for web assistants and offices](docs/REMOTE.md)
- [Models of SAP2000, ETABS, STAAD.Pro, SAF and IFC, and a second opinion](docs/INTEROP.md)
- [Tool catalogue](docs/TOOLS.md)
- [What a number means: validity, evidence, verify_result, bundles](docs/TRUST.md)
- [Engineering limitations](docs/LIMITATIONS.md)
- [Privacy](docs/PRIVACY.md)
- [Security](docs/SECURITY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Compatibility](docs/COMPATIBILITY.md)
- [Changelog](docs/CHANGELOG.md)

## License

GNU Affero General Public License v3.0. Bundled third-party packages and their licences: `THIRD_PARTY_NOTICES.md` in the package.
