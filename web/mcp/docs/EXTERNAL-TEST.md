# Test protocol with five external engineers (proposal)

Goal: measure, without telemetry, whether an engineer who does not program can install Stabileo MCP Local and get a first useful calculation, and what stops them.

## Who

Five practising structural engineers, at least two who never used a terminal, at least one on Windows, one on macOS; Spanish and English speakers. Each uses the assistant they already pay for (Claude Desktop, Claude Code, Codex or Cursor), so no usage is charged to Stabileo.

## Session (60 minutes, video call with screen sharing, recorded with consent)

| Minute | Step | What the moderator does |
|---|---|---|
| 0–5 | Consent, context: "we test the product, not you" | Reads the script, asks nothing else |
| 5–20 | Install from the private beta guide only ([BETA-PRIVADA.md](BETA-PRIVADA.md) in Spanish, [PRIVATE-BETA.md](PRIVATE-BETA.md) in English) | Silent; notes every hesitation and where help was asked |
| 20–25 | Run `--doctor` (Desktop users: "Stabileo, check your installation") | Notes the outcome |
| 25–45 | Three tasks: (1) a 6 m simply supported beam with 12 kN/m, moment and deflection; (2) their own structure from work, described in their words; (3) open the model in Stabileo and change a section | Silent; intervenes only after 5 minutes stuck, and notes it |
| 45–55 | Questions (below) | — |
| 55–60 | Update to a second `.mcpb` we hand over, then uninstall, both following the guide | Notes whether it worked |

## Metrics (written by the moderator; nothing is collected by the software)

| Metric | Definition |
|---|---|
| Installation success | Doctor passes without help |
| Time to install | From opening the instructions to the doctor passing |
| Time to first calculation | From the first message of task 1 to a moment and deflection on screen |
| First calculation correct | 54.0 kN·m and 12.1 mm without self-weight, or 55.9 kN·m and 12.5 mm with it (the default), ± 1 % |
| Model opened in Stabileo | Task 3 reached the app with the same model |
| Interventions | Count, with the step where each happened |
| Misreadings | Times the engineer took a computed number for a certified one, or the reverse; times a not-converged result was taken as valid |
| Confidence (1–5) | "How much would you trust this number in your work?" before and after reading what the verification says |
| Would use again (yes/no and why) | — |

## Questions

1. What did you expect it to do that it did not?
2. Was there a moment you did not know whether the number was right? Which?
3. What would you need before using it for a real project?
4. What did the assistant tell you that Stabileo did not say?

## Success for the beta

Four of five install without help in under 15 minutes; five of five get task 1 right; no misreading of verification or validity; every intervention turned into a fix or a line in the guide.
