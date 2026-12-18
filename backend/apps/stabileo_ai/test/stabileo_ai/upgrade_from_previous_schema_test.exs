defmodule StabileoAi.UpgradeFromPreviousSchemaTest do
  @moduledoc """
  The billing migrations run over a database as production has it before them: balances above,
  below and at zero, Stripe payments, staff grants, usage and a request still in flight. Every
  balance, entry and payment survives as live, the history still adds up, the request in flight is
  charged after the upgrade, credit lots appear only when a balance is next used, and rolling the
  two phases back leaves the previous schema with the same balances.

  It works on a database of its own, created and dropped here, never on the test database.
  """

  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Migrator
  alias StabileoAi.{Ledger, Requests}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AiBalance, AiCreditLot, AiLedgerEntry, AiPayment, AiRequest}

  @moduletag timeout: 300_000
  @first_billing 20_261_217_210_810
  @phase_b 20_261_218_012_615

  setup_all do
    base = Repo.config()
    database = "#{base[:database]}_upgrade_#{System.unique_integer([:positive])}"

    config =
      base
      |> Keyword.merge(database: database, pool: DBConnection.ConnectionPool, pool_size: 2)
      |> Keyword.delete(:ownership_timeout)

    :ok = Ecto.Adapters.Postgres.storage_up(config)
    {:ok, pid} = Repo.start_link(Keyword.put(config, :name, nil))

    on_exit(fn ->
      Process.exit(pid, :normal)
      Ecto.Adapters.Postgres.storage_down(config)
    end)

    {:ok, repo: pid}
  end

  setup %{repo: pid} do
    previous = Repo.put_dynamic_repo(pid)
    on_exit(fn -> Repo.put_dynamic_repo(previous) end)
    :ok
  end

  defp migrations, do: Application.app_dir(:stabileo_repo, "priv/repo/migrations")

  defp migrate(direction, opts) do
    Migrator.run(
      Repo,
      migrations(),
      direction,
      Keyword.merge([log: false, dynamic_repo: Repo.get_dynamic_repo()], opts)
    )
  end

  defp before_billing do
    migrations()
    |> File.ls!()
    |> Enum.map(&(&1 |> String.split("_") |> hd() |> String.to_integer()))
    |> Enum.filter(&(&1 < @first_billing))
    |> Enum.max()
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:microsecond)

  defp account do
    id = Ecto.UUID.generate()

    Repo.query!(
      "INSERT INTO accounts (id, email, name, inserted_at, updated_at) VALUES ($1, $2, 'Upgrade', now(), now())",
      [Ecto.UUID.dump!(id), "upgrade-#{System.unique_integer([:positive])}@example.com"]
    )

    id
  end

  defp old_balance(account_id, micros) do
    Repo.insert_all("ai_balances", [
      %{
        id: Ecto.UUID.bingenerate(),
        account_id: Ecto.UUID.dump!(account_id),
        balance_micros: micros,
        inserted_at: now(),
        updated_at: now()
      }
    ])
  end

  defp old_entry(account_id, kind, amount, after_micros, extra \\ %{}) do
    Repo.insert_all("ai_ledger_entries", [
      Map.merge(
        %{
          id: Ecto.UUID.bingenerate(),
          account_id: Ecto.UUID.dump!(account_id),
          kind: kind,
          amount_micros: amount,
          balance_after_micros: after_micros,
          inserted_at: now()
        },
        extra
      )
    ])
  end

  defp old_payment(account_id, cents) do
    Repo.insert_all("ai_payments", [
      %{
        id: Ecto.UUID.bingenerate(),
        account_id: Ecto.UUID.dump!(account_id),
        source: "stripe",
        external_id: "cs_test_#{System.unique_integer([:positive])}",
        external_payment_id: "pi_test_#{System.unique_integer([:positive])}",
        amount_cents: cents,
        currency: "usd",
        status: "paid",
        refunded_cents: 0,
        paid_at: now(),
        inserted_at: now(),
        updated_at: now()
      }
    ])
  end

  defp old_request(account_id) do
    id = Ecto.UUID.generate()

    Repo.insert_all("ai_requests", [
      %{
        id: Ecto.UUID.dump!(id),
        account_id: Ecto.UUID.dump!(account_id),
        provider: "openrouter",
        model: "x/model",
        status: "started",
        inserted_at: now(),
        updated_at: now()
      }
    ])

    id
  end

  defp columns(table) do
    Repo.query!("SELECT column_name FROM information_schema.columns WHERE table_name = $1", [
      table
    ]).rows
    |> List.flatten()
    |> MapSet.new()
  end

  defp indexes(table) do
    Repo.query!("SELECT indexname FROM pg_indexes WHERE tablename = $1", [table]).rows
    |> List.flatten()
    |> MapSet.new()
  end

  defp raw_balances do
    Repo.query!("SELECT account_id, balance_micros FROM ai_balances ORDER BY account_id").rows
    |> Enum.map(fn [id, micros] -> {Ecto.UUID.cast!(id), micros} end)
  end

  test "balances, history, payments and a request in flight come through both phases and back" do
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

    migrate(:up, to: @phase_b - 1)

    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index"),
           "phase A keeps the old unique index"

    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_mode_index")

    migrate(:up, all: true)
    refute MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index")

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

    {:ok, _} =
      Repo.transaction(fn ->
        balance = Ledger.lock(positive, "test")

        {:ok, _entry, _} =
          Ledger.post(balance, "purchase", 5_000_000, %{
            source: "billing:simulated",
            lot: %{origin: "purchase"}
          })
      end)

    assert Ledger.balance(positive, "test") == 5_000_000

    migrate(:down, to: @phase_b)
    assert MapSet.member?(indexes("ai_balances"), "ai_balances_account_id_index")
    assert Repo.aggregate(from(b in AiBalance, where: b.mode == "test"), :count) == 0
    assert Repo.aggregate(from(e in AiLedgerEntry, where: e.mode == "test"), :count) == 0
    assert Repo.aggregate(from(l in AiCreditLot, where: l.mode == "test"), :count) == 0

    migrate(:down, to: @first_billing)
    refute MapSet.member?(columns("ai_balances"), "mode")
    refute MapSet.member?(columns("ai_ledger_entries"), "mode")

    after_rollback = Map.new(raw_balances())
    assert after_rollback[negative] == -1_200_000
    assert after_rollback[zero] == 0
    assert after_rollback[positive] == 7_500_000 - finished.charged_micros
  end
end
