### Fixed

#### Stabileo AI says when an interruption is on our side, and keeps your request (2026-12-30)

When the AI provider turned a request away because of Stabileo's own quota or credit, or because it was down for a moment, the answer could read as a problem with your request or show the provider's own message. It now says that the interruption is ours and that no tokens were taken from your balance. A limit that passes in seconds is waited out and your request goes out once more by itself. If it still cannot be answered, the request stays in the conversation with its button to send it again, and drawings to be read stay attached, also when the answer was cut after it had started.

#### A dropped connection no longer locks Stabileo AI (2026-12-30)

When the connection with the AI provider dropped halfway through an answer, the server could ask for the whole answer again by itself and fail while doing so. The next request was then turned away as if one were still being answered, for up to 20 minutes. Each request now goes to the provider once, what had already arrived is kept, and the next one can be sent right away.

#### A cancelled request is not sent, and one is never charged to another account (2026-12-31)

A request cancelled while the server was checking whether it could go out once more was still sent, and could be charged. It now stops there. And if your session expired while someone else signed in on another tab of the same browser, your request is no longer sent and charged as theirs.
