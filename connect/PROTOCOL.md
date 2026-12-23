# Stabileo Connect protocol, version 1

Stabileo Connect is a Windows program that links the web app with the structural programs open
on the same computer. The web app is the only place where models are translated; Connect and its
add-ins only extract each program's data and apply the changes they are sent.

```
browser tab ──ws──▶ Stabileo Connect ──COM──▶ STAAD.Pro (OpenSTAAD)
                         ▲ ▲
                         │ └──ws── Tekla bridge (Tekla Open API, one exe per Tekla version)
                         └────ws── Revit add-in (Revit API, inside Revit)
```

## Transport

- WebSocket on `127.0.0.1`, first free port of `47821`, `47822`, `47823`, path `/stabileo`,
  subprotocol `stabileo-connect.v1`. Connect never listens on other interfaces.
- Every message is one JSON object with `"v": 1`. UTF-8 text frames.
- A request carries `id` (a string unique per connection) and `type`. Its answer carries
  `re` (the request's id) and `ok`; when `ok` is false, `error: { code, message }`.
- An event carries `type` starting with `event.` and no `id`.

Error codes: `unpaired`, `badCode`, `tooManyTries`, `noSession`, `busy`, `program`, `timeout`,
`protocol`.

## Who may connect

**Browsers** must send an `Origin` header from the allowed list: `https://stabileo.com`,
`https://www.stabileo.com`, `https://staging.stabileo.com`, and `http://localhost:*` or
`http://127.0.0.1:*` for development. Any other origin is refused at the handshake.

A browser is trusted once it has been **paired**: Connect shows a six-digit code in its window;
the user types it in the app; Connect answers with a random token the browser keeps in
`localStorage` (`stabileo.connect.token`) and sends in every `hello`. Connect stores only a hash
of each token. A new code is drawn every time Connect starts; after five wrong tries pairing
stops (`tooManyTries`) until the user asks Connect for a new code.

**Providers** (the Revit add-in and the Tekla bridge) connect without an `Origin` and prove they
run as the same Windows user by sending the secret Connect writes at start to
`%LOCALAPPDATA%\Stabileo\Connect\provider.key`, under the user profile's own permissions.

## Browser messages

| type | request | answer |
|---|---|---|
| `hello` | `client: "stabileo-web"`, `version`, `token?` | `connect: { version, os }`, `paired` |
| `pair` | `code` | `token` |
| `sessions` | | `sessions: Session[]` |
| `read` | `session`, `what?: 'model' \| 'results'` | `snapshot: Snapshot` |
| `write` | `session`, `changes: Snapshot` | `applied`, `report: WriteReportItem[]` |

Before `paired` is true only `hello` and `pair` are answered; anything else gets `unpaired`.

Connect sends `event.sessions` with the full list whenever a program opens or closes a model.

```ts
Session = {
  id: string; program: 'staad' | 'revit' | 'tekla' | 'demo'; programVersion: string;
  document: { title: string; path: string };
  can: { read: boolean; write: Array<'std' | 'sections' | 'forces' | 'profiles'>; results?: boolean };
}
Snapshot = { format: 'staad.std' | 'revit' | 'tekla' | 'csi' | 'csi.results' | 'idea'; data: unknown }
WriteReportItem = { level: 'applied' | 'skipped' | 'failed'; code: string; at?: string; params?: object }
```

### What each program reads and writes

- **STAAD.Pro** (`staad.std`): `read` asks STAAD to save the open model and sends the `.std`
  text; `write` receives a whole `.std`, keeps a copy of the current file as
  `<name>.std.<yyyyMMdd-HHmmss>.bak`, writes the new text, and reopens it in STAAD.
- **Revit** (`revit`): `read` sends the analytical model as `web/src/lib/interop/revit/snapshot.ts`
  `RevitSnapshot` describes it; `write` receives `RevitChanges` and applies each member's section
  (a loaded family type) and end forces in one Revit transaction the user can undo.
- **Tekla Structures** (`tekla`): `read` sends `TeklaSnapshot` (`tekla/snapshot.ts`); `write`
  receives `TeklaChanges` and changes profiles and the End conditions attributes
  (`shear1/2`, `axial1/2`, `moment1/2`), committed as one undoable step.

- **SAP2000 and ETABS** (`csi`): `read` sends `CsiSnapshot` (`csi/snapshot.ts`): the open model
  as SAP2000's tables (the rows of an `.s2k` file), read through CSI's API in kN, m and °C with the
  user's units put back after. Objects are their unique names in SAP2000 and `label@story` in
  ETABS, as `.e2k` files name them; the tables also carry ETABS's stories, rigid diaphragms, the
  default mass source and each section's shear areas. `write` receives `CsiChanges`: each frame's
  new section by name, defined from its shape and dimensions (or properties) when the program has
  none of that name, then assigned. A `read` with `what: "results"` (the session says
  `can.results`) sends the analysis results the open model has as a `CsiSnapshot` of schema
  `stabileo.csi.results`, format `csi.results`: the program's own result tables (Joint
  Displacements, Joint Reactions, Element Forces, Base Reactions, Modal Participating Mass Ratios,
  ETABS's Story Drifts) for the linear static cases and linear-add combinations that have run and
  the first modal case that has, objects named as in the model. A model not analysed answers
  `noResults`.
- **IDEA StatiCa** (`idea`): `write` receives an `IdeaRequest`, saves the open model and its
  results and, with IDEA installed, a connection project made from them through IDEA's
  connection service. `read` (offered once such a project exists) opens the newest project,
  runs IDEA's CBFEM calculation and sends `IdeaCheckReport` (`connect/idea-checks.ts`): each
  connection's name, the Stabileo node it stands at, whether it passed, and IDEA's summary
  checks.

The snapshot types in `web/src/lib/interop/*/snapshot.ts` are the reference; the C# classes in
`Stabileo.Connect.Protocol` mirror them, and `fixtures/` holds files both sides' tests read.

## Provider messages

| direction | type | content |
|---|---|---|
| provider → Connect | `hello` | `client: "provider"`, `program`, `version`, `secret` |
| provider → Connect | `provider.sessions` | `sessions: Session[]` (ids local to the provider) |
| Connect → provider | `read`, `write` | as above, with the provider's session id |
| provider → Connect | answers | `re`, `ok`, as above |

Connect prefixes provider session ids with the provider's connection id, so the browser sees ids
unique across providers, and forwards `read` and `write` to the provider that owns the session.
A provider that disconnects takes its sessions with it.
