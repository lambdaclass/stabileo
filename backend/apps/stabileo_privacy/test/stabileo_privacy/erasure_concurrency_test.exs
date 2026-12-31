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
  alias StabileoAuth.{Consents, Sessions}
  alias StabileoMarketing.Activity
  alias StabileoPrivacy.{Erasure, Fixtures, Requests}
  alias StabileoRepo.{Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountMilestone,
    AssignmentAttempt,
    BillingIssue,
    BillingSubscription,
    BillingTransaction,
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
        {^stage, ^account_id, parent, skip} when skip > 0 ->
          Process.put(:pause_at, {stage, account_id, parent, skip - 1})

        {^stage, ^account_id, parent, 0} ->
          Process.delete(:pause_at)
          send(parent, {:paused, self()})
          receive(do: (:resume -> :ok))

        _ ->
          :ok
      end
    end)

    :ok
  end

  # Runs `fun` in a task that stops right after taking `stage` on the account (`skip` times later
  # when given), and answers once it has.
  defp paused(stage, account_id, fun, skip \\ 0) do
    parent = self()

    task =
      Task.async(fn ->
        Process.put(:pause_at, {stage, account_id, parent, skip})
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

  describe "billing" do
    defp snapshot(account, billing) do
      {:ok, sub} =
        StabileoBilling.Paddle.Payload.subscription(%{
          "id" => billing.subscription.external_id,
          "status" => "active",
          "customer_id" => billing.customer,
          "custom_data" => %{"account_id" => account.id},
          "items" => [%{"price" => %{"id" => "pri_race"}, "quantity" => 1}],
          "updated_at" => DateTime.to_iso8601(DateTime.utc_now())
        })

      Repo.transaction(fn ->
        StabileoBilling.Fulfillment.apply_subscription("paddle", "test", sub)
      end)
    end

    defp billed do
      account = Fixtures.google_account()

      on_exit(fn ->
        for schema <- [BillingTransaction, BillingIssue], do: Repo.delete_all(schema)
        Repo.delete_all(from(j in Oban.Job, where: like(j.worker, "%CloseErased")))
      end)

      {account, Fixtures.billing(account)}
    end

    test "a notification holding the account's lock finishes first, and the erasure takes what it wrote" do
      {account, billing} = billed()
      request = restricted(account)
      writer = paused(:shared, account.id, fn -> snapshot(account, billing) end)
      erasing = Task.async(fn -> Erasure.execute(request) end)
      assert waiting?(erasing)
      assert {:ok, {:ok, _saved}} = resume(writer)
      assert {:ok, %{status: "executed"}} = Task.await(erasing)
      refute Repo.exists?(from(s in BillingSubscription, where: s.account_id == ^account.id))
    end

    test "a notification that waited for the erasure writes nothing back and ends the subscription" do
      {account, billing} = billed()
      request = restricted(account)
      # An execution takes the lock when it is ordered and again when it erases.
      erasing = paused(:exclusive, account.id, fn -> Erasure.execute(request) end, 1)
      writer = Task.async(fn -> snapshot(account, billing) end)
      assert waiting?(writer)
      assert {:ok, %{status: "executed"}} = resume(erasing)
      assert {:ok, {:ok, :erased}} = Task.await(writer)
      ended(account, billing)
    end

    test "a notification that enters between the order and the erasure is erased with the rest" do
      {account, billing} = billed()
      request = restricted(account)
      ordering = paused(:exclusive, account.id, fn -> Erasure.execute(request) end)
      writer = Task.async(fn -> snapshot(account, billing) end)
      assert waiting?(writer)
      assert {:ok, %{status: "executed"}} = resume(ordering)
      assert {:ok, {:ok, _}} = Task.await(writer)
      ended(account, billing)
    end

    defp ended(account, billing) do
      refute Repo.exists?(
               from(s in BillingSubscription,
                 where: s.external_id == ^billing.subscription.external_id
               )
             )

      assert StabileoBilling.Workers.CloseErased.pending?(ErasedAccount.hash(account.id))
    end
  end

  describe "credits set aside for an AI operation" do
    alias StabileoAi.Ledger
    alias StabileoBilling.{SandboxAi, Spend}

    alias StabileoRepo.Schemas.{
      AiBalance,
      AiCreditHold,
      AiCreditHoldEvent,
      AiCreditLot,
      AiLedgerEntry
    }

    @held [AiBalance, AiCreditHold, AiCreditHoldEvent, AiCreditLot, AiLedgerEntry]

    # A step locks the account when it settles what is due and again when it charges.
    @charging 2

    defp holding(account) do
      {:ok, _} =
        Repo.transaction(fn ->
          {:ok, _, _} =
            Ledger.post(Ledger.lock(account.id, "test"), "purchase", 5_000_000, %{
              source: "test",
              external_id: "grant-" <> account.id,
              lot: %{origin: "purchase"}
            })
        end)

      {:ok, quote} = Spend.estimate(account, %{"operation" => "chat"})

      {:ok, hold} =
        Spend.reserve(account, %{
          "quote_id" => quote.quote_id,
          "idempotency_key" => "intent-" <> account.id,
          "confirm" => quote.quote_id
        })

      hold
    end

    defp step(account, hold) do
      SandboxAi.step(
        account,
        %{hold_id: hold.id, step_key: "step-" <> account.id, operation: "chat"},
        %{
          "model" => hold.model,
          "messages" => [%{"role" => "user", "content" => "una pregunta"}],
          "max_completion_tokens" => 512
        }
      )
    end

    defp rows(account),
      do: for(s <- @held, do: Repo.aggregate(where(s, account_id: ^account.id), :count))

    test "a step already charging finishes and is charged once; the erasure then takes everything, and only that account's" do
      [account, other] = for _ <- 1..2, do: Fixtures.google_account()
      [hold, _others] = for a <- [account, other], do: holding(a)
      others = rows(other)
      request = Fixtures.verified_erasure(account)

      running = paused(:shared, account.id, fn -> step(account, hold) end, @charging)
      restriction = Task.async(fn -> Erasure.restrict(request) end)
      assert waiting?(restriction)

      assert {:ok, %{charged_micros: charged, replayed: false}} = resume(running)
      assert charged > 0
      assert {:ok, restricted} = Task.await(restriction, 10_000)

      usage =
        Repo.all(
          from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "usage")
        )

      assert Enum.map(usage, & &1.amount_micros) == [-charged]

      assert {:ok, %{status: "executed"}} = Erasure.execute(restricted)
      assert rows(account) == [0, 0, 0, 0, 0]
      assert rows(other) == others
    end

    test "a step that waited for the restriction is refused and charges nothing; one after the erasure too" do
      account = Fixtures.google_account()
      hold = holding(account)
      balance = Repo.get_by!(AiBalance, account_id: account.id, mode: "test").balance_micros
      request = Fixtures.verified_erasure(account)

      restriction = paused(:exclusive, account.id, fn -> Erasure.restrict(request) end)
      late = Task.async(fn -> step(account, hold) end)
      assert waiting?(late)

      assert {:ok, restricted} = resume(restriction)
      assert {:error, :account_unavailable} = Task.await(late, 10_000)

      assert Repo.get_by!(AiBalance, account_id: account.id, mode: "test").balance_micros ==
               balance

      assert Repo.reload!(hold).consumed_micros == 0

      assert {:ok, %{status: "executed"}} = Erasure.execute(restricted)
      assert {:error, :account_unavailable} = step(account, hold)
      assert rows(account) == [0, 0, 0, 0, 0]
    end
  end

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

  describe "activity" do
    setup do
      account = Fixtures.google_account()
      {:ok, _} = Consents.record(account, "usage_analytics", true)
      on_exit(fn -> Repo.delete_all(Oban.Job) end)
      %{account: account}
    end

    defp report(account), do: Activity.record(account, ["first_export"], %{}, "/app", %{})

    defp kept(schema, id),
      do: Repo.aggregate(from(r in schema, where: r.account_id == ^id), :count)

    test "a report that arrives while consent is being withdrawn records nothing", %{
      account: account
    } do
      parent = self()

      withdrawal =
        Task.async(fn ->
          Repo.transaction(fn ->
            {:ok, _} = Consents.record(account, "usage_analytics", false)
            send(parent, {:withdrawn, self()})
            receive(do: (:commit -> :ok))
          end)
        end)

      assert_receive {:withdrawn, pid}, 5_000
      late = Task.async(fn -> report(account) end)
      assert waiting?(late)
      send(pid, :commit)
      assert {:ok, :ok} = Task.await(withdrawal)
      assert {:ok, []} = Task.await(late)
      assert {kept(AccountMilestone, account.id), kept(AccountActiveDay, account.id)} == {0, 0}
    end

    test "a report holding the lock makes the withdrawal wait, and the next one records nothing",
         %{account: account} do
      report = paused(:shared, account.id, fn -> report(account) end)
      withdrawal = Task.async(fn -> Consents.record(account, "usage_analytics", false) end)
      assert waiting?(withdrawal)
      assert {:ok, ["first_export"]} = resume(report)
      assert {:ok, %{granted: false}} = Task.await(withdrawal)

      assert {:ok, []} = Activity.record(account, ["first_tutorial"], %{}, "/app", %{})
      assert kept(AccountMilestone, account.id) == 1
    end

    test "a report with an account read before its restriction records nothing", %{
      account: account
    } do
      restriction =
        paused(:exclusive, account.id, fn ->
          Erasure.restrict(Fixtures.verified_erasure(account))
        end)

      late = Task.async(fn -> report(account) end)
      assert waiting?(late)
      assert {:ok, _} = resume(restriction)
      assert {:ok, []} = Task.await(late)
      assert {kept(AccountMilestone, account.id), kept(AccountActiveDay, account.id)} == {0, 0}
    end
  end

  describe "conversion jobs" do
    setup do
      on_exit(fn ->
        Application.delete_env(:stabileo_privacy, :conversion_jobs_hook)
        Repo.delete_all(Oban.Job)
      end)
    end

    # The first erasure to lock the jobs stops there until told to go on.
    defp pause_first_lock do
      parent = self()
      first = :atomics.new(1, [])

      Application.put_env(:stabileo_privacy, :conversion_jobs_hook, fn :locked, _jobs ->
        if :atomics.add_get(first, 1, 1) == 1 do
          send(parent, {:locked, self()})
          receive(do: (:resume -> :ok))
        end
      end)
    end

    test "two people of one batch erased at once both leave it, and the third stays" do
      [a, b, c] = for _ <- 1..3, do: Fixtures.google_account()
      others = for p <- [b, c], do: Fixtures.event(Fixtures.meta_job(p, "cancelled"))
      job = Fixtures.meta_job(a, "available", others)
      [ra, rb] = [restricted(a), restricted(b)]

      pause_first_lock()
      first = Task.async(fn -> Erasure.execute(ra) end)
      assert_receive {:locked, pid}, 5_000
      second = Task.async(fn -> Erasure.execute(rb) end)
      assert Task.yield(second, 300) == nil
      send(pid, :resume)

      assert {:ok, %{status: "executed"}} = Task.await(first)
      assert {:ok, %{status: "executed"}} = Task.await(second)
      assert %{state: "available", args: %{"events" => [left]}} = Repo.get!(Oban.Job, job.id)
      assert left == List.last(others)
    end

    test "a worker cannot take a job while the erasure rewrites it, and then takes what is left" do
      [a, b] = for _ <- 1..2, do: Fixtures.google_account()
      other = Fixtures.event(Fixtures.meta_job(b, "cancelled"))
      job = Fixtures.meta_job(a, "available", [other])
      request = restricted(a)

      take =
        from(j in Oban.Job,
          where: j.id == ^job.id and j.state == "available",
          lock: "FOR UPDATE SKIP LOCKED"
        )

      pause_first_lock()
      erasure = Task.async(fn -> Erasure.execute(request) end)
      assert_receive {:locked, pid}, 5_000
      assert Repo.all(take) == []
      send(pid, :resume)
      assert {:ok, %{status: "executed"}} = Task.await(erasure)
      assert [%{args: %{"events" => [^other]}}] = Repo.all(take)
    end
  end
end
