defmodule StabileoPrivacy.RestoreTest do
  @moduledoc """
  Whole databases copied before the erasures and restored after them: the ledger outside is the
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
    :ok = Ledger.init()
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
    assert :ok = Ledger.check()

    Drill.restore(ctx)

    assert Repo.get(Account, person.id)
    assert Repo.aggregate(PrivacyRequest, :count) == 0
    assert {:restore_needed, pending} = Ledger.check()
    assert Enum.map(pending, & &1["reference"]) == [first.reference, second.reference]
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

    assert gate() == {:open, true}
    assert {:ok, %{replayed: 0}} = Restore.reconcile()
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
    assert :ok = Ledger.check()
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

  test "an intent whose commit nobody confirmed is finished if the database has it, and only held if not",
       ctx do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    started = restrict(account)
    Drill.backup(ctx)

    {:ok, _} = Erasure.execute(started)
    drop_last_line()
    assert {:ok, entries} = Ledger.read()
    assert List.last(entries)["phase"] == "intent"

    assert :ok = Ledger.check()
    assert {:ok, entries} = Ledger.read()
    assert List.last(entries)["phase"] == "done"

    drop_last_line()
    Drill.restore(ctx)
    assert :ok = Ledger.check()
    assert Repo.get(Project, project.id)
    assert %{status: "restricted"} = request(started.reference)
    assert {:ok, %{status: "executed"}} = Erasure.execute(request(started.reference))
    assert :ok = Ledger.check()
    Drill.close()
  end

  test "an unconfirmed intent over a copy without the request restricts the account and erases nothing",
       ctx do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    Drill.backup(ctx)
    done = run_erasure(account)
    drop_last_line()
    Drill.restore(ctx)

    assert {:ok, %{replayed: 1, uncertain: [reference]}} = Restore.reconcile()
    assert reference == done.reference
    assert Repo.get(Project, project.id)
    assert %{is_active: false, restricted_at: %DateTime{}} = Repo.get!(Account, account.id)
    held = request(reference)
    assert held.status == "restricted"
    assert Ledger.uncertain() == [reference]
    assert :ok = Ledger.check()
    assert {:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile()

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

    {:ok, _} = Erasure.execute(started)
    drop_last_line()
    Drill.restore(ctx)

    for _ <- 1..2,
        do: assert({:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile())

    assert Repo.get(Project, project.id)
    assert %{is_active: false} = Repo.get!(Account, account.id)
    assert RequestJSON.admin(request(reference)).uncertain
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
      Erasure.resolve_review(
        waiting,
        "feedback_same_email",
        "erase",
        "same_person_confirmed",
        nil,
        [comment.id]
      )

    drop_last_line()
    Drill.restore(ctx)

    for _ <- 1..2,
        do: assert({:ok, %{replayed: 0, uncertain: [^reference]}} = Restore.reconcile())

    assert Repo.get(Feedback, comment.id)
    assert Map.keys(request(reference).results["review"]) == ["research_form_same_email"]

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

  test "after a long silence the node waits for the external copy, and only a head this ledger contains opens it" do
    done = run_erasure(Fixtures.google_account())
    assert gate() == {:open, true}
    "ledger line " <> head = Ledger.head_line()
    current = File.read!(Drill.path())
    witness(DateTime.add(DateTime.utc_now(), -Ledger.max_silence() - 60))

    Hold.reset()
    for _ <- 1..2, do: assert(gate() == {{:held, :external_check_needed}, false})
    assert {:ok, _} = Restore.reconcile()
    :ok = Ledger.beat()
    assert gate() == {{:held, :external_check_needed}, false}

    [seq, mac] = String.split(head)
    ahead = "#{String.to_integer(seq) + 1} #{mac}"
    assert {:error, :external_copy_ahead} = Ledger.verify_external(ahead)
    other = "#{seq} #{String.duplicate("0", 16)}"
    assert {:error, :ledger_diverged} = Ledger.verify_external(other)
    assert {:error, :invalid_head} = Ledger.verify_external("yes")
    assert gate() == {{:held, :external_check_needed}, false}

    assert :ok = Ledger.verify_external(head)
    assert gate() == {:open, true}
    assert File.read!(Drill.path()) == current
    assert Ledger.coverage(done) == "recorded"
    Drill.close()
  end

  test "a ledger nothing was ever written to opens after any silence, as the first deploy needs" do
    witness(DateTime.add(DateTime.utc_now(), -30 * 86_400))
    assert gate() == {:open, true}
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

  test "an erasure without a durable intent does not happen; a restriction does, and is remembered later" do
    account = Fixtures.google_account()
    project = Fixtures.project(account, "Puente")
    File.chmod!(Drill.path(), 0o400)

    {started, log} = with_log(fn -> restrict(account) end)
    assert log =~ "not confirmed"
    refute Repo.get!(Account, account.id).is_active
    assert Ledger.coverage(started) == "missing"

    assert {:error, {:ledger_unavailable, {:ledger_unwritable, _}}} = Erasure.execute(started)
    assert Repo.get(Project, project.id)
    assert request(started.reference).status == "restricted"
    assert gate() == {{:held, :ledger_unwritable}, false}

    File.chmod!(Drill.path(), 0o600)
    assert gate() == {:open, true}
    assert Ledger.coverage(started) == "recorded"
    assert {:ok, %{status: "executed"}} = Erasure.execute(started)
    Drill.close()
  end

  test "a ledger lost, tampered, old, cut, replaced, unmounted or read-only holds the node" do
    old = File.read!(Drill.path())
    head = File.read!(Drill.witness())
    run_erasure(Fixtures.google_account())
    whole = File.read!(Drill.path())
    current = File.read!(Drill.witness())
    assert gate() == {:open, true}

    held = fn reason ->
      Hold.reset()
      assert gate() == {{:held, reason}, false}
      File.write!(Drill.path(), whole)
      File.write!(Drill.witness(), current)
      Hold.reset()
      assert gate() == {:open, true}
    end

    File.rm!(Drill.path())
    held.(:ledger_missing)

    File.write!(Drill.path(), String.replace(whole, "final", "finak"))
    held.(:ledger_tampered)

    File.write!(Drill.path(), old)
    held.(:ledger_stale)

    # Old and its witness with it: only the database gives it away.
    File.write!(Drill.path(), old)
    File.write!(Drill.witness(), head)
    held.(:ledger_stale)

    File.rm!(Drill.witness())
    held.(:witness_missing)

    File.rm!(Drill.path())
    File.rm!(Drill.witness())
    assert {:error, :erasures_recorded} = Ledger.init()
    refute File.exists?(Drill.path())
    held.(:ledger_missing)

    # The volume is gone and what is left is the empty mount point.
    mounted = Drill.path()
    Drill.put(path: Path.join(System.tmp_dir!(), "privacy-no-such-mount/erasures.log"))
    assert gate() == {{:held, :ledger_missing}, false}
    refute File.exists?(Path.dirname(Drill.path()))
    Drill.put(path: mounted)

    File.chmod!(Path.dirname(Drill.witness()), 0o500)
    assert gate() == {{:held, :witness_unwritable}, false}
    File.chmod!(Path.dirname(Drill.witness()), 0o700)
    assert gate() == {:open, true}
    Drill.close()
  end

  test "a line cut by a crash is dropped; the key can be rotated and the old one retired" do
    first = run_erasure(Fixtures.google_account())
    File.write!(Drill.path(), ~s({"type":"erasure","seq":9), [:append])
    assert gate() == {:open, true}

    old = Drill.config()[:key]
    Drill.put(key: "another-privacy-ledger-key-of-32-bytes-min")
    assert gate() == {{:held, :ledger_tampered}, false}
    Drill.put(previous_keys: [old])
    assert gate() == {:open, true}
    second = run_erasure(Fixtures.google_account())
    assert :ok = Ledger.resign()
    Drill.put(previous_keys: [])
    assert gate() == {:open, true}
    assert {:ok, entries} = Ledger.read()

    assert Enum.map(Ledger.latest(entries), & &1["reference"]) ==
             [first.reference, second.reference]

    Drill.close()
  end

  test "starting over after a total loss is explicit, keeps what is left and what the database knows" do
    done = run_erasure(Fixtures.google_account())
    File.rm!(Drill.witness())
    assert {:error, :ledger_exists} = Ledger.init()
    assert :ok = Ledger.init(accept_loss: true)
    assert [_] = Path.wildcard(Drill.path() <> ".*")
    assert gate() == {:open, true}
    assert Ledger.coverage(done) == "recorded"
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

  defp witness(at) do
    [json, _mac] = Drill.witness() |> File.read!() |> String.trim() |> String.split("\t")
    seen = at |> DateTime.truncate(:second) |> DateTime.to_iso8601()
    write_witness(Map.put(Jason.decode!(json), "at", seen))
  end

  # What a crash between the COMMIT and its confirmation leaves.
  defp drop_last_line do
    lines = Drill.path() |> File.read!() |> String.split("\n", trim: true)
    kept = Enum.drop(lines, -1)
    File.write!(Drill.path(), Enum.map(kept, &(&1 <> "\n")))
    [json, mac] = kept |> List.last() |> String.split("\t")

    write_witness(%{"type" => "witness", "seq" => Jason.decode!(json)["seq"], "mac" => mac})
  end

  defp write_witness(entry) do
    witness = Jason.encode!(entry)

    signature =
      :crypto.mac(:hmac, :sha256, Drill.config()[:key], witness) |> Base.encode16(case: :lower)

    File.write!(Drill.witness(), witness <> "\t" <> signature <> "\n")
  end
end
