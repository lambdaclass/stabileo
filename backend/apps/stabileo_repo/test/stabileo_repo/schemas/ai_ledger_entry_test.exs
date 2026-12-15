defmodule StabileoRepo.Schemas.AiLedgerEntryTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{AiLedgerEntry, AiRequest}

  defp valid_attrs(account) do
    %{account_id: account.id, kind: "admin_grant", amount_micros: 500, balance_after_micros: 500}
  end

  defp insert(attrs), do: %AiLedgerEntry{} |> AiLedgerEntry.changeset(attrs) |> Repo.insert()

  test "inserts with the required fields" do
    account = Factory.insert(:account)
    admin = Factory.insert(:account)

    assert {:ok, entry} =
             insert(Map.merge(valid_attrs(account), %{admin_id: admin.id, note: "trial"}))

    saved = Repo.get!(AiLedgerEntry, entry.id)
    assert saved.account_id == account.id
    assert saved.kind == "admin_grant"
    assert saved.amount_micros == 500
    assert saved.balance_after_micros == 500
    assert saved.admin_id == admin.id
    assert saved.note == "trial"
    assert saved.inserted_at
  end

  for field <- [:account_id, :kind, :amount_micros, :balance_after_micros] do
    test "requires #{field}" do
      account = Factory.insert(:account)

      changeset =
        AiLedgerEntry.changeset(
          %AiLedgerEntry{},
          Map.delete(valid_attrs(account), unquote(field))
        )

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "rejects an unknown kind and an amount of zero" do
    account = Factory.insert(:account)

    errors =
      errors_on(
        AiLedgerEntry.changeset(%AiLedgerEntry{}, %{
          valid_attrs(account)
          | kind: "gift",
            amount_micros: 0
        })
      )

    assert errors.kind == ["is invalid"]
    assert errors.amount_micros == ["must be not equal to 0"]
  end

  test "one signup grant per account" do
    account = Factory.insert(:account)
    attrs = %{valid_attrs(account) | kind: "signup_grant"}
    assert {:ok, _} = insert(attrs)

    assert {:error, changeset} = insert(attrs)
    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
    assert {:ok, _} = insert(valid_attrs(account))
  end

  test "one usage entry per request" do
    account = Factory.insert(:account)

    request =
      %AiRequest{}
      |> AiRequest.start_changeset(%{
        account_id: account.id,
        provider: "openrouter",
        model: "gpt-6-astra"
      })
      |> Repo.insert!()

    attrs =
      Map.merge(valid_attrs(account), %{
        kind: "usage",
        amount_micros: -5,
        ai_request_id: request.id
      })

    assert {:ok, _} = insert(attrs)

    assert {:error, changeset} = insert(attrs)
    assert %{ai_request_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "one entry of a kind per payment" do
    account = Factory.insert(:account)

    attrs =
      Map.merge(valid_attrs(account), %{kind: "purchase", source: "stripe", external_id: "cs_1"})

    assert {:ok, _} = insert(attrs)

    assert {:error, changeset} = insert(attrs)
    assert %{external_id: ["has already been taken"]} = errors_on(changeset)
    assert {:ok, _} = insert(%{attrs | kind: "refund", amount_micros: -500})
  end

  test "unknown key (user_id instead of account_id) is dropped by cast" do
    account = Factory.insert(:account)

    changeset =
      AiLedgerEntry.changeset(
        %AiLedgerEntry{},
        valid_attrs(account) |> Map.delete(:account_id) |> Map.put(:user_id, account.id)
      )

    refute changeset.valid?
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end
end
