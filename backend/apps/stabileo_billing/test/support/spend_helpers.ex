defmodule StabileoBilling.SpendHelpers do
  @moduledoc "Quotes, holds, simulated steps and the conservation check the spend tests share."

  import ExUnit.Assertions
  import Ecto.Query

  alias StabileoAi.{Holds, Ledger}
  alias StabileoBilling.{SandboxAi, Spend}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AiBalance, AiCreditHold, AiCreditHoldEvent, AiLedgerEntry}

  def credits(n), do: n * StabileoBilling.credit_micros()

  def grant(account, n, lot \\ %{origin: "purchase"}) do
    {:ok, balance} =
      Repo.transaction(fn ->
        {:ok, _, b} =
          Ledger.post(Ledger.lock(account.id, "test"), "purchase", credits(n), %{
            source: "test",
            external_id: "grant-" <> Integer.to_string(System.unique_integer([:positive])),
            lot: lot
          })

        b
      end)

    balance
  end

  def summary!(account) do
    {:ok, summary} = Spend.summary(account)
    summary
  end

  def key, do: "intent-" <> Integer.to_string(System.unique_integer([:positive]))

  def quote!(account, op, extra \\ %{}) do
    {:ok, e} = Spend.estimate(account, Map.put(extra, "operation", op))
    e
  end

  def reserve(account, quote, opts \\ []) do
    Spend.reserve(account, %{
      "quote_id" => quote.quote_id,
      "idempotency_key" => opts[:key] || key(),
      "confirm" => if(opts[:confirm], do: quote.quote_id)
    })
  end

  def reserve!(account, op, extra \\ %{}) do
    q = quote!(account, op, extra)
    {:ok, hold} = reserve(account, q, confirm: true)
    hold
  end

  def body(hold, text \\ "una pregunta", extra \\ %{}) do
    Map.merge(
      %{
        "model" => hold.model,
        "messages" => [%{"role" => "user", "content" => text}],
        "max_completion_tokens" => 512
      },
      extra
    )
  end

  def step(account, hold, step_key, opts \\ []) do
    meta = %{
      hold_id: hold.id,
      step_key: step_key,
      operation: opts[:operation] || hd(StabileoBilling.Estimates.requests(hold.operation)),
      fail: opts[:fail] == true
    }

    SandboxAi.step(account, meta, opts[:body] || body(hold))
  end

  def kinds(hold), do: hold |> Holds.events() |> Enum.map(& &1.kind)

  @doc """
  The test balance is the sum of its ledger; each hold consumed what its usage entries and its
  consumed events say; a closed hold gave back exactly what it did not use; what is held is what
  the open holds have left.
  """
  def conserved!(account) do
    balance = Repo.get_by!(AiBalance, account_id: account.id, mode: "test")

    ledger =
      Repo.one(
        from(e in AiLedgerEntry,
          where: e.account_id == ^account.id and e.mode == "test",
          select: coalesce(sum(e.amount_micros), 0)
        )
      )

    assert to_int(ledger) == balance.balance_micros

    for hold <- Repo.all(from(h in AiCreditHold, where: h.account_id == ^account.id)),
        do: hold_conserved!(hold)

    open_left =
      Repo.one(
        from(h in AiCreditHold,
          where:
            h.account_id == ^account.id and h.mode == "test" and h.status == "open" and
              h.expires_at > ^StabileoRepo.Clock.utc_now(),
          select: coalesce(sum(h.reserved_micros - h.consumed_micros), 0)
        )
      )

    assert to_int(open_left) == Holds.held(balance)
    assert Repo.aggregate(from(e in AiCreditHoldEvent, where: e.mode == "live"), :count) == 0
    :ok
  end

  defp hold_conserved!(hold) do
    events = Holds.events(hold)
    usage = hold |> Holds.usage_entries() |> Enum.map(&(-&1.amount_micros)) |> Enum.sum()
    consumed = for(e <- events, e.kind == "consumed", do: e.micros) |> Enum.sum()
    given_back = for(e <- events, e.kind in ["released", "expired"], do: e.micros) |> Enum.sum()

    assert usage == hold.consumed_micros
    assert consumed == hold.consumed_micros
    assert hold.consumed_micros <= hold.reserved_micros
    assert hd(events).kind == "reserved" and hd(events).micros == hold.reserved_micros

    expected = if hold.status == "open", do: 0, else: hold.reserved_micros - hold.consumed_micros
    assert given_back == expected
  end

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n), do: n
end
