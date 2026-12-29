defmodule StabileoRepo.Schemas.AiPaymentTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AiPayment

  defp valid_attrs(account),
    do: %{account_id: account.id, source: "stripe", amount_cents: 1_000, currency: "usd"}

  defp started(account),
    do: %AiPayment{} |> AiPayment.start_changeset(valid_attrs(account)) |> Repo.insert!()

  test "starts pending with the required fields" do
    account = Factory.insert(:account)

    saved = Repo.get!(AiPayment, started(account).id)
    assert saved.account_id == account.id
    assert saved.source == "stripe"
    assert saved.amount_cents == 1_000
    assert saved.currency == "usd"
    assert saved.status == "pending"
    assert saved.refunded_cents == 0
    assert saved.external_id == nil
  end

  for field <- [:account_id, :source, :amount_cents] do
    test "requires #{field}" do
      account = Factory.insert(:account)

      changeset =
        AiPayment.start_changeset(%AiPayment{}, Map.delete(valid_attrs(account), unquote(field)))

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "requires currency" do
    account = Factory.insert(:account)
    changeset = AiPayment.start_changeset(%AiPayment{}, %{valid_attrs(account) | currency: nil})
    assert %{currency: ["can't be blank"]} = errors_on(changeset)
  end

  test "rejects an unknown source or currency and an amount of zero" do
    account = Factory.insert(:account)

    errors =
      errors_on(
        AiPayment.start_changeset(%AiPayment{}, %{
          valid_attrs(account)
          | source: "cash",
            currency: "ars",
            amount_cents: 0
        })
      )

    assert errors.source == ["is invalid"]
    assert errors.currency == ["is invalid"]
    assert errors.amount_cents == ["must be greater than 0"]
  end

  test "updates its state, never its owner or amount" do
    account = Factory.insert(:account)
    other = Factory.insert(:account)
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    {:ok, payment} =
      account
      |> started()
      |> AiPayment.update_changeset(%{
        account_id: other.id,
        amount_cents: 9,
        external_id: "cs_1",
        external_payment_id: "pi_1",
        status: "paid",
        paid_at: now
      })
      |> Repo.update()

    saved = Repo.get!(AiPayment, payment.id)
    assert saved.account_id == account.id
    assert saved.amount_cents == 1_000
    assert saved.external_id == "cs_1"
    assert saved.external_payment_id == "pi_1"
    assert saved.status == "paid"
    assert saved.paid_at == now
  end

  test "rejects an unknown status and a negative refund" do
    account = Factory.insert(:account)

    errors =
      errors_on(
        AiPayment.update_changeset(started(account), %{status: "lost", refunded_cents: -1})
      )

    assert errors.status == ["is invalid"]
    assert errors.refunded_cents == ["must be greater than or equal to 0"]
  end

  test "one row per checkout of a source" do
    account = Factory.insert(:account)
    attrs = %{external_id: "cs_same", status: "pending"}
    assert {:ok, _} = account |> started() |> AiPayment.update_changeset(attrs) |> Repo.update()

    assert {:error, changeset} =
             account |> started() |> AiPayment.update_changeset(attrs) |> Repo.update()

    assert %{external_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "unknown key (user_id instead of account_id) is dropped by cast" do
    account = Factory.insert(:account)

    changeset =
      AiPayment.start_changeset(
        %AiPayment{},
        valid_attrs(account) |> Map.delete(:account_id) |> Map.put(:user_id, account.id)
      )

    refute changeset.valid?
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end
end
