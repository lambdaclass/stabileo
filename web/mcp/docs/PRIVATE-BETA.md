# Stabileo MCP Local: private beta guide

This guide is for engineers trying Stabileo MCP Local before it is published. With Claude Desktop you need no programming and no terminal.

## What it is

An extension that gives your AI assistant (Claude Desktop, for instance) Stabileo's analysis engine. You ask in plain words for a structure to be modelled, analysed or a result checked, and the analysis runs on your computer with the same engine as the Stabileo app. At the end it gives you a link to open the model on stabileo.com and keep editing it.

Stabileo MCP will stay free for the engineers and companies who help us test it, commercial use included. It asks for no Stabileo account, no credits and no AI keys, and it sends no data to Stabileo.

## Before you start

- A computer with macOS, Windows or Linux.
- Claude Desktop installed and signed in (claude.ai/download). The extension brings what it needs; nothing else to install.
- The extension file we sent you: `stabileo-mcp-0.4.0-beta.7.mcpb`.

To check the file is the one we released, its SHA-256 fingerprint is in the message that came with it. On macOS: open Terminal, type `shasum -a 256 ` and drag the file into the window. On Windows: PowerShell, `Get-FileHash` and the file. The two must match.

## Install

1. Double-click `stabileo-mcp-0.3.0-beta.6.mcpb`. If it does not open in Claude Desktop, open Claude Desktop, go to Settings › Extensions and drag the file into that window.
2. Claude Desktop shows what the extension asks for:
   - the folder where it keeps models, reports and reproducibility files (by default `Stabileo MCP` in Documents);
   - the language of the app's messages: empty takes your computer's; `en`, `es` or `pt` sets it.
3. Accept. The extension shows as "Stabileo MCP Local (beta)", enabled.
4. In Settings › Extensions › Stabileo MCP Local (beta) › Tool permissions, Claude Desktop sets every tool to "Needs approval". To avoid approving every step, set them all to "Always allow" except "Delete a model": the extension only reads and writes in its folder, never replaces a file unless asked and makes no network connection. Or approve each with "Always allow" the first time it comes up.
5. Open a new chat, check with the + button that the extension is enabled, and write: "Using Stabileo, model a 6 m simply supported IPE 300 beam with 12 kN/m and give me the largest moment and the deflection."

