defmodule StabileoRepo.Schemas.AiCreditSchemasTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.{AiCreditAllocation, AiCreditLot, AiScheduledGrant}

  @id Ecto.UUID.generate()

  @valid %{
    AiCreditLot => %{
      account_id: @id,
      origin: "purchase",
      granted_micros: 10,
      remaining_micros: 10
    },
    AiCreditAllocation => %{account_id: @id, ledger_entry_id: @id, lot_id: @id, amount_micros: -5},
    AiScheduledGrant => %{
      account_id: @id,
      mode: "test",
      kind: "subscription_grant",
      amount_micros: 10,
      starts_at: ~U[2027-01-01 00:00:00.000000Z],
      lot_origin: "subscription",
      lot_source_type: "billing_subscription_period",
      lot_source_id: "paddle:sub_1:1:2"
    }
  }

  defp build(schema, attrs), do: schema.changeset(struct(schema), attrs)

  for {schema, attrs} <- @valid do
    @schema schema
    @attrs attrs

    describe inspect(schema) do
      test "is valid with its required fields" do
        assert build(@schema, @attrs).valid?
      end

      for field <- Map.keys(attrs) do
        @field field
        test "requires #{field}" do
          changeset = build(@schema, Map.delete(@attrs, @field))
          refute changeset.valid?
          assert "can't be blank" in Map.get(errors_on(changeset), @field, [])
        end
      end

      if Map.has_key?(attrs, :account_id) do
        test "a misspelled account key (user_id) is dropped by cast" do
          attrs = @attrs |> Map.delete(:account_id) |> Map.put(:user_id, @id)
          assert %{account_id: ["can't be blank"]} = errors_on(build(@schema, attrs))
        end
      end
    end
  end

  test "a credit lot without a mode is live, as every lot was before modes existed" do
    lot = Ecto.Changeset.apply_changes(build(AiCreditLot, @valid[AiCreditLot]))
    assert lot.mode == "live"
  end

  describe "AiScheduledGrant" do
    test "a grant waits with a positive amount, in a known mode and status" do
      changeset =
        build(
          AiScheduledGrant,
          %{@valid[AiScheduledGrant] | amount_micros: 0, mode: "prod"}
          |> Map.put(:status, "spent")
        )

      assert %{amount_micros: [_], mode: ["is invalid"], status: ["is invalid"]} =
               errors_on(changeset)
    end

    test "one waiting grant per lot source: a second insert is refused by the index" do
      account = StabileoRepo.Factory.insert(:account)
      attrs = %{@valid[AiScheduledGrant] | account_id: account.id}

      assert {:ok, grant} =
               AiScheduledGrant |> struct() |> AiScheduledGrant.changeset(attrs) |> Repo.insert()

      assert grant.status == "scheduled"

      assert {:error, changeset} =
               AiScheduledGrant |> struct() |> AiScheduledGrant.changeset(attrs) |> Repo.insert()

      assert %{mode: ["has already been taken"]} = errors_on(changeset)
    end
  end
end
