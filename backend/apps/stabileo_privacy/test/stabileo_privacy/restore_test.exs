defmodule StabileoPrivacy.RestoreTest do
  @moduledoc """
  Whole databases copied before the erasures and restored after them: the register outside is the
  only memory of what was erased.
  """

  use ExUnit.Case, async: false

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoPrivacy.{
    ConversionJobs,
    Drill,
    Erasure,
    Fixtures,
    Gate,
    Ledger,
    MemoryStore,
    Register,
    Release,
    RequestJSON,
    Restore,
    Tasks
  }

  alias StabileoRepo.{Hold, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AdminAction,
    AiBalance,
    AiLedgerEntry,
    AiPayment,
    AiRequest,
    AssignmentAttempt,
    BillingCustomer,
    BillingSubscription,
    BillingTransaction,
    Feedback,
    PrivacyRequest,
    Project
  }

  @moduletag timeout: 300_000

  setup do
    ctx = Drill.start()
    on_exit(&Hold.reset/0)
    Drill.register()
    ctx
  end

  defp restrict(account) do
    {:ok, request} = account |> Fixtures.verified_erasure() |> Erasure.restrict()
    request
  end

  defp run_erasure(account) do
    {:ok, request} = account |> restrict() |> Erasure.execute()
    request
  end

  defp gate do
    {result, _log} = with_log(fn -> Gate.run() end)
    {result, Hold.open?()}
  end

  defp request(reference), do: Repo.get_by!(PrivacyRequest, reference: reference)

  # What a crash between the COMMIT and its publication leaves: the intent is outside, what was
  # done is not.
  defp cut_after_commit(fun) do
    done = length(Ledger.rows()) + 1
    MemoryStore.fail(:put, {:unreachable, :killed}, match: String.pad_leading("#{done}", 12, "0"))
    {result, log} = with_log(fun)
    assert log =~ "not up to date"
    MemoryStore.up()
    result
  end

  defp reopen, do: Register.reopen(~U[2000-01-01 00:00:00Z])

  test "a restored copy keeps the AI purchases someone decided to keep and loses the ones erased",
       ctx do
    [keeps, erases] =
      for _ <- 1..2 do
        %{account: account} = Fixtures.populated()
        Fixtures.ai_payment(account, "paid")
        account
      end

    Drill.backup(ctx)

    for {account, decision, basis} <- [
          {keeps, "keep", "legal_obligation"},
          {erases, "erase", "other"}
        ],
        do:
          {:ok, _} =
            account |> run_erasure() |> Erasure.resolve_review("ai_purchases", decision, basis)

    Drill.restore(ctx)
    assert Repo.aggregate(AiRequest, :count) == 2
    assert {:ok, %{replayed: 2, uncertain: []}} = Restore.reconcile()

    assert Repo.get(Account, erases.id) == nil
    assert Repo.get!(Account, keeps.id).email =~ "@erased.invalid"
    assert [%{account_id: kept_by, status: "paid"}] = Repo.all(AiPayment)
    assert kept_by == keeps.id
    assert Repo.aggregate(AiRequest, :count) == 0
    assert Repo.aggregate(AiBalance, :count) == 0
  end

  test "a restored copy does not bring back an erased person's plan: it is ended again, and nobody else's is touched",
       ctx do
    %{account: gone} = Fixtures.populated()
    stays = Fixtures.google_account()
    hers = Fixtures.billing(gone)
    his = Fixtures.billing(stays)

    ending = fn ->
      from(j in Oban.Job, where: like(j.worker, "%CloseErased"), select: j.args["external_id"])
      |> Repo.all()
      |> Enum.sort()
    end

    Drill.backup(ctx)
    run_erasure(gone)
    ended = ending.()
    assert hers.subscription.external_id in ended

    Drill.restore(ctx)
    assert Repo.get(Account, gone.id)
    assert Repo.get!(BillingSubscription, hers.subscription.id).account_id == gone.id
    assert ending.() == []
    assert gate() == {{:held, :restore_needed}, false}

    assert {:ok, %{replayed: 1, uncertain: []}} = Restore.reconcile()
    assert ending.() == ended
    assert Repo.get(Account, gone.id) == nil
    assert Repo.get(BillingSubscription, hers.subscription.id) == nil
    kept = Repo.get!(BillingTransaction, hers.transaction.id)
    assert {kept.account_id, kept.total} == {nil, 2_000}

    for schema <- [AiBalance, AiLedgerEntry, BillingCustomer],
        do: refute(Repo.exists?(from(r in schema, where: r.account_id == ^gone.id)))

    assert Repo.get!(BillingSubscription, his.subscription.id).account_id == stays.id
    assert Repo.get!(BillingTransaction, his.transaction.id).account_id == stays.id
    assert Repo.exists?(from(e in AiLedgerEntry, where: e.account_id == ^stays.id))

    assert {:ok, %{replayed: 0}} = Restore.reconcile()
    assert ending.() == ended
  end

  test "a backup from before two erasures is cleaned from the ledger alone before the service may open",
       ctx do
    %{account: person, projects: projects, feedback: feedback} = Fixtures.populated()

    [hers, not_hers] =
      for m <- ["anon", "someone else"],
          do: Repo.insert!(%Feedback{kind: "bug", message: m, contact_email: person.email})

    job = Fixtures.meta_job(person, "available")
    flying = Fixtures.tiktok_job(person, "executing")
    admin = StabileoRepo.Factory.insert(:admin)

    audit =
      Fixtures.audit(admin, "account.disable", "account", person.id, %{"email" => person.email})

    teacher = Fixtures.google_account()
    attempt = Fixtures.attempt(Fixtures.assignment(teacher), Fixtures.google_account())
    teacher_project = Fixtures.project(teacher, "Losa")

    Drill.backup(ctx)

    first = run_erasure(person)
    assert first.status == "needs_review"

    {:ok, _} =
      Erasure.resolve_review(
        first,
        "feedback_same_email",
        "erase",
        "same_person_confirmed",
        nil,
        [hers.id]
      )

    second = run_erasure(teacher)

    {:ok, _} =
      Erasure.resolve_review(second, "third_party_attempts", "pseudonymize", "academic_record")

    original = request(first.reference)
    systems = first.id |> Tasks.list() |> Enum.map(& &1.system) |> Enum.sort()
    assert Repo.get(Account, person.id) == nil
    assert :ok = Register.compare()

    Drill.restore(ctx)

    assert Repo.get(Account, person.id)
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert {:restore_needed, [_ | _]} = Register.compare()
    assert {:ok, %{requests: planned}} = Restore.plan()
    assert Enum.map(planned, & &1["reference"]) == [first.reference, second.reference]
    assert Enum.map(planned, & &1["outcome"]) == ["deleted", "pseudonymized"]
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert gate() == {{:held, :restore_needed}, false}

    assert {:ok, %{replayed: 2, uncertain: []}} = Restore.reconcile()

    assert Repo.get(Account, person.id) == nil
    for p <- projects, do: assert(Repo.get(Project, p.id) == nil)
    assert Repo.get(Feedback, feedback.id) == nil
    assert Repo.get(Feedback, hers.id) == nil
    assert Repo.get(Feedback, not_hers.id)
    assert %{state: "cancelled", args: %{"redacted" => "privacy"}} = Repo.get!(Oban.Job, job.id)
    assert Repo.get!(AdminAction, audit.id).target_id == nil

    kept = Repo.get!(Account, teacher.id)
    assert kept.email == "erased-#{String.downcase(second.reference)}@erased.invalid"
    assert kept.google_subject == nil
    assert Repo.get(AssignmentAttempt, attempt.id)
    assert Repo.get(Project, teacher_project.id) == nil

    restored = request(first.reference)
    assert restored.status == "executed"
    assert restored.results["restored_from_ledger"]
    assert restored.results["review"]["feedback_same_email"]["decision"] == "erase"

    for field <- [:received_at, :due_at, :restricted_at, :executed_at, :account_hash],
        do: assert({field, Map.get(restored, field)} == {field, Map.get(original, field)})

    tasks = Tasks.list(restored.id)
    assert tasks |> Enum.map(& &1.system) |> Enum.sort() == systems
    assert Enum.find(tasks, &(&1.system == "feedback_same_email")).status == "done"

    assert [%{"id" => id}] =
             Enum.find(tasks, &(&1.system == "conversions_in_flight")).details["jobs"]

    assert id == flying.id

    assert gate() == {{:held, :restored_copy}, false}
    assert :ok = reopen()
    assert gate() == {:open, true}
    assert {:ok, %{replayed: 0, reopen: false}} = Restore.reconcile()
    assert length(Tasks.list(restored.id)) == length(tasks)
    Drill.close()
  end

  test "a restriction, and an erasure waiting for decisions, come back as such, linked and able to go on",
       ctx do
    restricted = Fixtures.google_account()
    %{account: reviewed} = Fixtures.populated()

    comment =
      Repo.insert!(%Feedback{kind: "bug", message: "anon", contact_email: reviewed.email})

    form = Fixtures.research_form(reviewed.email)
    Drill.backup(ctx)

    first = restrict(restricted)
    second = run_erasure(reviewed)

    {:ok, _} =
      Erasure.resolve_review(second, "research_form_same_email", "keep", "different_person")

    Drill.restore(ctx)
    assert {:ok, %{replayed: 2}} = Restore.reconcile()
    assert :ok = reopen()

    assert %{status: "restricted", account_id: id} = request(first.reference)
    assert id == restricted.id
    assert %{is_active: false, restricted_at: %DateTime{}} = Repo.get!(Account, id)
    assert {:ok, %{status: "executed"}} = Erasure.execute(request(first.reference))
    assert Repo.get(Account, restricted.id) == nil

    waiting = request(second.reference)
    assert waiting.status == "needs_review"
    assert waiting.account_id == reviewed.id
    assert waiting.review_due_at == second.review_due_at
    assert Enum.sort(waiting.review_reasons) == ~w(feedback_same_email research_form_same_email)
    assert Map.keys(waiting.results["review"]) == ["research_form_same_email"]
    refute Repo.get!(Account, reviewed.id).is_active

    assert {:ok, %{status: "executed"}} =
             Erasure.resolve_review(
               waiting,
               "feedback_same_email",
               "erase",
               "same_person_confirmed",
               nil,
               [comment.id]
             )

    assert Repo.get(Account, reviewed.id) == nil
    assert Repo.get(StabileoRepo.Schemas.AutoresearchSubmission, form.id)
    assert :ok = Register.compare()
    Drill.close()
  end

  test "an account a restored copy never had is absent, not unknown, and its decided rows still go",
       ctx do
    comment_email = Fixtures.email()
    comment = Repo.insert!(%Feedback{kind: "bug", message: "a", contact_email: comment_email})
    Drill.backup(ctx)

    account = Fixtures.google_account(email: comment_email)
    done = run_erasure(account)

    {:ok, _} =
      Erasure.resolve_review(
        done,
        "feedback_same_email",
        "erase",
        "same_person_confirmed",
        nil,
        [comment.id]
      )

    Drill.restore(ctx)
    assert Repo.get(Feedback, comment.id)
    assert {:ok, %{replayed: 1}} = Restore.reconcile()
    assert Repo.get(Feedback, comment.id) == nil

    restored = request(done.reference)
    assert restored.status == "executed"
    refute restored.results["profile"]["action"] == "not_found"
    assert Tasks.list(restored.id) != []
    Drill.close()
  end

  test "what was done and not published is published by the same database, and only held by a copy from before it",
       ctx do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    started = restrict(account)
    Drill.backup(ctx)

    {:ok, done} = cut_after_commit(fn -> Erasure.execute(started) end)
    assert done.status == "executed"
    assert Ledger.coverage(done) == "unconfirmed"
    refute RequestJSON.receipt(done).confirmed
    assert gate() == {:open, true}
    outside = MemoryStore.objects()

    assert :ok = Register.sync()
    assert Ledger.coverage(done) == "recorded"
    assert RequestJSON.receipt(done).confirmed

    MemoryStore.replace(outside)
    Drill.restore_elsewhere(ctx)
    assert {:ok, %{replayed: 0, uncertain: [reference], reopen: true}} = Restore.reconcile()
    assert reference == started.reference
    assert Repo.get(Project, project.id)
    assert %{status: "restricted"} = request(reference)
    assert :ok = reopen()
    assert {:ok, %{status: "executed"}} = Erasure.execute(request(reference))
    assert Ledger.uncertain() == []
    assert :ok = Register.compare()
    Drill.close()
  end

  test "an unconfirmed intent over a copy without the request restricts the account and erases nothing",
       ctx do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    Drill.backup(ctx)
    started = restrict(account)
    {:ok, done} = cut_after_commit(fn -> Erasure.execute(started) end)
    Drill.restore_elsewhere(ctx)

    assert {:ok, %{replayed: 1, uncertain: [reference]}} = Restore.reconcile()
    assert reference == done.reference
    assert Repo.get(Project, project.id)
    assert %{is_active: false, restricted_at: %DateTime{}} = Repo.get!(Account, account.id)
    held = request(reference)
    assert held.status == "restricted"
    assert Ledger.uncertain() == [reference]
    assert {:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile()
    assert :ok = reopen()

    assert {:ok, %{status: "executed"}} = Erasure.execute(held)
    assert Ledger.uncertain() == []
    Drill.close()
  end

  test "an unconfirmed erasure over a confirmed restriction stays uncertain, by reference, until someone finishes it",
       ctx do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    %{reference: reference} = started = restrict(account)
    assert Ledger.coverage(started) == "recorded"
    Drill.backup(ctx)

    {:ok, _} = cut_after_commit(fn -> Erasure.execute(started) end)
    Drill.restore_elsewhere(ctx)

    for _ <- 1..2,
        do: assert({:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile())

    assert Repo.get(Project, project.id)
    assert %{is_active: false} = Repo.get!(Account, account.id)
    assert RequestJSON.admin(request(reference)).uncertain
    refute RequestJSON.admin(request(reference)).ordered
    assert Erasure.waiting() == []
    assert :ok = reopen()
    assert gate() == {:open, true}

    assert {:ok, %{status: "executed"}} = Erasure.execute(request(reference))
    assert {:ok, %{replayed: 0, uncertain: []}} = Restore.reconcile()
    refute RequestJSON.admin(request(reference)).uncertain
    Drill.close()
  end

  test "an unconfirmed decision of a partial review is uncertain until that review is decided, whichever way",
       ctx do
    %{account: person} = Fixtures.populated()
    comment = Repo.insert!(%Feedback{kind: "bug", message: "a", contact_email: person.email})
    form = Fixtures.research_form(person.email)
    teacher = Fixtures.google_account()
    Fixtures.attempt(Fixtures.assignment(teacher), person)
    %{reference: reference} = waiting = run_erasure(person)
    assert length(waiting.review_reasons) == 3

    {:ok, waiting} =
      Erasure.resolve_review(waiting, "research_form_same_email", "keep", "different_person")

    Drill.backup(ctx)

    {:ok, _} =
      cut_after_commit(fn ->
        Erasure.resolve_review(
          waiting,
          "feedback_same_email",
          "erase",
          "same_person_confirmed",
          nil,
          [comment.id]
        )
      end)

    Drill.restore_elsewhere(ctx)

    for _ <- 1..2,
        do: assert({:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile())

    assert Repo.get(Feedback, comment.id)
    assert Map.keys(request(reference).results["review"]) == ["research_form_same_email"]
    assert :ok = reopen()

    {:ok, _} =
      Erasure.resolve_review(
        request(reference),
        "feedback_same_email",
        "keep",
        "different_person"
      )

    assert {:ok, %{uncertain: []}} = Restore.reconcile()
    assert Repo.get(Feedback, comment.id)
    assert Repo.get(StabileoRepo.Schemas.AutoresearchSubmission, form.id)
    refute Repo.get!(Account, person.id).is_active
    Drill.close()
  end

  test "a rollback to a release without all this is refused once anything depends on it" do
    assert Release.in_use() == []
    account = Fixtures.google_account()
    Fixtures.verified_erasure(account)
    assert Release.in_use() == ["privacy requests exist"]

    run_erasure(Fixtures.google_account())
    found = Release.in_use()
    assert "the ledger has erasures" in found
    assert "erased accounts are remembered" in found
    Drill.close()
  end

  test "sends decided in a review are followed after a restore too", ctx do
    first = Fixtures.google_account(email: "reused@example.invalid")
    job = Fixtures.meta_job(first, "available")
    Repo.delete!(first)
    second = Fixtures.google_account(email: "reused@example.invalid")
    Drill.backup(ctx)
    waiting = run_erasure(second)
    item = "#{job.id}:#{ConversionJobs.digest(Fixtures.event(job))}"

    {:ok, _} =
      Erasure.resolve_review(
        waiting,
        "conversion_identity_conflict",
        "scrub",
        "same_person_confirmed",
        nil,
        [item]
      )

    Drill.restore(ctx)
    Fixtures.set_job(job, state: "executing")
    assert {:ok, %{replayed: 1}} = Restore.reconcile()

    task =
      Repo.one!(
        from(t in StabileoRepo.Schemas.PrivacyRequestTask,
          where: t.system == "conversions_in_flight"
        )
      )

    assert [%{"id" => id, "platform" => "meta"}] = task.details["jobs"]
    assert id == job.id
    Drill.close()
  end
end
