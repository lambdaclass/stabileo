defmodule StabileoAi.UpgradeFromPreviousSchemaTest do
  @moduledoc """
  Phase A of the credit migrations over a database as production has it before them: balances
  above, below and at zero, Stripe payments, staff grants, usage and a request still in flight.
  Every balance, entry and payment survives as live, the history still adds up, the old unique
  index stays for the release still running, the request in flight is charged after the upgrade,
  credit lots appear only when a balance is next used, and rolling phase A back leaves the previous
  schema with the same balances. Phase B is `PhaseBRollbackTest`.
  """

  use StabileoAi.MigrationCase, async: false

  alias StabileoAi.{Ledger, Requests}
  alias StabileoRepo.Schemas.{AiBalance, AiCreditLot, AiLedgerEntry, AiPayment, AiRequest}

  @moduletag timeout: 300_000
  @last_of_phase_a 20_261_218_012_614

  test "balances, history, payments and a request in flight come through phase A and back" do
    assert [_ | _] = migrate(:up, to: before_billing())
    refute MapSet.member?(columns("ai_balances"), "mode")

    positive = account()
    negative = account()
    zero = account()
    old_balance(positive, 7_500_000)
    old_entry(positive, "signup_grant", 2_500_000, 2_500_000)

    old_entry(positive, "purchase", 5_000_000, 7_500_000, %{
      source: "stripe",
      external_id: "cs_test_1"
    })

    old_payment(positive, 500)
    old_balance(negative, -1_200_000)
    old_entry(negative, "admin_grant", 1_000_000, 1_000_000, %{note: "support"})
    old_entry(negative, "usage", -2_200_000, -1_200_000)
    old_balance(zero, 0)
    in_flight = old_request(positive)

    before = raw_balances()
    entries_before = Repo.aggregate("ai_ledger_entries", :count)

    migrate(:up, to: @last_of_phase_a)

    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index"),
           "phase A keeps the old unique index"

    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_mode_index")

    assert raw_balances() == before
    assert Repo.all(from(b in AiBalance, select: b.mode)) |> Enum.uniq() == ["live"]
    assert Repo.aggregate(AiLedgerEntry, :count) == entries_before
    assert Repo.all(from(e in AiLedgerEntry, select: e.mode)) |> Enum.uniq() == ["live"]
    assert [%AiPayment{status: "paid", amount_cents: 500}] = Repo.all(AiPayment)
    assert Repo.aggregate(AiCreditLot, :count) == 0

    for {id, micros} <- before do
      assert Ledger.balance(id, "live") == micros
      assert Ledger.balance(id, "test") == 0

      sum =
        Repo.one(
          from(e in AiLedgerEntry,
            where: e.account_id == ^id,
            select: coalesce(sum(e.amount_micros), 0)
          )
        )

      assert Decimal.to_integer(Decimal.new(sum)) == micros
    end

    Repo.transaction(fn -> Ledger.lock(positive, "live") end)

    assert [%AiCreditLot{origin: "legacy", remaining_micros: 7_500_000, mode: "live"}] =
             Repo.all(AiCreditLot)

    Repo.transaction(fn -> Ledger.lock(negative, "live") end)
    Repo.transaction(fn -> Ledger.lock(zero, "live") end)
    assert Repo.aggregate(AiCreditLot, :count) == 1

    # Today's schema reads a column a later migration adds.
    Repo.query!("ALTER TABLE ai_requests ADD COLUMN bound_micros bigint")
    request = Repo.get!(AiRequest, in_flight)

    {:ok, finished} =
      Requests.finish(
        request,
        "completed",
        {:ok, %{cost_micros: 100_000, input_tokens: 10, output_tokens: 5}},
        900
      )

    assert finished.charged_micros > 0
    assert Ledger.balance(positive, "live") == 7_500_000 - finished.charged_micros

    assert Repo.one!(from(l in AiCreditLot, select: l.remaining_micros)) ==
             7_500_000 - finished.charged_micros

    migrate(:down, to: first_billing())
    refute MapSet.member?(columns("ai_balances"), "mode")
    refute MapSet.member?(columns("ai_ledger_entries"), "mode")

    after_rollback = Map.new(raw_balances())
    assert after_rollback[negative] == -1_200_000
    assert after_rollback[zero] == 0
    assert after_rollback[positive] == 7_500_000 - finished.charged_micros
  end
end
