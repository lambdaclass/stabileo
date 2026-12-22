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

    %{db: db}
  end

  defp connection do
    Repo.config()
    |> Keyword.take([:hostname, :port, :username, :password])
    |> Keyword.put(:pool_size, 1)
  end

  defp psql(db, vars) do
    config = connection()

    args =
      [
        "-X",
        "-q",
        "-h",
        config[:hostname],
        "-p",
        to_string(config[:port] || 5432),
        "-U",
        config[:username],
        "-d",
        db
      ] ++
        Enum.flat_map(vars, fn {k, v} -> ["-v", "#{k}=#{v}"] end) ++ ["-f", @script]

    System.cmd("psql", args,
      env: [{"PGPASSWORD", config[:password] || ""}],
      stderr_to_stdout: true
    )
  end

  defp sql(statement, params), do: Repo.query!(statement, params)
  defp exists?(statement, params), do: sql(statement, params).num_rows > 0

  defp count(table, where, params),
    do: hd(hd(sql("SELECT count(*) FROM #{table} WHERE #{where}", params).rows))

  defp hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)

  defp account(email) do
    id = Ecto.UUID.generate()

    sql(
      "INSERT INTO accounts (id, email, name, inserted_at, updated_at) VALUES ($1::uuid, $2, 'Synthetic', now(), now())",
      [Ecto.UUID.dump!(id), email]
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

  test "a dry run reports and changes nothing; confirmed, it erases and redacts what names the account",
       %{db: db} do
    email = "manual@example.invalid"
    id = account(email)
    other = account("other-manual@example.invalid")

    sql(
      "INSERT INTO projects (id, account_id, name, app_mode, content, content_bytes, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'Puente', 'basic', '\\x00', 1, now(), now())",
      [uuid(id)]
    )

    sql(
      "INSERT INTO feedback (id, account_id, kind, message, contact_email, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'bug', 'm', $2, now(), now())",
      [uuid(id), email]
    )

    sql(
      "INSERT INTO admin_actions (id, action, target_type, target_id, details, inserted_at) VALUES (gen_random_uuid(), 'account.disable', 'account', $1, '{\"email\":\"manual@example.invalid\"}', now())",
      [id]
    )

    sql(
      "INSERT INTO admin_actions (id, action, target_type, target_id, details, inserted_at) VALUES (gen_random_uuid(), 'account.disable', 'account', $1, '{}', now())",
      [other]
    )

    own =
      job(
        "StabileoMarketing.Workers.MetaConversionSender",
        %{"events" => [meta_event(id, email)]},
        "available"
      )

    done =
      job(
        "StabileoMarketing.Workers.MetaConversionSender",
        %{"events" => [meta_event(id, email)]},
        "completed"
      )

    other_event = meta_event(other, "other-manual@example.invalid")

    mixed =
      job(
        "StabileoMarketing.Workers.MetaConversionSender",
        %{"events" => [meta_event(id, email), other_event]},
        "available"
      )

    {out, 0} = psql(db, account_id: id, label: "ABCD-EFGH-JKMN")
    assert out =~ "Dry run"
    assert out =~ "ledger_account_hash: #{hash(id)}"
    assert count("accounts", "id = $1", [uuid(id)]) == 1
    assert count("oban_jobs", "id = $1 AND state = 'available'", [own]) == 1

    {out, 0} = psql(db, account_id: id, label: "ABCD-EFGH-JKMN", confirm: id)
    assert out =~ "Committed."

    assert count("accounts", "id = $1", [uuid(id)]) == 0
    assert count("projects", "account_id = $1", [uuid(id)]) == 0
    assert count("feedback", "contact_email = $1", [email]) == 0

    assert count(
             "admin_actions",
             "target_id IS NULL AND details->>'redacted' = 'privacy' AND details->>'request' = 'ABCD-EFGH-JKMN'",
             []
           ) == 1

    assert count("admin_actions", "target_id = $1", [other]) == 1

    assert count(
             "oban_jobs",
             "id = $1 AND state = 'cancelled' AND args = '{\"redacted\":\"privacy\"}'",
             [own]
           ) == 1

    assert count(
             "oban_jobs",
             "id = $1 AND state = 'completed' AND args = '{\"redacted\":\"privacy\"}'",
             [done]
           ) == 1

    [[args]] = sql("SELECT args FROM oban_jobs WHERE id = $1", [mixed]).rows
    assert args == %{"events" => [other_event]}
    assert count("accounts", "id = $1", [uuid(other)]) == 1
  end

  test "refuses and changes nothing when other people's data or a decision is involved", %{db: db} do
    teacher = account("teacher-manual@example.invalid")
    student = account("student-manual@example.invalid")

    %{rows: [[assignment]]} =
      sql(
        "INSERT INTO assignments (id, account_id, title, exercise, duration_minutes, opens_at, reveal, code, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, 'Parcial', '{}', 60, now(), 'on_submit', 'MANUAL0001', now(), now()) RETURNING id",
        [uuid(teacher)]
      )

    sql(
      "INSERT INTO assignment_attempts (id, assignment_id, account_id, seed, started_at, deadline_at, inserted_at, updated_at) VALUES (gen_random_uuid(), $1, $2, 1, now(), now() + interval '1 hour', now(), now())",
      [assignment, uuid(student)]
    )

    {out, 0} = psql(db, account_id: teacher, confirm: teacher)
    assert out =~ "Refused, nothing changed."
    assert out =~ "other people's attempts on its exams: t"
    assert count("accounts", "id = $1", [uuid(teacher)]) == 1

    {out, 0} = psql(db, account_id: student, confirm: student)
    assert out =~ "its attempts on someone else's exams: t"
    assert count("accounts", "id = $1", [uuid(student)]) == 1

    reused = account("reused-manual@example.invalid")
    earlier = Ecto.UUID.generate()

    job(
      "StabileoMarketing.Workers.MetaConversionSender",
      %{"events" => [meta_event(earlier, "reused-manual@example.invalid")]},
      "completed"
    )

    {out, 0} = psql(db, account_id: reused, confirm: reused)
    assert out =~ "conversion matched by the address alone: t"
    assert count("accounts", "id = $1", [uuid(reused)]) == 1

    {out, 0} = psql(db, account_id: Ecto.UUID.generate())
    assert out =~ "No account with that id."
  end
end
