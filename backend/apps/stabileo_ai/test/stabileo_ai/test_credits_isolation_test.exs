defmodule StabileoAi.TestCreditsIsolationTest do
  @moduledoc "Sandbox credits next to real ones: the live balance and the AI proxy never read them."

  use StabileoRepo.DataCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Factory

  defp tx(fun), do: {:ok, _} = Repo.transaction(fun)

  test "test credits are never what the live balance or a live request reads" do
    account = Factory.insert(:account)

    tx(fn ->
      {:ok, _, _} = account.id |> Ledger.lock("test") |> Ledger.post("purchase", 50_000_000)
    end)

    assert Ledger.balance(account.id, "test") == 50_000_000
    assert Ledger.balance(account.id) == 0
    {:ok, _} = StabileoRepo.Features.set_ai_service_enabled(true)

    assert {:error, :ai_insufficient_balance} =
             StabileoAi.Requests.start(account, %{
               "model" => "anthropic/claude-opus-5.5",
               "max_completion_tokens" => 100,
               "messages" => [%{"role" => "user", "content" => "hi"}]
             })
  end
end
