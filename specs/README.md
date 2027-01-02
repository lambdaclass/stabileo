# Specs

Specifications and guidelines for the Stabileo backend.

```
specs/
├── README.md           # This file
├── backend.md          # Backend architecture: the map. Line-by-line rules are in backend/CLAUDE.md
└── services/           # Per-service specifications
    ├── TEMPLATE.md     # Template for new service specs
    ├── accounts.md     # stabileo_auth accounts: the template filled in
    ├── assignments.md  # Homework and timed exams for Educational mode
    ├── sites.md        # Construction sites shared between firms: who is in, and what they may do
    ├── admin.md        # The admin site: admin sign-in and account management
    └── ai.md           # Stabileo AI as a paid service: metered proxy, balance, ledger and payments
```

Start a new service spec by copying `services/TEMPLATE.md`. Write it before implementing, and follow it while implementing.
