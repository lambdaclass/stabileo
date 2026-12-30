### Fixed

#### Stabileo AI says when an interruption is on our side, and keeps your request (2026-12-30)

When the AI provider turned a request away because of Stabileo's own quota or credit, or because it was down for a moment, the answer could read as a problem with your request or show the provider's own message. It now says that the interruption is ours and that no tokens were taken from your balance. A limit that passes in seconds is waited out and your request goes out once more by itself. If it still cannot be answered, the request stays in the conversation with its button to send it again, and drawings to be read stay attached.
