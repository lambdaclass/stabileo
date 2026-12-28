# What the database holds about an account, as JSON: mix run facts.exs <account id>
import Ecto.Query

alias StabileoRepo.Repo
alias StabileoRepo.Schemas

[id] = System.argv()
:dev = Mix.env()

own = fn schema -> from(r in schema, where: r.account_id == ^id) end
count = fn schema -> schema |> own.() |> Repo.aggregate(:count) end
hash = Schemas.ErasedAccount.hash(id)

provider =
  Repo.all(
    from(e in Schemas.BillingSimulatedEntity,
      where:
        e.kind == "subscription" and
          fragment("?->'custom_data'->>'account_id'", e.data) == ^id,
      select: fragment("?->>'status'", e.data)
    )
  )

bought =
  Repo.all(
    from(e in Schemas.BillingSimulatedEntity,
      where:
        e.kind == "transaction" and
          fragment("?->'custom_data'->>'account_id'", e.data) == ^id,
      select: e.external_id
    )
  )

facts = %{
  account: Repo.exists?(from(a in Schemas.Account, where: a.id == ^id)),
  balance:
    Repo.one(
      from(b in Schemas.AiBalance,
        where: b.account_id == ^id and b.mode == "test",
        select: b.balance_micros
      )
    ),
  ledger:
    Repo.all(
      from(e in own.(Schemas.AiLedgerEntry),
        where: e.mode == "test",
        order_by: [e.inserted_at, e.id],
        select: %{kind: e.kind, micros: e.amount_micros, source: e.source}
      )
    ),
  holds:
    Repo.all(
      from(h in own.(Schemas.AiCreditHold),
        order_by: h.inserted_at,
        select: %{status: h.status, reserved: h.reserved_micros, consumed: h.consumed_micros}
      )
    ),
  orders: count.(Schemas.BillingOrder),
  subscriptions: count.(Schemas.BillingSubscription),
  customers: count.(Schemas.BillingCustomer),
  projects: count.(Schemas.Project),
  sessions: Repo.aggregate(from(s in own.(Schemas.Session), where: is_nil(s.revoked_at)), :count),
  closing: if(StabileoBilling.Workers.CloseErased.pending?(hash), do: 1, else: 0),
  provider: provider,
  payments:
    Repo.all(
      from(t in Schemas.BillingTransaction,
        where: t.external_id in ^bought,
        order_by: t.inserted_at,
        select: %{total: t.total, status: t.status, owned: not is_nil(t.account_id)}
      )
    )
}

IO.puts("FACTS " <> Jason.encode!(facts))
