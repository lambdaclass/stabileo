defmodule StabileoRepo.Schemas.AiCreditSchemasTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.{
    AiCreditAllocation,
    AiCreditHold,
    AiCreditHoldEvent,
    AiCreditLot,
    AiModeReset,
    AiScheduledGrant,
    AiSpendLimit,
    AiSpendQuote
  }

  @id Ecto.UUID.generate()

  @valid %{
    AiCreditHold => %{
      account_id: @id,
      mode: "test",
      operation: "chat",
      idempotency_key: "click-000001",
      reserved_micros: 10,
      expires_at: ~U[2027-01-01 00:00:00.000000Z]
    },
    AiSpendLimit => %{account_id: @id, mode: "test"},
    AiSpendQuote => %{
      account_id: @id,
      mode: "test",
      operation: "chat",
      tier: "intermedio",
      model: "anthropic/claude-sonnet-5.5",
      micros: 10_000,
      needs_confirmation: false,
      source: "assumed",
      expires_at: ~U[2027-01-01 00:00:00.000000Z]
    },
    AiCreditHoldEvent => %{hold_id: @id, account_id: @id, mode: "test", kind: "reserved"},
    AiModeReset => %{
      mode: "test",
      reset_at: ~U[2027-01-01 00:00:00.000000Z],
      reason: "phase_b_rollback"
    },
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

  test "a hold reserves something, with a key long enough to tell clicks apart" do
    attrs = %{@valid[AiCreditHold] | reserved_micros: 0, idempotency_key: "short"}
    assert %{reserved_micros: [_], idempotency_key: [_]} = errors_on(build(AiCreditHold, attrs))
  end

  test "one hold per account, mode and key: a second insert is refused by the index" do
    account = StabileoRepo.Factory.insert(:account)
    attrs = %{@valid[AiCreditHold] | account_id: account.id}
    assert {:ok, _} = AiCreditHold |> struct() |> AiCreditHold.changeset(attrs) |> Repo.insert()

    assert {:error, changeset} =
             AiCreditHold |> struct() |> AiCreditHold.changeset(attrs) |> Repo.insert()

    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "spend limits are positive, and one row per account and mode" do
    assert %{monthly_cap_micros: [_]} =
             errors_on(build(AiSpendLimit, Map.put(@valid[AiSpendLimit], :monthly_cap_micros, 0)))

    account = StabileoRepo.Factory.insert(:account)
    attrs = %{@valid[AiSpendLimit] | account_id: account.id}
    assert {:ok, _} = AiSpendLimit |> struct() |> AiSpendLimit.changeset(attrs) |> Repo.insert()

    assert {:error, changeset} =
             AiSpendLimit |> struct() |> AiSpendLimit.changeset(attrs) |> Repo.insert()

    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "a quote prices something positive, from a known source, in a known mode" do
    attrs = %{@valid[AiSpendQuote] | micros: 0, source: "guessed", mode: "prod"}

    assert %{micros: [_], source: ["is invalid"], mode: ["is invalid"]} =
             errors_on(build(AiSpendQuote, attrs))
  end

  test "a hold event is one of the known transitions and never negative" do
    attrs = %{@valid[AiCreditHoldEvent] | kind: "paid"} |> Map.put(:micros, -1)
    assert %{kind: ["is invalid"], micros: [_]} = errors_on(build(AiCreditHoldEvent, attrs))
  end

  test "a reset names a known mode" do
    assert %{mode: ["is invalid"]} =
             errors_on(build(AiModeReset, %{@valid[AiModeReset] | mode: "prod"}))
  end

  test "a step is charged once: a second consumed event for the same step key is refused by the index" do
    account = StabileoRepo.Factory.insert(:account)

    {:ok, hold} =
      AiCreditHold
      |> struct()
      |> AiCreditHold.changeset(%{@valid[AiCreditHold] | account_id: account.id})
      |> Repo.insert()

    consumed = %{
      hold_id: hold.id,
      account_id: account.id,
      mode: "test",
      kind: "consumed",
      step_key: "step-000001",
      micros: 5
    }

    insert = fn attrs ->
      AiCreditHoldEvent |> struct() |> AiCreditHoldEvent.changeset(attrs) |> Repo.insert()
    end

    assert {:ok, first} = insert.(consumed)
    assert first.micros == 5
    assert {:error, changeset} = insert.(consumed)
    assert %{hold_id: ["has already been taken"]} = errors_on(changeset)
    assert {:ok, executing} = insert.(%{consumed | kind: "executing"})
    assert executing.step_key == "step-000001"
  end
end
