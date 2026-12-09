defmodule StabileoAi.RequestsConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAi.{Ledger, Requests}
  alias StabileoRepo.{Factory, Features, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, AiLedgerEntry, AiRequest}

  @params %{
    "model" => "anthropic/claude-opus-5.5",
    "max_completion_tokens" => 1_000,
    "messages" => [%{"role" => "user", "content" => "hello"}]
  }

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_ai_service_enabled(true)
    {:ok, _} = Features.set_ai_signup_grant_micros(1_000)
    account = Factory.insert(:account)

    on_exit(fn ->
      Sandbox.mode(Repo, :auto)
      Repo.delete(%Account{id: account.id})
      SystemSettings.delete("ai_service_enabled")
      SystemSettings.delete("ai_signup_grant_micros")
      Sandbox.mode(Repo, :manual)
    end)

    %{account: account}
  end

  defp race(count, fun) do
    parent = self()

    tasks =
      for i <- 1..count do
        Task.async(fn ->
          send(parent, {:ready, self()})

          receive do
            :go -> fun.(i)
          end
        end)
      end

    pids = for _ <- tasks, do: receive(do: ({:ready, pid} -> pid))
    Enum.each(pids, &send(&1, :go))
    Task.await_many(tasks, 15_000)
  end

  test "first uses racing accept one request and grant the starting balance once", %{
    account: account
  } do
    results = race(8, fn _ -> Requests.start(account, @params) end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 1
    assert Enum.count(results, &(&1 == {:error, :ai_request_in_flight})) == 7
    assert Repo.aggregate(from(r in AiRequest, where: r.account_id == ^account.id), :count) == 1

    grants = Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id))
    assert [%{kind: "signup_grant", amount_micros: 1_000}] = grants
    assert Ledger.balance(account.id) == 1_000
  end

  test "charges and grants racing leave the balance at the exact sum", %{account: account} do
    amounts = [500, -120, 75, -30, 1_000, -999, 42, -8]

    results =
      race(length(amounts), fn i ->
        Repo.transaction(fn ->
          {:ok, entry, _balance} =
            account.id |> Ledger.lock() |> Ledger.post("admin_grant", Enum.at(amounts, i - 1))

          entry
        end)
      end)

    assert Enum.all?(results, &match?({:ok, _}, &1))
    assert Ledger.balance(account.id) == Enum.sum(amounts)

    entries =
      Repo.all(
        from(e in AiLedgerEntry, where: e.account_id == ^account.id, order_by: e.inserted_at)
      )

    assert Enum.sum(Enum.map(entries, & &1.amount_micros)) == Enum.sum(amounts)

    assert Enum.sort(Enum.map(entries, & &1.balance_after_micros)) |> List.last() >=
             Enum.sum(amounts)

    assert Enum.any?(entries, &(&1.balance_after_micros == Enum.sum(amounts)))
  end
end
