# Stabileo MCP Local: private beta guide

This guide is for engineers trying Stabileo MCP Local before it is published. With Claude Desktop you need no programming and no terminal.

## What it is

An extension that gives your AI assistant (Claude Desktop, for instance) Stabileo's analysis engine. You ask in plain words for a structure to be modelled, analysed or a result checked, and the analysis runs on your computer with the same engine as the Stabileo app. At the end it gives you a link to open the model on stabileo.com and keep editing it.

During the beta it has no cost, commercial use included; the terms of the published version will be announced before launch. It asks for no Stabileo account, no credits and no AI keys, and it sends no data to Stabileo.

## Before you start

- A computer with macOS, Windows or Linux.
- Claude Desktop installed and signed in (claude.ai/download). The extension brings what it needs; nothing else to install.
- The extension file we sent you: `stabileo-mcp-0.3.0-beta.3.mcpb`.

To check the file is the one we released, its SHA-256 fingerprint is in the message that came with it. On macOS: open Terminal, type `shasum -a 256 ` and drag the file into the window. On Windows: PowerShell, `Get-FileHash` and the file. The two must match.

## Install

1. Double-click `stabileo-mcp-0.3.0-beta.3.mcpb`. If it does not open in Claude Desktop, open Claude Desktop, go to Settings › Extensions and drag the file into that window.
2. Claude Desktop shows what the extension asks for:
   - the folder where it keeps models, reports and reproducibility files (by default `Stabileo MCP` in Documents);
   - the language of the app's messages (`en`, `es` or `pt`).
3. Accept. The extension shows as "Stabileo MCP Local (beta)", enabled.
4. Open a new chat and write: "Using Stabileo, model a 6 m simply supported IPE 300 beam with 12 kN/m and give me the largest moment and the deflection."

If it answers with the moment (54 kN·m from the load, a little more with the beam's self-weight, which it includes unless told not to), the deflection and a link to open the model, it works.

## Use

- Ask as you would ask a colleague: "a duo-pitch portal frame of 20 m span", "add 0.8 kN/m of wind on the left column", "compare with HEB 200".
- To check a number from a hand calculation or another program: "verify that the left reaction is 36 kN". The answer says whether it agrees, with what tolerance, and whether the engine proved an error bound for that number.
- To go on in the app: "give me the link to open it in Stabileo".
- To keep it: "save the model as shed.ded" or "make a PDF report". Files go to the folder you chose.

A conversation's models live in the extension's memory while Claude Desktop is open. To keep them, ask for them to be saved to a file; to pick one up another day, "open shed.ded".

## Update

When we send a new version, double-click the new `.mcpb`: it replaces the old one. Your folder and files are not touched. Quit and reopen Claude Desktop so every conversation uses the new version. The version installed is shown under Settings › Extensions › Stabileo MCP Local.

## Uninstall

Settings › Extensions › Stabileo MCP Local (beta) › Uninstall. The folder with your models and reports stays; delete it by hand if you no longer want it.

## When something goes wrong

| What happens | What to do |
|---|---|
| The assistant does not mention Stabileo or use its tools | Check the extension is enabled under Settings › Extensions. Quit and reopen Claude Desktop. Ask explicitly "using Stabileo". |
| A calculation takes long | Models above about a thousand members take tens of seconds for modal or buckling analysis. After more than two minutes, quit and reopen Claude Desktop (models not saved to a file are lost). |
| Claude Desktop says the extension stopped | Disable and enable it under Settings › Extensions, or restart Claude Desktop. If it happens again with the same model, save it and send us the file. |
| "… is outside the folder" | The extension reads and writes only in the folder you chose. Move the file there, or change the folder under Settings › Extensions › Stabileo MCP Local. |
| "… already exists" | Ask for another name, or ask explicitly for it to be replaced. |
| A result says "no equilibrium" or "did not converge" | The model has tension-only or compression-only members and the iteration found no solution. That result is not valid: check supports and loads, or make those members ordinary ones. |
| A number does not match yours | Ask it to "verify" your value. The answer shows the difference, the sign convention and the error bound. If a difference stays unexplained, send us the model. |

To start over: uninstall the extension, quit Claude Desktop, install the `.mcpb` again. Your files in the folder are not deleted.

## What data goes where

- **Stabileo** receives nothing. The extension does not connect to the internet; the link to open the model carries the model inside the link itself and is used only if you open it.
- **Your assistant's provider** (Anthropic, with Claude) receives the conversation, as in any chat, including the model's data and the results the extension gives the assistant.
- **Your computer** keeps the models in memory during the session, and the files you ask to save in your folder.

## Telling us what you found

At the end of the trial we ask for a short form: whether you could install it, whether you reached a first calculation, how long it took, what was confusing. If something fails along the way, send us:

1. what you asked the assistant (the text);
2. what it answered (a screenshot or the text);
3. if you can, the saved model (`.ded`) or the reproducibility file ("export a reproducibility bundle").

Nothing of this is sent on its own: you send it, through the channel we gave you with the invitation.
