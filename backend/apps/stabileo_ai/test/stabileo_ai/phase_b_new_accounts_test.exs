defmodule StabileoAi.PhaseBNewAccountsTest do
  @moduledoc """
  After both credit migrations, an account with no balance row opens test and live in any order
  and at the same time, one row each, and neither ever blocks the other.
  """

  use StabileoAi.MigrationCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.AiBalance

  @moduletag timeout: 300_000

  setup_all %{repo: pid} do
    previous = Repo.put_dynamic_repo(pid)
    migrate(:up, all: true)
    Repo.put_dynamic_repo(previous)
    :ok
  end

  defp open(id, mode), do: Repo.transaction(fn -> Ledger.lock(id, mode) end)

  defp rows(id),
    do:
      Repo.all(from(b in AiBalance, where: b.account_id == ^id, order_by: b.mode, select: b.mode))

  test "test first, then live, and live first, then test" do
    assert Ledger.test_balances_ready?()
    a = account()
    assert {:ok, %AiBalance{mode: "test"}} = open(a, "test")
    assert {:ok, %AiBalance{mode: "live"}} = open(a, "live")
    b = account()
    assert {:ok, %AiBalance{mode: "live"}} = open(b, "live")
    assert {:ok, %AiBalance{mode: "test"}} = open(b, "test")
    assert rows(a) == ["live", "test"] and rows(b) == ["live", "test"]
  end

  test "both at once, many times: one row per mode" do
    for _ <- 1..10 do
      id = account()
      dynamic = Repo.get_dynamic_repo()

      results =
        for mode <- ["live", "test", "live", "test"] do
          Task.async(fn ->
            Repo.put_dynamic_repo(dynamic)
            open(id, mode)
          end)
        end
        |> Enum.map(&Task.await(&1, 15_000))

      assert Enum.all?(results, &match?({:ok, %AiBalance{}}, &1))
      assert rows(id) == ["live", "test"]
    end
  end
end
