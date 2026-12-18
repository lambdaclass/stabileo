defmodule StabileoRepo.Schemas.BillingSchemasTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.{
    AiCreditAllocation,
    AiCreditLot,
    AiScheduledGrant,
    BillingAdjustment,
    BillingCustomer,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingPrice,
    BillingProduct,
    BillingProviderPrice,
    BillingSimulatedEntity,
    BillingSubscription,
    BillingSyncCursor,
    BillingTransaction
  }

  @id Ecto.UUID.generate()

  @valid %{
    BillingSyncCursor => %{provider: "paddle", mode: "test", resource: "events"},
    BillingCustomer => %{account_id: @id, provider: "paddle", mode: "test", external_id: "ctm_1"},
    BillingEvent => %{
      provider: "paddle",
      mode: "test",
      external_id: "evt_1",
      event_type: "transaction.completed",
      payload: %{}
    },
    BillingIssue => %{
      provider: "paddle",
      mode: "test",
      kind: "unknown_price",
      entity_type: "transaction",
      external_id: "txn_1"
    },
    BillingOrder => %{account_id: @id, provider: "paddle", mode: "test", kind: "subscription"},
    BillingPrice => %{
      product_id: @id,
      version: 1,
      currency: "USD",
      unit_amount: 2_000,
      credit_expiry: "period_end"
    },
    BillingProduct => %{key: "pro", kind: "plan", name: "Pro"},
    BillingProviderPrice => %{
      price_id: @id,
      provider: "paddle",
      mode: "test",
      external_price_id: "pri_1"
    },
    BillingSimulatedEntity => %{kind: "event", external_id: "evt_sim_1", data: %{}},
    BillingSubscription => %{
      account_id: @id,
      provider: "paddle",
      mode: "test",
      external_id: "sub_1",
      status: "active"
    },
    BillingTransaction => %{
      provider: "paddle",
      mode: "test",
      external_id: "txn_1",
      kind: "credit_pack",
      status: "completed"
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

  defp build(BillingOrder, attrs), do: BillingOrder.create_changeset(%BillingOrder{}, attrs)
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

  describe "BillingSyncCursor values" do
    test "provider, mode and resource are closed lists" do
      changeset =
        BillingSyncCursor.changeset(%BillingSyncCursor{}, %{
          provider: "stripe",
          mode: "prod",
          resource: "invoices"
        })

      assert %{provider: ["is invalid"], mode: ["is invalid"], resource: ["is invalid"]} =
               errors_on(changeset)
    end

    test "one cursor per provider, mode and resource: a second insert is refused by the index" do
      attrs = @valid[BillingSyncCursor]

      assert {:ok, first} =
               %BillingSyncCursor{} |> BillingSyncCursor.changeset(attrs) |> Repo.insert()

      assert first.complete == false and first.pages == 0

      assert {:error, changeset} =
               %BillingSyncCursor{} |> BillingSyncCursor.changeset(attrs) |> Repo.insert()

      assert %{provider: ["has already been taken"]} = errors_on(changeset)

      assert {:ok, _other_mode} =
               %BillingSyncCursor{}
               |> BillingSyncCursor.changeset(%{attrs | mode: "live"})
               |> Repo.insert()
    end
  end

  describe "BillingIssue kinds" do
    test "the round-2 validation kinds are accepted and unknown ones are not" do
      for kind <-
            ~w(unexpected_transaction ambiguous_items order_mismatch period_mismatch incomplete_transaction reconciliation_stalled) do
        assert BillingIssue.changeset(%BillingIssue{}, %{@valid[BillingIssue] | kind: kind}).valid?,
               kind
      end

      assert %{kind: ["is invalid"]} =
               errors_on(
                 BillingIssue.changeset(%BillingIssue{}, %{@valid[BillingIssue] | kind: "made_up"})
               )
    end
  end

  describe "BillingTransaction" do
    test "keeps the provider's subscription id and line item id" do
      changeset =
        BillingTransaction.changeset(
          %BillingTransaction{},
          Map.merge(@valid[BillingTransaction], %{
            external_subscription_id: "sub_1",
            item_id: "txnitm_1"
          })
        )

      assert Ecto.Changeset.get_change(changeset, :external_subscription_id) == "sub_1"
      assert Ecto.Changeset.get_change(changeset, :item_id) == "txnitm_1"
    end

    test "one row per provider transaction: a second insert is refused by the index" do
      attrs = @valid[BillingTransaction]

      assert {:ok, _} =
               %BillingTransaction{} |> BillingTransaction.changeset(attrs) |> Repo.insert()

      assert {:error, changeset} =
               %BillingTransaction{} |> BillingTransaction.changeset(attrs) |> Repo.insert()

      assert %{provider: ["has already been taken"]} = errors_on(changeset)
    end
  end

  describe "BillingEvent" do
    test "one row per provider event: a second insert is refused by the index" do
      attrs = @valid[BillingEvent]
      assert {:ok, _} = %BillingEvent{} |> BillingEvent.changeset(attrs) |> Repo.insert()

      assert {:error, changeset} =
               %BillingEvent{} |> BillingEvent.changeset(attrs) |> Repo.insert()

      assert %{provider: ["has already been taken"]} = errors_on(changeset)
    end
  end

  test "an adjustment without its transaction is refused" do
    changeset =
      BillingAdjustment.changeset(%BillingAdjustment{}, %{
        provider: "paddle",
        mode: "test",
        external_id: "adj_1"
      })

    assert "can't be blank" in errors_on(changeset).transaction_id
  end
end
