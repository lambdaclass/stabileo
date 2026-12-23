# Run by migration-check.sh, one stage per call, against a throwaway database (DEV_DB).
# Stages: seed (on the schema before the credit migrations), phase_a, phase_b, rolled_back,
# reapplied. Each prints PASS/FAIL lines and exits 1 on any FAIL.

Logger.configure(level: :warning)

alias StabileoAi.{Holds, Ledger}
alias StabileoRepo.Repo

db = Application.get_env(:stabileo_repo, StabileoRepo.Repo)[:database]

unless String.starts_with?(db, "stabileo_migcheck_") do
  IO.puts("FAIL refusing to run on #{db}: only stabileo_migcheck_* databases")
  System.halt(1)
end

{:ok, _} = Application.ensure_all_started(:postgrex)
{:ok, _} = Application.ensure_all_started(:ecto_sql)
{:ok, _} = Repo.start_link(pool_size: 4)

defmodule Check do
  @state "/tmp/stabileo_migcheck_state.etf"

  def state_path, do: System.get_env("MIGCHECK_STATE", @state)

  def ok(label, true), do: IO.puts("PASS #{label}") && :ok
  def ok(label, false), do: Process.put(:failed, true) && IO.puts("FAIL #{label}")

  def ok(label, left, right) do
    if left == right,
      do: ok(label, true),
      else: Process.put(:failed, true) && IO.puts("FAIL #{label}: #{inspect(left)} != #{inspect(right)}")
  end

  def sql(q, params \\ []), do: Ecto.Adapters.SQL.query!(StabileoRepo.Repo, q, params).rows

  def save(map), do: File.write!(state_path(), :erlang.term_to_binary(map))
  def load, do: state_path() |> File.read!() |> :erlang.binary_to_term()

  def raises?(fun) do
    try do
      fun.()
      false
    rescue
      _ -> true
    end
  end

  @live_tables ~w(ai_balances ai_ledger_entries ai_credit_lots ai_credit_allocations ai_scheduled_grants ai_credit_holds ai_spend_limits ai_spend_quotes ai_credit_hold_events)

  # Empty columns are left out: a later migration's column leaves with the rollback and changes no row.
  def live_digest do
    legacy =
      for t <- ~w(ai_payments ai_requests accounts),
          do: {t, sql("SELECT md5(coalesce(string_agg(r, '|' ORDER BY r), '')) FROM (SELECT jsonb_strip_nulls(to_jsonb(x))::text AS r FROM #{t} x) y")}

    allocations =
      if table?("ai_credit_allocations"),
        do: [
          {"ai_credit_allocations",
           sql(
             "SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a::text), '')) FROM ai_credit_allocations a JOIN ai_credit_lots l ON l.id = a.lot_id WHERE l.mode = 'live'"
           )}
        ],
        else: []

    modal =
      for t <- @live_tables -- ["ai_credit_allocations"],
          table?(t),
          do:
            {t,
             sql(
               "SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) FROM #{t} x WHERE x.\"mode\" = 'live'"
             )}

    Map.new(legacy ++ allocations ++ modal)
  end

  def test_rows do
    allocations =
      if table?("ai_credit_allocations"),
        do: hd(hd(sql("SELECT count(*) FROM ai_credit_allocations a JOIN ai_credit_lots l ON l.id = a.lot_id WHERE l.mode = 'test'"))),
        else: 0

    for t <- @live_tables -- ["ai_credit_allocations"], table?(t), into: %{"ai_credit_allocations" => allocations},
        do: {t, hd(hd(sql("SELECT count(*) FROM #{t} WHERE mode = 'test'")))}
  end

  def table?(t), do: hd(hd(sql("SELECT to_regclass($1) IS NOT NULL", [t])))

  def index?(name), do: hd(hd(sql("SELECT to_regclass($1) IS NOT NULL", [name])))

  def account!(label) do
    id = Ecto.UUID.generate()
    email = "migcheck-#{label}-#{System.unique_integer([:positive])}@example.com"

    sql(
      "INSERT INTO accounts (id, email, name, inserted_at, updated_at) VALUES ($1, $2, $3, now(), now())",
      [Ecto.UUID.dump!(id), email, label]
    )

    id
  end

  def done do
    if Process.get(:failed), do: System.halt(1), else: System.halt(0)
  end
end

stage = List.first(System.argv())
uuid = &Ecto.UUID.dump!/1

