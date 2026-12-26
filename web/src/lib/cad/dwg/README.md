# DWG decoding

A DWG is read by [LibreDWG](https://www.gnu.org/software/libredwg/) compiled to WebAssembly, as
published in the npm package [`@mlightcad/libredwg-web`](https://www.npmjs.com/package/@mlightcad/libredwg-web)
**0.10.1**, pinned exactly in `web/package.json`.

| | |
|---|---|
| Source | <https://github.com/mlightcad/libredwg-web/tree/v0.10.1>, commit `47407cbc7dc489f58451c3b1acbbec8ad3966657` |
| Licence | GPL-3.0-or-later (LibreDWG, © Free Software Foundation); Stabileo is AGPL-3.0, and section 13 of both permits the combination. Full text and source offer: `web/scripts/licences/@mlightcad__libredwg-web.txt`, shipped in `THIRD_PARTY_NOTICES.md` and `/third-party-notices.txt` |
| Binary | `wasm/libredwg-web.wasm`, 7 880 687 bytes (1.09 MB brotli), SHA-256 `c97614412e3cdf44e62f520fa877a50f2304e415c009a4567cdfb957efa0a9f9`, checked by `__tests__/cad-dwg-binary.test.ts` |
| Provenance | npm provenance attestation (SLSA v1) from the repository's GitHub Actions; `npm view @mlightcad/libredwg-web@0.10.1 dist.attestations` |
| Runtime dependencies | none |

## How it runs

`read-file.ts` tells a DWG by its first six bytes (`AC1012`…`AC1032`) and, in a browser, hands the
bytes to `client.ts`, which compiles the binary once per page and starts a module worker
(`dwg.worker.ts`) for that one file. The worker instantiates LibreDWG, writes the drawing out as
DXF in the module's memory file system (`convert.ts`), decodes the text in its code page and parses
it with the same `parseCadDxf` a DXF goes through (`decode.ts`). It is terminated when it answers,
fails, passes the time limit or is aborted, which frees its memory. Nothing loads the decoder for a
DXF, a PDF, an image or the start of the app. In Node (tests) the same `decodeDwg` runs in process.

Demonstrated: DWG 2000 (AC1015), 2004 (AC1018), 2010 (AC1024) and 2018 (AC1032), from the reference
drawings under `cad/__tests__/fixtures/reference` (written by ACadSharp, an independent library)
and from real drawings in 2004 and 2018 versions. R13, R14, 2007 and 2013 are accepted but were not
tested. Entities read: whatever `parseCadDxf` reads from the DXF LibreDWG writes (lines,
polylines with bulges, arcs, circles, texts, inserts with their attributes, arrays and nesting).

## Rebuilding the binary from source

The published binary is built by the package's own CI with Emscripten 6.0.0. To build it locally:

```bash
git clone --branch v0.10.1 https://github.com/mlightcad/libredwg-web && cd libredwg-web
./autogen.sh
cd bindings/javascript
pnpm install
pnpm build:prepare && pnpm build:obj && pnpm build:wasm && pnpm copy
shasum -a 256 wasm/libredwg-web.wasm
```

Emscripten builds are not guaranteed to be byte-identical across toolchain versions; the decoding
is checked by the tests, not by the hash alone.

## Updating

1. Bump the exact version in `web/package.json` and run `npm install`.
2. Update the tag, commit and SHA-256 here and in `web/scripts/licences/@mlightcad__libredwg-web.txt`
   and `cad-dwg-binary.test.ts`; regenerate the notices with `node scripts/third-party-notices.mjs --write`.
3. Run the reader's tests: `cad-read-file`, `reference-reading`, `cad-vision-policy` and the DWG
   end-to-end specs. A drawing a new version reads differently shows up against the hand-written
   truth in `fixtures/reference/truth.ts`.
