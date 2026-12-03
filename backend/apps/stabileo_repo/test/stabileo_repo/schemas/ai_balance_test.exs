defmodule StabileoRepo.Schemas.AiBalanceTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AiBalance

  test "inserts with the required fields" do
    account = Factory.insert(:account)

    assert {:ok, balance} =
             %AiBalance{}
             |> AiBalance.changeset(%{account_id: account.id, balance_micros: -40})
             |> Repo.insert()

    saved = Repo.get!(AiBalance, balance.id)
    assert saved.account_id == account.id
    assert saved.balance_micros == -40
  end

  test "requires account_id" do
    changeset = AiBalance.changeset(%AiBalance{}, %{balance_micros: 1})
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end

  test "requires balance_micros" do
    account = Factory.insert(:account)
    changeset = AiBalance.changeset(%AiBalance{}, %{account_id: account.id, balance_micros: nil})
    assert %{balance_micros: ["can't be blank"]} = errors_on(changeset)
  end

  test "one row per account" do
    account = Factory.insert(:account)
    attrs = %{account_id: account.id, balance_micros: 0}
    assert {:ok, _} = %AiBalance{} |> AiBalance.changeset(attrs) |> Repo.insert()

    assert {:error, changeset} = %AiBalance{} |> AiBalance.changeset(attrs) |> Repo.insert()
    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "unknown key (user_id instead of account_id) is dropped by cast" do
    account = Factory.insert(:account)
    changeset = AiBalance.changeset(%AiBalance{}, %{user_id: account.id, balance_micros: 1})

    refute changeset.valid?
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end
end