case stage do
  "seed" ->
    pos = Check.account!("positive")
    neg = Check.account!("negative")
    zero = Check.account!("zero")
    staff = Check.account!("staff-grant")
    flight = Check.account!("in-flight")

    for {id, micros} <- [{pos, 5_000_000}, {neg, -200_000}, {zero, 0}, {staff, 1_000_000}, {flight, 300_000}] do
      Check.sql("INSERT INTO ai_balances (id, account_id, balance_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, $2, now(), now())", [uuid.(id), micros])
    end

    entries = [
      {pos, "purchase", 6_000_000, 6_000_000, "stripe", nil},
      {pos, "usage", -1_000_000, 5_000_000, nil, nil},
      {neg, "purchase", 100_000, 100_000, "stripe", nil},
      {neg, "usage", -300_000, -200_000, nil, nil},
      {staff, "admin_grant", 1_000_000, 1_000_000, nil, staff},
      {flight, "signup_grant", 300_000, 300_000, nil, nil}
    ]

    for {id, kind, amount, after_m, source, admin} <- entries do
      Check.sql(
        "INSERT INTO ai_ledger_entries (id, account_id, kind, amount_micros, balance_after_micros, source, admin_id, inserted_at) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, now())",
        [uuid.(id), kind, amount, after_m, source, admin && uuid.(admin)]
      )
    end

    for {id, status, ext} <- [{pos, "paid", "cs_paid"}, {pos, "pending", "cs_open"}] do
      Check.sql(
        "INSERT INTO ai_payments (id, account_id, amount_cents, status, source, external_id, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 600, $2, 'stripe', $3, now(), now())",
        [uuid.(id), status, ext]
      )
    end

    Check.sql(
      "INSERT INTO ai_requests (id, account_id, provider, model, status, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'openrouter', 'anthropic/claude-opus-5.5', 'started', now(), now())",
      [uuid.(flight)]
    )

    Check.save(%{accounts: %{pos: pos, neg: neg, zero: zero, staff: staff, flight: flight}})
    Check.ok("legacy data seeded on the schema before the credit migrations", true)
    Check.done()

  "phase_a" ->
    s = Check.load()
    a = s.accounts
    digest = Check.live_digest()

    balances = Check.sql("SELECT account_id, balance_micros, mode FROM ai_balances") |> Map.new(fn [id, m, mode] -> {Ecto.UUID.cast!(id), {m, mode}} end)
    Check.ok("existing balances kept, read as live", balances[a.pos] == {5_000_000, "live"} and balances[a.neg] == {-200_000, "live"} and balances[a.zero] == {0, "live"})
    Check.ok("old unique index on ai_balances(account_id) still there", Check.index?("ai_balances_account_id_index"))

    Check.ok("test credits refused before phase B, for an existing account", Check.raises?(fn -> Repo.transaction(fn -> Ledger.lock(a.pos, "test") end) end))
    fresh = Check.account!("new-in-phase-a")
    Check.ok("test credits refused before phase B, for a new account", Check.raises?(fn -> Repo.transaction(fn -> Ledger.lock(fresh, "test") end) end))

    {:ok, b} = Repo.transaction(fn -> Ledger.lock(fresh, "live") end)
    Check.ok("a new account opens its live balance in phase A", b.balance_micros == 0 and b.mode == "live")

    {:ok, pos_balance} = Repo.transaction(fn -> Ledger.lock(a.pos, "live") end)
    legacy = Check.sql("SELECT origin, remaining_micros FROM ai_credit_lots WHERE account_id = $1", [uuid.(a.pos)])
    Check.ok("a positive balance gets one legacy lot of all of it the first time it is locked", pos_balance.balance_micros == 5_000_000 and legacy == [["legacy", 5_000_000]])
    {:ok, neg_balance} = Repo.transaction(fn -> Ledger.lock(a.neg, "live") end)
    Check.ok("a negative balance stays as it was, with no lot", neg_balance.balance_micros == -200_000 and Check.sql("SELECT count(*) FROM ai_credit_lots WHERE account_id = $1", [uuid.(a.neg)]) == [[0]])

    old = Check.account!("old-code-in-phase-a")
    Check.sql("INSERT INTO ai_balances (id, account_id, balance_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 0, now(), now()) ON CONFLICT (account_id) DO NOTHING", [uuid.(old)])
    Check.sql("INSERT INTO ai_balances (id, account_id, balance_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 0, now(), now()) ON CONFLICT (account_id) DO NOTHING", [uuid.(old)])
    Check.ok("the previous version's insert (no mode, ON CONFLICT (account_id)) still works in phase A and lands as live", Check.sql("SELECT mode FROM ai_balances WHERE account_id = $1", [uuid.(old)]) == [["live"]])

    Check.ok("payments, requests in flight and accounts untouched by phase A", Map.take(digest, ~w(ai_payments ai_requests)) == Map.take(Check.live_digest(), ~w(ai_payments ai_requests)))
    Check.ok("the request in flight is still started", Check.sql("SELECT status FROM ai_requests WHERE account_id = $1", [uuid.(a.flight)]) == [["started"]])
    Check.save(Map.put(s, :fresh_a, fresh))
    Check.done()

  "phase_b" ->
    s = Check.load()
    a = s.accounts
    Check.ok("old unique index gone after phase B", not Check.index?("ai_balances_account_id_index"))

    after_b = Check.account!("new-after-phase-b")

    for id <- [a.pos, a.zero, s.fresh_a, after_b] do
      {:ok, _} =
        Repo.transaction(fn ->
          balance = Ledger.lock(id, "test")
          {:ok, _, balance} = Ledger.post(balance, "purchase", 2_000_000, %{source: "migcheck", external_id: "test-#{id}", lot: %{origin: "purchase"}})
          {:ok, hold, :new} = Holds.reserve(balance, "migcheck-#{id}", %{operation: "chat", micros: 100_000})
          {:ok, _} = Holds.close(hold, "cancelled")
        end)
    end

    {:ok, _} = Repo.transaction(fn -> Ledger.lock(after_b, "live") end)
    Check.ok("both modes open for existing accounts and for new ones before and after phase B", Check.sql("SELECT count(*) FROM ai_balances WHERE mode = 'test'") == [[4]])

    Check.sql("INSERT INTO ai_spend_limits (id, account_id, mode, monthly_cap_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'test', 1000, now(), now())", [uuid.(a.pos)])
    Check.sql("INSERT INTO ai_spend_quotes (id, account_id, mode, operation, tier, model, micros, needs_confirmation, source, expires_at, inserted_at) VALUES (gen_random_uuid(), $1, 'test', 'chat', 'intermedio', 'm', 10000, false, 'assumed', now(), now())", [uuid.(a.pos)])
    Check.sql("INSERT INTO ai_scheduled_grants (id, account_id, mode, kind, amount_micros, starts_at, lot_origin, lot_source_type, lot_source_id, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'test', 'subscription_grant', 10000, now() + interval '1 day', 'subscription', 'billing_subscription_period', 'migcheck:1', now(), now())", [uuid.(a.pos)])

    lot = Check.sql("SELECT id FROM ai_credit_lots WHERE account_id = $1 AND mode = 'test' LIMIT 1", [uuid.(a.pos)]) |> hd() |> hd()
    Check.sql("INSERT INTO billing_transactions (id, account_id, provider, mode, external_id, kind, status, currency, lot_id, credits_granted_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'paddle', 'test', 'txn_migcheck', 'credit_pack', 'completed', 'USD', $2, 2000000, now(), now())", [uuid.(a.pos), lot])
    Check.sql("INSERT INTO billing_orders (id, account_id, provider, mode, kind, status, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'paddle', 'test', 'credit_pack', 'open', now(), now())", [uuid.(a.pos)])

    Check.ok("an old-version insert with ON CONFLICT (account_id) fails after phase B, as documented", Check.raises?(fn -> Check.sql("INSERT INTO ai_balances (id, account_id, balance_micros, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 0, now(), now()) ON CONFLICT (account_id) DO NOTHING", [uuid.(after_b)]) end))

    Check.save(Map.merge(s, %{after_b: after_b, live: Check.live_digest(), billing_test: Check.sql("SELECT count(*) FROM billing_transactions WHERE mode = 'test'")}))
    Check.ok("test data written in every table phase B's rollback clears", Enum.all?(Check.test_rows(), fn {t, n} -> t in ~w(ai_credit_allocations) or n > 0 end))
    Check.done()

  "rolled_back" ->
    s = Check.load()
    Check.ok("live data identical after rolling phase B back", Check.live_digest(), s.live)
    Check.ok("every test row of the credit tables is gone", Enum.all?(Check.test_rows(), fn {_t, n} -> n == 0 end))
    Check.ok("billing's test records stay as history, their lot link cleared", Check.sql("SELECT count(*), count(lot_id) FROM billing_transactions WHERE mode = 'test'") == [[hd(hd(s.billing_test)), 0]])
    Check.ok("the rollback left its mark for test", Check.sql("SELECT mode, reason FROM ai_mode_resets") == [["test", "phase_b_rollback"]])
    Check.ok("old unique index back", Check.index?("ai_balances_account_id_index"))
    Check.ok("test credits refused again", Check.raises?(fn -> Repo.transaction(fn -> Ledger.lock(s.accounts.pos, "test") end) end))
    Check.done()

  "reapplied" ->
    s = Check.load()
    Check.ok("live data identical after applying phase B again", Check.live_digest(), s.live)
    {:ok, b} = Repo.transaction(fn -> Ledger.lock(s.accounts.pos, "test") end)
    Check.ok("test balance starts from zero, nothing rebuilt", b.balance_micros == 0 and Check.sql("SELECT count(*) FROM ai_credit_lots WHERE mode = 'test'") == [[0]])
    Check.ok("the reset that keeps old sandbox transactions from granting again is in place", Ledger.reset_at("test") != nil)
    Check.done()

  "empty" ->
    Check.ok("every credit table exists on an empty database", Enum.all?(~w(ai_balances ai_credit_lots ai_scheduled_grants ai_credit_holds ai_spend_quotes ai_credit_hold_events ai_mode_resets), &Check.table?/1))
    Check.done()
end
