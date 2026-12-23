defmodule StabileoPrivacy.RestoreTest do
  @moduledoc """
  A whole database copied before the erasures and restored after them: the ledger outside it is
  the only memory of what was erased. Runs on its own databases, outside the SQL sandbox.
  """

  use ExUnit.Case, async: false

  alias StabileoPrivacy.{Erasure, Fixtures, Gate, Ledger, Restore}
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    AdminAction,
    AssignmentAttempt,
    Feedback,
    PrivacyRequest,
    Project
  }

  @moduletag timeout: 300_000

  setup do
    suffix = System.unique_integer([:positive])
    drill = "privacy_drill_#{suffix}"
    snapshot = "privacy_snapshot_#{suffix}"
    ledger = Path.join(System.tmp_dir!(), "privacy-ledger-drill-#{suffix}.log")
    {:ok, admin} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))

    previous = Application.get_env(:stabileo_privacy, :ledger)

    Application.put_env(:stabileo_privacy, :ledger,
      path: ledger,
      key: "drill-privacy-ledger-key-at-least-32-bytes",
      auto_init: false
    )

    on_exit(fn ->
      Application.put_env(:stabileo_privacy, :ledger, previous)
      {:ok, conn} = Postgrex.start_link(Keyword.put(connection(), :database, "postgres"))

      for db <- [drill, snapshot],
          do: Postgrex.query!(conn, "DROP DATABASE IF EXISTS \"#{db}\" WITH (FORCE)", [])

      File.rm(ledger)
    end)

    Postgrex.query!(admin, "CREATE DATABASE \"#{drill}\"", [])
    repo = start_repo(drill)
    Code.put_compiler_option(:ignore_module_conflict, true)

    Ecto.Migrator.run(Repo, Ecto.Migrator.migrations_path(Repo), :up,
      all: true,
      dynamic_repo: repo,
      log: false
    )

    Code.put_compiler_option(:ignore_module_conflict, false)
    :ok = Ledger.init()

    %{admin: admin, drill: drill, snapshot: snapshot, repo: repo}
  end

  defp connection do
    Repo.config()
    |> Keyword.take([:hostname, :port, :username, :password])
    |> Keyword.put(:pool_size, 1)
  end

  defp start_repo(database) do
    {:ok, repo} =
      Repo.start_link(
        Keyword.merge(connection(),
          name: nil,
          database: database,
          pool: DBConnection.ConnectionPool,
          pool_size: 2
        )
      )

    Repo.put_dynamic_repo(repo)
    repo
  end

  defp stop_repo(repo) do
    Repo.put_dynamic_repo(Repo)
    Supervisor.stop(repo)
  end

  test "a backup from before two erasures is cleaned from the ledger alone before the service may start",
       ctx do
    %{account: person, projects: projects, feedback: feedback} = Fixtures.populated()
    anonymous = Repo.insert!(%Feedback{kind: "bug", message: "anon", contact_email: person.email})
    job = Fixtures.meta_job(person, "available")
    admin = StabileoRepo.Factory.insert(:admin)

    audit =
      Fixtures.audit(admin, "account.disable", "account", person.id, %{"email" => person.email})

    teacher = Fixtures.google_account()
    student = Fixtures.google_account()
    attempt = Fixtures.attempt(Fixtures.assignment(teacher), student)
    teacher_project = Fixtures.project(teacher, "Losa")

    stop_repo(ctx.repo)

    Postgrex.query!(
      ctx.admin,
      "CREATE DATABASE \"#{ctx.snapshot}\" TEMPLATE \"#{ctx.drill}\"",
      []
    )

    repo = start_repo(ctx.drill)

    first = run_erasure(person)
    assert first.status == "needs_review"

    {:ok, _} =
      Erasure.resolve_review(first, "feedback_same_email", "erase", "same_person_confirmed", nil)

    second = run_erasure(teacher)

    {:ok, _} =
      Erasure.resolve_review(
        second,
        "third_party_attempts",
        "pseudonymize",
        "academic_record",
        nil
      )

    assert Repo.get(Account, person.id) == nil
    assert :ok = Ledger.check()

    stop_repo(repo)
    Postgrex.query!(ctx.admin, "DROP DATABASE \"#{ctx.drill}\" WITH (FORCE)", [])

    Postgrex.query!(
      ctx.admin,
      "CREATE DATABASE \"#{ctx.drill}\" TEMPLATE \"#{ctx.snapshot}\"",
      []
    )

    repo = start_repo(ctx.drill)

    assert Repo.get(Account, person.id)
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert {:restore_needed, pending} = Ledger.check()
    assert Enum.map(pending, & &1["reference"]) == [first.reference, second.reference]
    assert_raise RuntimeError, ~r/reconcile_after_restore/, fn -> Gate.check!() end

    assert {:ok, %{replayed: 2}} = Restore.reconcile()

    assert Repo.get(Account, person.id) == nil
    for p <- projects, do: assert(Repo.get(Project, p.id) == nil)
    assert Repo.get(Feedback, feedback.id) == nil
    assert Repo.get(Feedback, anonymous.id) == nil
    restored_job = Repo.get!(Oban.Job, job.id)
    assert restored_job.state == "cancelled"
    assert restored_job.args == %{"redacted" => "privacy"}
    assert Repo.get!(AdminAction, audit.id).target_id == nil

    kept = Repo.get!(Account, teacher.id)
    assert kept.email == "erased-#{String.downcase(second.reference)}@erased.invalid"
    assert kept.google_subject == nil
    assert Repo.get(AssignmentAttempt, attempt.id)
    assert Repo.get(Project, teacher_project.id) == nil

    restored = Repo.get_by!(PrivacyRequest, reference: first.reference)
    assert restored.status == "executed"
    assert restored.results["restored_from_ledger"]
    assert restored.results["review"]["feedback_same_email"]["decision"] == "erase"

    assert :ok = Ledger.check()
    assert :ok = Gate.check!()
    assert {:ok, %{replayed: 0}} = Restore.reconcile()

    stop_repo(repo)
  end

  test "a tampered ledger stops the gate; a missing or unwritable one is logged and the service starts",
       ctx do
    stop_repo(ctx.repo)
    repo = start_repo(ctx.drill)
    path = Application.get_env(:stabileo_privacy, :ledger)[:path]
    genesis = File.read!(path)

    File.write!(path, genesis <> ~s({"type":"erasure","reference":"X"}) <> "\tbadmac\n")
    assert {:error, {:ledger_tampered, 2}} = Ledger.check()
    assert_raise RuntimeError, ~r/cannot be trusted/, fn -> Gate.check!() end
    assert_raise RuntimeError, ~r/privacy ledger/, fn -> StabileoPrivacy.Release.sync_ledger() end

    File.rm!(path)
    assert {:error, :ledger_missing} = Ledger.check()
    assert ExUnit.CaptureLog.capture_log(fn -> assert :ok = Gate.check!() end) =~ "ledger_missing"

    File.write!(path, genesis)
    File.chmod!(path, 0o444)
    on_exit(fn -> File.chmod(path, 0o644) end)

    request = run_erasure(Fixtures.google_account())
    assert request.status == "executed"

    assert {:error, {:ledger_behind, 1, {:ledger_unwritable, _}}} = Ledger.check()
    assert ExUnit.CaptureLog.capture_log(fn -> assert :ok = Gate.check!() end) =~ "ledger_behind"

    File.chmod!(path, 0o644)
    assert :ok = Ledger.check()
    assert [_genesis, line] = path |> File.read!() |> String.split("\n", trim: true)
    assert line =~ request.reference
    stop_repo(repo)
  end

  defp run_erasure(account) do
    request = Fixtures.verified_erasure(account)
    {:ok, request} = Erasure.restrict(request)
    {:ok, request} = Erasure.execute(request)
    request
  end

  test "a manual erasure imported after the release lands in the ledger and a restore replays it",
       ctx do
    account = Fixtures.google_account()
    hash = StabileoRepo.Schemas.ErasedAccount.hash(account.id)

    stop_repo(ctx.repo)

    Postgrex.query!(
      ctx.admin,
      "CREATE DATABASE \"#{ctx.snapshot}\" TEMPLATE \"#{ctx.drill}\"",
      []
    )

    repo = start_repo(ctx.drill)

    Repo.delete!(account)
    at = ~U[2027-01-10 12:00:00Z]
    assert {:ok, request} = StabileoPrivacy.Release.import_manual("MANU-ALER-ASE1", hash, at)
    assert request.status == "executed"
    assert {:error, :exists} = StabileoPrivacy.Release.import_manual("MANU-ALER-ASE1", hash, at)

    assert {:error, :invalid_hash} =
             StabileoPrivacy.Release.import_manual("MANU-ALER-ASE2", "nope", at)

    assert :ok = Ledger.check()

    stop_repo(repo)
    Postgrex.query!(ctx.admin, "DROP DATABASE \"#{ctx.drill}\" WITH (FORCE)", [])

    Postgrex.query!(
      ctx.admin,
      "CREATE DATABASE \"#{ctx.drill}\" TEMPLATE \"#{ctx.snapshot}\"",
      []
    )

    repo = start_repo(ctx.drill)

    assert Repo.get(Account, account.id)
    assert {:ok, %{replayed: 1}} = Restore.reconcile()
    assert Repo.get(Account, account.id) == nil
    stop_repo(repo)
  end
end
