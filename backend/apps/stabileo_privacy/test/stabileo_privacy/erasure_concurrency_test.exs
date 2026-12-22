defmodule StabileoPrivacy.ErasureConcurrencyTest do
  @moduledoc """
  Races against the real writers, on committed data. A barrier in `StabileoRepo.AccountLock`
  stops one side right after it took the account's lock, so each interleaving is chosen, not
  hoped for.
  """

  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAssignments.Exams
  alias StabileoAuth.Sessions
  alias StabileoPrivacy.{Erasure, Fixtures, Requests}
  alias StabileoRepo.{Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AssignmentAttempt,
    ErasedAccount,
    PrivacyReauthUse,
    PrivacyRequest,
    Project,
    Session
  }

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_assignments_enabled(true)
    {:ok, _} = Features.set_cloud_projects_enabled(true)

    on_exit(fn ->
      Application.delete_env(:stabileo_repo, :account_lock_hook)
      Sandbox.mode(Repo, :auto)
      StabileoRepo.SystemSettings.delete("assignments_enabled")
      StabileoRepo.SystemSettings.delete("cloud_projects_enabled")
      Repo.delete_all(PrivacyReauthUse)
      Repo.delete_all(PrivacyRequest)
      Repo.delete_all(AssignmentAttempt)

      Repo.delete_all(
        from(a in Account,
          where: like(a.email, "%@example.invalid") or like(a.email, "%@erased.invalid")
        )
      )

      Repo.delete_all(ErasedAccount)
      Sandbox.mode(Repo, :manual)
    end)

    Application.put_env(:stabileo_repo, :account_lock_hook, fn stage, account_id ->
      case Process.get(:pause_at) do
        {^stage, ^account_id, parent} ->
          Process.delete(:pause_at)
          send(parent, {:paused, self()})
          receive(do: (:resume -> :ok))

        _ ->
          :ok
      end
    end)

    :ok
  end

  # Runs `fun` in a task that stops right after taking `stage` on the account, and answers once it has.
  defp paused(stage, account_id, fun) do
    parent = self()

    task =
      Task.async(fn ->
        Process.put(:pause_at, {stage, account_id, parent})
        fun.()
      end)

    pid = task.pid
    assert_receive {:paused, ^pid}, 5_000
    task
  end

  defp resume(task, timeout \\ 10_000) do
    send(task.pid, :resume)
    Task.await(task, timeout)
  end

  defp waiting?(task) do
    Process.sleep(150)

    Process.info(task.pid, :status) in [{:status, :waiting}, {:status, :running}] and
      Task.yield(task, 0) == nil
  end

  defp restricted(account) do
    {:ok, request} = Erasure.restrict(Fixtures.verified_erasure(account))
    request
  end

  defp content, do: %{"v" => 1} |> Jason.encode!() |> :zlib.gzip() |> Base.encode64()

  defp project_params, do: %{"name" => "Late", "app_mode" => "basic", "content" => content()}

  describe "projects" do
    test "a save holding the account's lock makes the restriction wait, then is erased with it" do
      account = Fixtures.google_account()
      request = Fixtures.verified_erasure(account)

      save =
        paused(:shared, account.id, fn ->
          StabileoProjects.Projects.create(account, project_params())
        end)

      restriction = Task.async(fn -> Erasure.restrict(request) end)
      assert waiting?(restriction)

      assert {:ok, project} = resume(save)
      assert {:ok, restricted} = Task.await(restriction, 10_000)
      assert {:ok, %{status: "executed"}} = Erasure.execute(restricted)
      assert Repo.get(Project, project.id) == nil
      assert Repo.get(Account, account.id) == nil
    end

    test "a save that arrives while the erasure holds the account fails instead of writing late" do
      account = Fixtures.google_account()
      request = restricted(account)

      erasure = paused(:exclusive, account.id, fn -> Erasure.execute(request) end)
      save = Task.async(fn -> StabileoProjects.Projects.create(account, project_params()) end)
      assert waiting?(save)

      assert {:ok, %{status: "executed"}} = resume(erasure)
      assert {:error, :account_unavailable} = Task.await(save, 10_000)
      assert Repo.aggregate(from(p in Project, where: p.account_id == ^account.id), :count) == 0
    end
  end

  describe "exams" do
    test "an attempt started before the restriction is seen, kept and sent to review" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      assignment = Fixtures.assignment(teacher)

      start = paused(:shared, student.id, fn -> Exams.start(student, assignment.code) end)
      restriction = Task.async(fn -> Erasure.restrict(Fixtures.verified_erasure(teacher)) end)

      assert {:ok, {attempt, _}} = resume(start)
      assert {:ok, request} = Task.await(restriction, 10_000)
      assert {:ok, done} = Erasure.execute(request)

      assert done.status == "needs_review"
      assert "third_party_attempts" in done.review_reasons
      assert Repo.get(AssignmentAttempt, attempt.id)
      assert Repo.get(Account, teacher.id)
    end

    test "an attempt that reaches the exam after the restriction is refused" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      assignment = Fixtures.assignment(teacher)
      request = restricted(teacher)

      assert {:error, :not_found} = Exams.start(student, assignment.code)
      assert {:ok, done} = Erasure.execute(request)
      assert done.status == "executed"
      assert Repo.get(Account, teacher.id) == nil
    end
  end

  describe "sessions" do
    test "a refresh holding the lock finishes first and its new session is revoked by the restriction" do
      account = Fixtures.google_account()
      {:ok, session} = Sessions.create_session(account)

      rotate = paused(:shared, account.id, fn -> Sessions.rotate_session(session) end)
      restriction = Task.async(fn -> Erasure.restrict(Fixtures.verified_erasure(account)) end)
      assert waiting?(restriction)

      assert {:ok, %Session{}} = resume(rotate)
      assert {:ok, %{status: "restricted"}} = Task.await(restriction, 10_000)

      assert Repo.aggregate(
               from(s in Session, where: s.account_id == ^account.id and is_nil(s.revoked_at)),
               :count
             ) == 0
    end

    test "a refresh that arrives during the restriction is refused" do
      account = Fixtures.google_account()
      {:ok, session} = Sessions.create_session(account)
      request = Fixtures.verified_erasure(account)

      restriction = paused(:exclusive, account.id, fn -> Erasure.restrict(request) end)
      rotate = Task.async(fn -> Sessions.rotate_session(session) end)
      assert waiting?(rotate)

      assert {:ok, %{status: "restricted"}} = resume(restriction)
      assert {:error, :account_disabled} = Task.await(rotate, 10_000)
    end
  end

  describe "the profile and the admin" do
    test "the same confirmation sent twice at once erases once and answers the same request" do
      account = Fixtures.google_account()
      reauth = Fixtures.reauth(account)

      results =
        [
          fn -> Requests.erase_from_profile(account, reauth) end,
          fn -> Requests.erase_from_profile(account, reauth) end
        ]
        |> Enum.map(&Task.async/1)
        |> Task.await_many(15_000)

      assert [{:ok, a}, {:ok, b}] = results
      assert a.reference == b.reference

      assert Repo.aggregate(
               from(u in PrivacyReauthUse, where: u.code_hash == ^reauth.code_hash),
               :count
             ) == 1

      assert Repo.get(Account, account.id) == nil
    end

    test "eight confirmations of one person at once open one request" do
      account = Fixtures.google_account()

      results =
        1..8
        |> Enum.map(fn _ ->
          Task.async(fn -> Requests.erase_from_profile(account, Fixtures.reauth(account)) end)
        end)
        |> Task.await_many(15_000)

      references = for {:ok, r} <- results, do: r.reference
      assert length(references) == 8
      assert [_one] = Enum.uniq(references)

      assert Repo.aggregate(
               from(r in PrivacyRequest,
                 where: r.account_hash == ^ErasedAccount.hash(account.id)
               ),
               :count
             ) == 1
    end

    test "two admins deciding the same review at once: one decision, one refusal" do
      teacher = Fixtures.google_account()
      Fixtures.attempt(Fixtures.assignment(teacher), Fixtures.google_account())
      {:ok, request} = Erasure.execute(restricted(teacher))

      results =
        for _ <- 1..2 do
          Task.async(fn ->
            Erasure.resolve_review(
              request,
              "third_party_attempts",
              "pseudonymize",
              "academic_record",
              nil
            )
          end)
        end
        |> Task.await_many(10_000)

      assert Enum.count(results, &match?({:ok, %{status: "executed"}}, &1)) == 1
      assert Enum.count(results, &(&1 == {:error, :not_in_review})) == 1
    end

    test "re-enabling the account waits for the restriction and is then refused" do
      account = Fixtures.google_account()
      request = Fixtures.verified_erasure(account)

      restriction = paused(:exclusive, account.id, fn -> Erasure.restrict(request) end)
      enable = Task.async(fn -> StabileoAuth.Admin.enable(account) end)
      assert waiting?(enable)

      assert {:ok, _} = resume(restriction)
      assert {:error, :erasure_in_progress} = Task.await(enable, 10_000)
      refute Repo.get!(Account, account.id).is_active
    end
  end
end
