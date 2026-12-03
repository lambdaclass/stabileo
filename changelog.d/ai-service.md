### Added
#### Stabileo AI as a service, paid from a prepaid balance (2026-12-02)

The assistant can run without an API key of your own. With an account, the AI panel offers
"Stabileo AI" beside "Your own key": Stabileo provides the model (Claude or OpenAI), and each
request is paid from the account's balance for the tokens it uses, at the provider's price plus a
margin the deployment sets. The panel shows the balance and updates it after each answer.

It is off until a deployment turns it on: the admin site's Settings has the switch, the margin and
a starting balance given once to each account, and the account view shows the balance and lets
staff add to it or remove from it, with a reason, noted in the admin history. A provider is
offered only where the deployment has its key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`).

Requests go through Stabileo's backend, which checks them, forwards them with Stabileo's key and
keeps only their token counts and cost, never the conversation or the model. Running the
assistant on your own key is unchanged and still reaches no Stabileo server.

Balance can be bought by card where a deployment turns that on too ("Buying AI balance" in the
admin, with `AI_PAYMENT_SOURCE=stripe` and Stripe's keys): the panel offers 5, 10, 20 or 50
dollars, the payment page opens in another tab, and the balance is added when Stripe confirms the
payment. A refund or a chargeback takes the balance back.

Gemini 4 Neon is a third model of Stabileo AI where the deployment has `GEMINI_API_KEY`.

"Your own key" gains OpenRouter: Connect signs in at OpenRouter and approves Stabileo, with no
key to copy, and the assistant then runs Claude, GPT or Gemini billed to that OpenRouter account.

Design in `specs/services/ai.md`.
