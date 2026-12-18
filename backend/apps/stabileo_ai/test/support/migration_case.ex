defmodule StabileoAi.MigrationCase do
  @moduledoc """
  A database of its own for a migration test, created for the module and dropped after it, never
  the test database: every query of the test process goes to it. Helpers write rows in the shape
  the schema had before billing.
  """

  use ExUnit.CaseTemplate

  alias Ecto.Migrator
  alias StabileoRepo.Repo

  @first_billing 20_261_217_210_810

  def first_billing, do: @first_billing

  using do
    quote do
      import Ecto.Query
      import StabileoAi.MigrationCase
      alias StabileoRepo.Repo
    end
  end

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

  def migrations, do: Application.app_dir(:stabileo_repo, "priv/repo/migrations")

  def migrate(direction, opts) do
    Migrator.run(
      Repo,
      migrations(),
      direction,
      Keyword.merge([log: false, dynamic_repo: Repo.get_dynamic_repo()], opts)
    )
  end

  def before_billing do
    migrations()
    |> File.ls!()
    |> Enum.map(&(&1 |> String.split("_") |> hd() |> String.to_integer()))
    |> Enum.filter(&(&1 < @first_billing))
    |> Enum.max()
  end

  def now, do: DateTime.utc_now() |> DateTime.truncate(:microsecond)

  def account do
    id = Ecto.UUID.generate()

    Repo.query!(
      "INSERT INTO accounts (id, email, name, inserted_at, updated_at) VALUES ($1, $2, 'Upgrade', now(), now())",
      [Ecto.UUID.dump!(id), "upgrade-#{System.unique_integer([:positive])}@example.com"]
    )

    id
  end

  def old_balance(account_id, micros) do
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

  def old_entry(account_id, kind, amount, after_micros, extra \\ %{}) do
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

  def old_payment(account_id, cents) do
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

  def old_request(account_id) do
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

  def columns(table) do
    Repo.query!("SELECT column_name FROM information_schema.columns WHERE table_name = $1", [
      table
    ]).rows
    |> List.flatten()
    |> MapSet.new()
  end

  def indexes(table) do
    Repo.query!("SELECT indexname FROM pg_indexes WHERE tablename = $1", [table]).rows
    |> List.flatten()
    |> MapSet.new()
  end

  def raw_balances do
    Repo.query!("SELECT account_id, balance_micros FROM ai_balances ORDER BY account_id").rows
    |> Enum.map(fn [id, micros] -> {Ecto.UUID.cast!(id), micros} end)
  end
end
