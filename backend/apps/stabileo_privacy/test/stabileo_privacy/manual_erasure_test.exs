defmodule StabileoPrivacy.ManualErasureTest do
  @moduledoc """
  `scripts/privacy/manual-erasure.sql` through psql, on a database migrated only as far as the
  schema production runs before the privacy release, with rows written as raw SQL.
  """

  use ExUnit.Case, async: false

  alias StabileoRepo.Repo

  @moduletag timeout: 300_000
  @script Path.expand("../../../../../scripts/privacy/manual-erasure.sql", __DIR__)
  @before_privacy 20_261_211_012_530

  setup do
    db = "privacy_manual_#{System.unique_integer([:positive])}"
    {:ok, admin} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))
    Postgrex.query!(admin, "CREATE DATABASE \"#{db}\"", [])

    on_exit(fn ->
      {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))
      Postgrex.query!(conn, "DROP DATABASE IF EXISTS \"#{db}\" WITH (FORCE)", [])
    end)

    {:ok, repo} =
      Repo.start_link(
        Keyword.merge(connection(),
          name: nil,
          database: db,
          pool: DBConnection.ConnectionPool,
          pool_size: 2
        )
      )

    Code.put_compiler_option(:ignore_module_conflict, true)

    Ecto.Migrator.run(Repo, Ecto.Migrator.migrations_path(Repo), :up,
      to: @before_privacy,
      dynamic_repo: repo,
      log: false
    )

    Code.put_compiler_option(:ignore_module_conflict, false)
    Repo.put_dynamic_repo(repo)

    refute exists?(
             "SELECT 1 FROM information_schema.tables WHERE table_name = 'privacy_requests'",
             []
           )

    %{db: db, repo: repo}
  end

  defp connection do
    Repo.config()
    |> Keyword.take([:hostname, :port, :username, :password])
    |> Keyword.put(:pool_size, 1)
  end

  defp repo_admin do
    {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))
    conn
  end

  @label "ABCD-EFGH-JKMN"
  @received "2026-12-01T10:30:00Z"

  defp psql(db, vars, script \\ @script) do
    config = connection()

    args =
      ["-X", "-q", "-h", config[:hostname], "-p", to_string(config[:port] || 5432)] ++
        ["-U", config[:username], "-d", db] ++
        Enum.flat_map(vars, fn {k, v} -> ["-v", "#{k}=#{v}"] end) ++ ["-f", script]

    System.cmd("psql", args,
      env: [{"PGPASSWORD", config[:password] || ""}],
      stderr_to_stdout: true
    )
  end

  defp rehearse(db, id, extra \\ []),
    do: psql(db, Keyword.merge([account_id: id, label: @label, received_at: @received], extra))

  # The pool and the test's own connections stay open, so the script is told how many to expect.
  defp erase(db, id, extra \\ []),
    do: rehearse(db, id, Keyword.merge([confirm: id, rehearsal_sessions: 20], extra))

  defp receipt(out) do
    case Regex.run(~r/manual-erasure-receipt: (\{.*\})/, out) do
      [_, json] -> Jason.decode!(json)
      nil -> nil
    end
  end

  defp connect(db) do
    {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, db))
    conn
  end

  # Waits until the script is blocked on a lock another connection holds.
  defp until_blocked(attempts \\ 200) do
    blocked =
      exists?(
        "SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND application_name = 'psql' AND wait_event_type = 'Lock'",
        []
      )

    cond do
      blocked ->
        :ok

      attempts == 0 ->
        flunk("the script never waited for the lock")

      true ->
        receive(do: (:never -> :ok), after: (25 -> :ok))
        until_blocked(attempts - 1)
    end
  end

  defp fingerprint do
    for table <-
          ~w(accounts projects feedback assignments assignment_attempts admin_actions sessions oban_jobs) do
      sql("SELECT count(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM #{table} t", []).rows
    end
  end

  defp sql(statement, params), do: Repo.query!(statement, params)
  defp exists?(statement, params), do: sql(statement, params).num_rows > 0

  defp count(table, where, params),
    do: hd(hd(sql("SELECT count(*) FROM #{table} WHERE #{where}", params).rows))

  defp hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)

  defp account(email, active \\ false) do
    id = Ecto.UUID.generate()

    sql(
      "INSERT INTO accounts (id, email, name, is_active, inserted_at, updated_at) VALUES ($1::uuid, $2, 'Synthetic', $3, now(), now())",
      [Ecto.UUID.dump!(id), email, active]
    )

    id
  end

  defp uuid(id), do: Ecto.UUID.dump!(id)

  defp job(worker, args, state) do
    %{rows: [[id]]} =
      sql(
        "INSERT INTO oban_jobs (state, queue, worker, args, errors, attempt, max_attempts) VALUES ($1, 'ad_conversions', $2, $3, ARRAY['{\"error\":\"x\"}'::jsonb], 1, 5) RETURNING id",
        [state, worker, args]
      )

    id
  end

  defp meta_event(account_id, email),
    do: %{
      "event_id" => hash(account_id),
      "user_data" => %{"external_id" => hash(account_id), "em" => hash(email)}
    }

  defp meta_job(events, state),
    do: job("StabileoMarketing.Workers.MetaConversionSender", %{"events" => events}, state)

  defp job_row(id),
    do: hd(sql("SELECT state::text, args FROM oban_jobs WHERE id = $1", [id]).rows)

  defp exam(owner) do
    %{rows: [[id]]} =
      sql(
        "INSERT INTO assignments (id, account_id, title, exercise, duration_minutes, opens_at, reveal, code, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'Parcial', '{}', 60, now(), 'on_submit', $2, now(), now()) RETURNING id",
        [uuid(owner), "M#{System.unique_integer([:positive])}"]
      )

    id
  end

  @attempt "INSERT INTO assignment_attempts (id, assignment_id, account_id, seed, started_at, deadline_at, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, $2, 1, now(), now() + interval '1 hour', now(), now())"

  test "a rehearsal only reads and leaves nothing importable; confirmed, it erases and prints its receipt",
       %{db: db} do
    email = "manual@example.invalid"
    id = account(email)
    other = account("other-manual@example.invalid", true)

    sql(
      "INSERT INTO projects (id, account_id, name, app_mode, content, content_bytes, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'Puente', 'basic', '\\x00', 1, now(), now())",
      [uuid(id)]
    )

    sql(
      "INSERT INTO feedback (id, account_id, kind, message, contact_email, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'bug', 'm', $2, now(), now())",
      [uuid(id), email]
    )

    for target <- [id, other],
        do:
          sql(
            "INSERT INTO admin_actions (id, action, target_type, target_id, details, inserted_at) VALUES (gen_random_uuid(), 'account.disable', 'account', $1, '{\"email\":\"x@example.invalid\"}', now())",
            [target]
          )

    own = meta_job([meta_event(id, email)], "available")
    done = meta_job([meta_event(id, email)], "completed")
    other_event = meta_event(other, "other-manual@example.invalid")
    mixed = meta_job([meta_event(id, email), other_event], "available")

    x =
      job(
        "StabileoMarketing.Workers.XConversionSender",
        %{
          "conversions" => [
            %{
              "conversion_id" => "activation-" <> hash(id),
              "identifiers" => [%{"hashed_email" => hash(email)}]
            }
          ]
        },
        "scheduled"
      )

    before = fingerprint()
    {out, 0} = rehearse(db, id)
    assert out =~ "REHEARSAL: nothing changed. No blockers now"
    refute out =~ hash(id)
    assert receipt(out) == nil
    assert fingerprint() == before

    {out, 0} = erase(db, id)
    assert out =~ "COMMITTED."

    assert %{
             "reference" => @label,
             "received_at" => @received,
             "erased_at" => erased_at,
             "account_hash" => account_hash,
             "conversions" => conversions
           } = receipt(out)

    assert account_hash == hash(id)
    assert {:ok, at, 0} = DateTime.from_iso8601(erased_at)
    assert abs(DateTime.diff(DateTime.utc_now(), at)) < 60

    assert Enum.sort(Enum.map(conversions, &{&1["id"], &1["platform"], &1["state"], &1["alone"]})) ==
             Enum.sort([
               {own, "meta", "available", true},
               {done, "meta", "completed", true},
               {mixed, "meta", "available", false},
               {x, "x", "scheduled", true}
             ])

    assert count("accounts", "id = $1", [uuid(id)]) == 0
    assert count("projects", "account_id = $1", [uuid(id)]) == 0
    assert count("feedback", "contact_email = $1", [email]) == 0

    assert count(
             "admin_actions",
             "target_id IS NULL AND details->>'redacted' = 'privacy' AND details->>'request' = '#{@label}'",
             []
           ) == 1

    assert count("admin_actions", "target_id = $1", [other]) == 1
    assert job_row(own) == ["cancelled", %{"redacted" => "privacy"}]
    assert job_row(done) == ["completed", %{"redacted" => "privacy"}]
    assert job_row(x) == ["cancelled", %{"redacted" => "privacy"}]
    assert job_row(mixed) == ["available", %{"events" => [other_event]}]
    assert count("accounts", "id = $1", [uuid(other)]) == 1

    after_erasure = fingerprint()
    {again, 0} = erase(db, id)
    assert again =~ "already committed"
    assert receipt(again) == receipt(out)
    assert fingerprint() == after_erasure

    {conflict, 3} = erase(db, other)
    assert conflict =~ "already recorded with this reference or account and other data"
    {conflict, 3} = erase(db, id, received_at: "2026-12-02T10:30:00Z")
    assert conflict =~ "already recorded with this reference or account and other data"
  end

  test "erasing is suspended in every database but the ones of these tests" do
    other = "privacy_real_#{System.unique_integer([:positive])}"
    Postgrex.query!(repo_admin(), "CREATE DATABASE \"#{other}\"", [])

    on_exit(fn ->
      Postgrex.query!(repo_admin(), "DROP DATABASE IF EXISTS \"#{other}\" WITH (FORCE)", [])
    end)

    id = Ecto.UUID.generate()
    assert {out, 3} = erase(other, id)
    assert out =~ "REFUSED: erasing by hand is suspended"
    assert receipt(out) == nil
  end

  test "a malformed reference, account, date or confirmation is an error that changes nothing", %{
    db: db
  } do
    id = account("inputs-manual@example.invalid")
    before = fingerprint()

    for {bad, message} <- [
          {[label: "manual"], "label must be"},
          {[label: ""], "label must be"},
          {[received_at: ""], "received_at must be"},
          {[received_at: "2026-12-01"], "received_at must be"},
          {[received_at: "2099-01-01T00:00:00Z"], "not a possible reception time"},
          {[received_at: "2024-01-01T00:00:00Z"], "not a possible reception time"},
          {[confirm: Ecto.UUID.generate()], "confirm does not match"},
          {[account_id: "nope"], "account_id must be"}
        ] do
      assert {out, 3} = erase(db, id, bad)
      assert out =~ message
      assert receipt(out) == nil
    end

    missing = Ecto.UUID.generate()
    assert {out, 3} = erase(db, missing)
    assert out =~ "no account with that id"
    assert fingerprint() == before
  end

  test "an erasure needs the account disabled, its sessions closed and no other client connected",
       %{db: db} do
    id = account("live-manual@example.invalid", true)

    sql(
      "INSERT INTO sessions (id, account_id, expires_at, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, now() + interval '1 day', now(), now())",
      [uuid(id)]
    )

    assert {out, 3} = erase(db, id)
    assert out =~ "account still enabled: 1"
    assert out =~ "sessions still open: 1"

    sql("UPDATE accounts SET is_active = false", [])
    sql("UPDATE sessions SET revoked_at = now()", [])

    assert {out, 3} = erase(db, id, rehearsal_sessions: 0)
    assert out =~ "other clients are connected"
    assert count("accounts", "id = $1", [uuid(id)]) == 1

    assert {_, 0} = erase(db, id)
    assert count("accounts", "id = $1", [uuid(id)]) == 0
  end

  test "refuses with an error and changes nothing when other people's data or a decision is involved",
       %{db: db} do
    teacher = account("teacher-manual@example.invalid")
    student = account("student-manual@example.invalid")
    sql(@attempt, [exam(teacher), uuid(student)])

    assert {out, 3} = erase(db, teacher)
    assert out =~ "other people's attempts on its exams: 1"
    assert out =~ "REFUSED: nothing changed"
    assert receipt(out) == nil

    assert {out, 3} = erase(db, student)
    assert out =~ "its attempts on someone else's exams: 1"

    {out, 0} = rehearse(db, teacher)
    assert out =~ "The erasure would be refused."

    buyer = account("buyer-manual@example.invalid")

    sql(
      "INSERT INTO ai_payments (id, account_id, source, amount_cents, currency, status, refunded_cents, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'stripe', 1000, 'usd', 'paid', 0, now(), now())",
      [uuid(buyer)]
    )

    assert {out, 3} = erase(db, buyer)
    assert out =~ "purchases of AI balance: 1"

    reused = account("reused-manual@example.invalid")
    meta_job([meta_event(Ecto.UUID.generate(), "reused-manual@example.invalid")], "completed")
    assert {out, 3} = erase(db, reused)
    assert out =~ "conversions of contradictory or unproven identity: 1"

    mixed_ids = account("mixed-manual@example.invalid")

    contradictory =
      put_in(
        meta_event(mixed_ids, "mixed-manual@example.invalid"),
        ["user_data", "external_id"],
        hash(teacher)
      )

    job_id = meta_job([contradictory], "available")

    for target <- [mixed_ids, teacher] do
      assert {out, 3} = erase(db, target)
      assert out =~ "conversions of contradictory or unproven identity: 1"
    end

    assert job_row(job_id) == ["available", %{"events" => [contradictory]}]

    for id <- [teacher, student, buyer, reused, mixed_ids],
        do: assert(count("accounts", "id = $1", [uuid(id)]) == 1)
  end

  describe "two connections" do
    test "an exam start already in flight finishes, and the erasure sees its attempt and refuses",
         %{db: db} do
      teacher = account("race-teacher@example.invalid")
      student = account("race-student@example.invalid", true)
      exam = exam(teacher)
      writer = connect(db)

      Postgrex.query!(writer, "BEGIN", [])
      Postgrex.query!(writer, "SELECT id FROM assignments WHERE id = $1 FOR SHARE", [exam])
      script = Task.async(fn -> erase(db, teacher) end)
      until_blocked()
      Postgrex.query!(writer, @attempt, [exam, uuid(student)])
      Postgrex.query!(writer, "COMMIT", [])

      assert {out, 3} = Task.await(script, 30_000)
      assert out =~ "other people's attempts on its exams: 1"
      assert count("accounts", "id = $1", [uuid(teacher)]) == 1
      assert count("assignment_attempts", "account_id = $1", [uuid(student)]) == 1
    end

    test "an exam start that arrives during the erasure finds no exam and writes nothing", %{
      db: db
    } do
      teacher = account("late-teacher@example.invalid")
      student = account("late-student@example.invalid", true)
      exam = exam(teacher)
      unrelated = meta_job([meta_event(student, "late-student@example.invalid")], "available")
      worker = connect(db)
      writer = connect(db)

      Postgrex.query!(worker, "BEGIN", [])
      Postgrex.query!(worker, "UPDATE oban_jobs SET priority = 1 WHERE id = $1", [unrelated])
      script = Task.async(fn -> erase(db, teacher) end)
      until_blocked()

      start =
        Task.async(fn ->
          Postgrex.query!(writer, "SELECT id FROM assignments WHERE id = $1 FOR SHARE", [exam])
        end)

      assert Task.yield(start, 200) == nil
      Postgrex.query!(worker, "COMMIT", [])

      assert {out, 0} = Task.await(script, 30_000)
      assert out =~ "COMMITTED."
      assert Task.await(start).num_rows == 0
      assert count("assignment_attempts", "true", []) == 0
      assert count("accounts", "id = $1", [uuid(student)]) == 1
    end

    test "a job a worker takes before the lock is a send in flight: refused, untouched", %{db: db} do
      email = "worker-manual@example.invalid"
      id = account(email)
      event = meta_event(id, email)
      job = meta_job([event], "available")
      worker = connect(db)

      Postgrex.query!(worker, "BEGIN", [])

      Postgrex.query!(
        worker,
        "UPDATE oban_jobs SET state = 'executing', attempted_at = now() WHERE id = $1",
        [job]
      )

      script = Task.async(fn -> erase(db, id) end)
      until_blocked()
      Postgrex.query!(worker, "COMMIT", [])

      assert {out, 3} = Task.await(script, 30_000)
      assert out =~ "conversions being sent: 1"
      assert receipt(out) == nil
      assert job_row(job) == ["executing", %{"events" => [event]}]
      assert count("accounts", "id = $1", [uuid(id)]) == 1
    end

    test "a batch another connection rewrites before the lock keeps what that connection left", %{
      db: db
    } do
      email = "batch-manual@example.invalid"
      id = account(email)
      b = meta_event(Ecto.UUID.generate(), "b@example.invalid")
      c = meta_event(Ecto.UUID.generate(), "c@example.invalid")
      job = meta_job([meta_event(id, email), b, c], "available")
      writer = connect(db)

      Postgrex.query!(writer, "BEGIN", [])

      Postgrex.query!(writer, "UPDATE oban_jobs SET args = $2 WHERE id = $1", [
        job,
        %{"events" => [meta_event(id, email), c]}
      ])

      script = Task.async(fn -> erase(db, id) end)
      until_blocked()
      Postgrex.query!(writer, "COMMIT", [])

      assert {_, 0} = Task.await(script, 30_000)
      assert job_row(job) == ["available", %{"events" => [c]}]
    end
  end

  test "a failure inside the erasure rolls everything back and prints no receipt", %{db: db} do
    id = account("fault-manual@example.invalid")

    sql(
      "CREATE FUNCTION fail_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected'; END $$",
      []
    )

    sql(
      "CREATE CONSTRAINT TRIGGER fail_at_commit AFTER DELETE ON accounts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_delete()",
      []
    )

    before = fingerprint()
    assert {out, 3} = erase(db, id)
    assert out =~ "injected"
    refute out =~ "COMMITTED."
    assert receipt(out) == nil
    assert fingerprint() == before
  end

  describe "with the release that follows" do
    defp migrate_all(repo) do
      Code.put_compiler_option(:ignore_module_conflict, true)

      Ecto.Migrator.run(Repo, Ecto.Migrator.migrations_path(Repo), :up,
        all: true,
        dynamic_repo: repo,
        log: false
      )

      Code.put_compiler_option(:ignore_module_conflict, false)
    end

    defp ledger do
      path =
        Path.join(System.tmp_dir!(), "privacy-urgent-#{System.unique_integer([:positive])}.log")

      previous = Application.get_env(:stabileo_privacy, :ledger)

      Application.put_env(:stabileo_privacy, :ledger,
        path: path,
        key: "urgent-privacy-ledger-key-at-least-32-bytes"
      )

      on_exit(fn ->
        Application.put_env(:stabileo_privacy, :ledger, previous)
        File.rm(path)
      end)

      :ok = StabileoPrivacy.Ledger.init()
    end

    test "a rehearsal, migrated, imported by mistake and reconciled, erases nobody", %{
      db: db,
      repo: repo
    } do
      id = account("rehearsed-manual@example.invalid", true)
      assert {_, 0} = rehearse(db, id)
      migrate_all(repo)
      ledger()

      assert {:error, :not_committed} = StabileoPrivacy.ManualImport.run(@label, hash(id))
      assert {:ok, %{replayed: 0}} = StabileoPrivacy.Restore.reconcile()
      assert count("accounts", "id = $1 AND is_active", [uuid(id)]) == 1
      assert {out, 3} = erase(db, id)
      assert out =~ "use the admin site"
    end

    test "a committed erasure is imported from its own evidence; an older copy is erased again with the same command",
         %{db: db, repo: repo} do
      id = account("urgent-manual@example.invalid")
      [row] = sql("SELECT to_jsonb(a) FROM accounts a WHERE id = $1", [uuid(id)]).rows

      assert {out, 0} = erase(db, id)

      sql("INSERT INTO accounts SELECT * FROM jsonb_populate_record(NULL::accounts, $1)", row)
      sql("DELETE FROM admin_actions", [])
      assert {again, 0} = erase(db, id)
      assert receipt(again)["account_hash"] == receipt(out)["account_hash"]
      assert count("accounts", "id = $1", [uuid(id)]) == 0

      migrate_all(repo)
      ledger()

      assert {:ok, request} =
               StabileoPrivacy.ManualImport.run(@label, receipt(again)["account_hash"])

      assert request.received_at == ~U[2026-12-01 10:30:00Z]
      assert {:ok, %{replayed: 0}} = StabileoPrivacy.Restore.reconcile()
    end
  end
end
