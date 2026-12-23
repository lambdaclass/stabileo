defmodule StabileoAi.PhaseANewAccountsTest do
  @moduledoc """
  Between the two credit migrations, an account with no balance row at all: test mode is refused
  explicitly, whatever rows the account has, in every order and at the same time, and nothing done
  in test mode ever keeps the account from opening its real balance.
  """

  use StabileoAi.MigrationCase, async: false

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.AiBalance

  @moduletag timeout: 300_000
  @last_of_phase_a 20_261_218_012_614

  setup_all %{repo: pid} do
    previous = Repo.put_dynamic_repo(pid)
    migrate(:up, to: @last_of_phase_a)
    Repo.put_dynamic_repo(previous)
    :ok
  end

  defp open(id, mode), do: Repo.transaction(fn -> Ledger.lock(id, mode) end)

  defp refused?(id) do
    assert_raise ArgumentError, ~r/phase B/, fn -> open(id, "test") end
    true
  end

  defp rows(id), do: Repo.all(from(b in AiBalance, where: b.account_id == ^id, select: b.mode))

  test "the guard says why: test mode needs phase B" do
    refute Ledger.test_balances_ready?()
  end

  test "test first, then live: test is refused and live opens" do
    id = account()
    assert refused?(id)
    assert rows(id) == []
    assert {:ok, %AiBalance{mode: "live"}} = open(id, "live")
    assert rows(id) == ["live"]
  end

  test "live first, then test: live opens and test is refused" do
    id = account()
    assert {:ok, %AiBalance{mode: "live"}} = open(id, "live")
    assert refused?(id)
    assert rows(id) == ["live"]
  end

  test "both at once, many times: live always opens, test never does" do
    for _ <- 1..10 do
      id = account()
      dynamic = Repo.get_dynamic_repo()

      [live, test] =
        for mode <- ["live", "test"] do
          Task.async(fn ->
            Repo.put_dynamic_repo(dynamic)

            try do
              open(id, mode)
            rescue
              e in ArgumentError -> {:refused, e.message}
            end
          end)
        end
        |> Enum.map(&Task.await(&1, 15_000))

      assert {:ok, %AiBalance{mode: "live"}} = live
      assert {:refused, message} = test
      assert message =~ "phase B"
      assert rows(id) == ["live"]
    end
  end
end