If it answers with the moment (54 kN·m from the load, a little more with the beam's self-weight, which it includes unless told not to) and the deflection (12.1 mm without self-weight), and the viewer shows its figures under the answer (structure, reactions, M, V, N, deformed shape and 3D), it works.

## Use

- Ask as you would ask a colleague: "a duo-pitch portal frame of 20 m span", "add 0.8 kN/m of wind on the left column", "compare with HEB 200".
- For design: "give me the envelope of the beams' moments with the governing combination", "what is the moment 2 m from the support?", "what is the beam's L/δ?". A point load on a member needs no node added.
- To check a number from a hand calculation or another program: "verify that the left reaction is 36 kN". The answer says whether it agrees, with what tolerance, and whether the engine proved an error bound for that number.
- To go on in the app: "give me the link to open it in Stabileo". The link opens the model in Stabileo PRO; to edit and solve it there, the app asks for a free Stabileo account (sign-in with Google). The extension itself asks for none.
- To keep it: "save the model as shed.ded" or "make a PDF report". Files go to the folder you chose.

A conversation's models live in the extension's memory while Claude Desktop is open. Closing Claude Desktop, or restarting, updating or uninstalling the extension, loses them: they do not come back in the next session. Before that, ask for each model you want to keep to be saved ("save the model as shed.ded"); to pick one up another day, "open shed.ded". A file that was already written stays written even if you cancel the operation that was writing it; if it replaced another, the previous content does not come back.

## Update

When we send a new version, double-click the new `.mcpb`: it replaces the old one. Your folder and files are not touched. Quit and reopen Claude Desktop so every conversation uses the new version. The version installed is shown under Settings › Extensions › Stabileo MCP Local.

## Uninstall

Settings › Extensions › Stabileo MCP Local (beta) › Uninstall. The folder with your models and reports stays; delete it by hand if you no longer want it.

## When something goes wrong

| What happens | What to do |
|---|---|
| The assistant does not mention Stabileo or use its tools | Check the extension is enabled under Settings › Extensions. Quit and reopen Claude Desktop. Ask explicitly "using Stabileo". |
| A calculation takes long | Models above about a thousand members take tens of seconds for modal or buckling analysis. Stop the answer in Claude Desktop: the calculation is cancelled and the session's models are kept. After ten minutes it stops on its own. |
| The answer says "the session needs recovery" | The previous calculation process has not ended yet, and no other one may touch the session meanwhile. Wait a few seconds and ask again. If it lasts, quit and reopen Claude Desktop. |
| The answer carries a notice about an earlier operation (`supervisor_notices`) | It says what an operation you cancelled, or that was stopped, really did: whether it was confirmed, whether it had no effect, or which files it created or replaced. Nothing is undone silently, and a replaced file does not get its previous content back. |
| A `recovered-<date>` folder appears | After a failure the session could not be put back with certainty and each model was saved there. Ask "open recovered-…/m1-revision-3.ded" to go on; the answer said which of them might be a deleted model or a change never confirmed. |
| Claude Desktop says the extension stopped | Disable and enable it under Settings › Extensions, or restart Claude Desktop. If it happens again with the same model, save it and send us the file. |
| "… is outside the folder" | The extension reads and writes only in the folder you chose. Move the file there, or change the folder under Settings › Extensions › Stabileo MCP Local. |
| "… already exists" | Ask for another name, or ask explicitly for it to be replaced. |
| A result says "no equilibrium" or "did not converge" | The model has tension-only or compression-only members and the iteration found no solution. That result is not valid: check supports and loads, or make those members ordinary ones. |
| A number does not match yours | Ask it to "verify" your value. The answer shows the difference, the sign convention and the error bound. If a difference stays unexplained, send us the model. |

To start over: uninstall the extension, quit Claude Desktop, install the `.mcpb` again. Your files in the folder are not deleted.

## Ten requests to try

Paste them in a new chat. The expected values come from walking each request with the tools, without an assistant (`mcp/eval/beta-ten-walk.mjs`); a real assistant may take another path and round differently.

| # | Request | What you should see |
|---|---|---|
| 1 | Using Stabileo, model a 6 m simply supported IPE 300 beam with 12 kN/m downward and no self-weight. Largest moment, deflection and the link to open it. | 54 kN·m, 12.1 mm, a link to stabileo.com/app |
| 2 | Portal frame of 8 m span and 4 m height, fixed HEB 200 columns, IPE 330 beam. Dead 15 kN/m, live 10 kN/m, wind 5 kN/m horizontal on the left column. Combine 1.2D+1.6L and 1.2D+0.5L+1.6W and check horizontal equilibrium with wind. | The D case carries the self-weight (128.8 kN vertical reaction); with wind, ΣRx = −32 kN, verified |
| 3 | Generate a shed of 20 m span, 30 m long and 6 m clear height, with 0.3 kN/m² dead and 0.5 kN/m² live on the roof. Combine 1.2D+1.6L, give the governing forces, the first buckling factor and a PDF report. | Forces with member and unit, the first buckling factor with what it certifies (below 1, the structure does not carry that combination, and the answer must say so), the PDF in your folder |
| 4 | Another program gave me for the beam of request 1: left reaction −36 kN, moment 54 kN·m, deflection 12.1 cm. Verify each number. | −36: opposite sign (convention); 54: agrees; 12.1 cm: disagrees (it is 12.1 mm) |
| 5 | Open pro-diaphragm.ded (we sent it) and compute the displacements under wind. | It computes it as Stabileo PRO does: the roof nodes move together, as a plate rigid in its plane |
| 6 | A 5 m HEB 200 column pinned top and bottom with 300 kN. Compare the buckling factor with Euler by hand and run P-Delta. | Factor 5.27 (Euler about the weak axis); P-Delta converges and says whether its stability is proved |
| 7 | Two-storey building, 6 × 5 m, 3.5 m per storey. First modes and the mass each moves. | First mode near 3.6 Hz in y, second near 4.7 Hz in x, with their mass participation |
| 8 | Simply supported 7 m beam with 15 kN/m: compare IPE 300, 330 and 360 for deflection against L/300. | IPE 300 fails (28.8 mm against 23.3 mm with its self-weight); the lightest that passes is IPE 330 |
| 9 | Save a reproducibility bundle, replay it and explain what each fingerprint proves. | Replayed bit for bit; says modal, buckling and P-Delta are not in the fingerprints |
| 10 | Make the truss diagonals tension-only, add a case "d", put 2 t on a node in case D and solve. | Refuses "D" as ambiguous (one case's name, another's type) and asks for the id; 2 t = 19.61 kN; says whether the diagonals converged |

## Checking the package

1. Compare the file's SHA-256 with the one in `SHA256SUMS`, sent with the package (how, above in "Before you start").
2. After installing, ask the assistant "which version of Stabileo MCP and of the engine are you using?". If it does not know, Settings › Extensions › Stabileo MCP Local (beta) shows the version: it must be 0.4.0-beta.7.

## Limitations worth knowing

- It analyses 3D frames and trusses (members). It does not analyse plates or shells, and does not check sections against a design code.
- A project made in Stabileo PRO with diaphragms, connectors, its own self-weight rule or response-spectrum cases on a spectrum of its own is analysed as in PRO. When the spectrum is a seismic code's, those cases are left out, only if you accept it, and every answer says so. A project with supports in local axes or with plates is not analysed.
- Each number says whether the engine proved a bound on its error; a number without a certificate is computed, not proved.
- In full: `docs/LIMITATIONS.md` and `docs/TRUST.md`.

## What changes from earlier betas

Beta.6 is beta.5 with two corrections to its answers (P-Delta no longer says it converged when there is no second-order solution; the instructions to the assistant say what a crash leaves) and a stricter check of the files handed out. Beta.5 corrected beta.4: when it started, beta.4 could delete folders of other programs in the system's temporary folder whose name began the same way. Beta.5 deletes nothing when it starts, and when it ends it deletes only its own state folder, after checking it is the one it made. Do not install or use beta.4.

Since beta.4 the tool has a supervisor: a long calculation can be cancelled without losing the session, the session comes back on its own if the calculation process fails, and every interrupted operation says what it really did. For that, the models are kept in a temporary folder while the session lasts (see "What data goes where"). Beta.3 (`stabileo-mcp-0.3.0-beta.3.mcpb`) is kept only as a reference for diagnosis: do not install it next to beta.6.

## What data goes where

- **Stabileo** receives nothing. The extension does not connect to the internet; the link to open the model carries the model inside the link itself and is used only if you open it.
- **Your assistant's provider** (Anthropic, with Claude) receives the conversation, as in any chat, including the model's data and the results the extension gives the assistant.
- **Your computer** keeps the session's models in memory and in a state folder of its own (`stabileo-mcp-state-…`, in the system's temporary folder), deleted when the session ends normally (after a crash it stays, with that session's models, until you delete it or the system clears its temporary folder; the next session does not use it), which lets the models come back if a calculation is stopped; and the files you ask to save in your folder. Details in the privacy policy (`docs/PRIVACY.md`).

## Telling us what you found

At the end of the trial we ask for a short form: whether you could install it, whether you reached a first calculation, how long it took, what was confusing. If something fails along the way, send us:

1. what you asked the assistant (the text);
2. what it answered (a screenshot or the text);
3. if you can, the saved model (`.ded`) or the reproducibility file ("export a reproducibility bundle").

Nothing of this is sent on its own: you send it, through the channel we gave you with the invitation.
