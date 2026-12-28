# Ends an account's open holds or its paid period a second ago, as time would:
# mix run run_out.exs <account id> holds|period
import Ecto.Query

alias StabileoRepo.Repo
alias StabileoRepo.Schemas.{AiCreditHold, AiCreditLot}

[id, what] = System.argv()
:dev = Mix.env()
past = DateTime.add(DateTime.utc_now(), -1)

query =
  case what do
    "holds" -> from(h in AiCreditHold, where: h.account_id == ^id and h.status == "open")
    "period" -> from(l in AiCreditLot, where: l.account_id == ^id and l.origin == "subscription")
  end

{n, _} = Repo.update_all(query, set: [expires_at: past])
true = n > 0
