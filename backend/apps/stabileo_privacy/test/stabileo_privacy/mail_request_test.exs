defmodule StabileoPrivacy.MailRequestTest do
  @moduledoc """
  A made-up request that arrived by mail, went to spam and is older than the release that can
  answer it, from its registration to its closure and to a restored backup; and the same person,
  had they asked from the profile. Whole databases, with commits.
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
    Impact,
    Ledger,
    MemoryStore,
    Register,
    RequestJSON,
    Requests,
    Restore,
    Tasks
  }

  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    AiPayment,
    AssignmentAttempt,
    Consent,
    Feedback,
    PrivacyRequest,
    Project,
    Session
  }

  @moduletag timeout: 300_000

  setup do
    ctx = Drill.start()
    Drill.register()

    %{account: person, projects: [project | _]} = Fixtures.populated()
    student = Fixtures.google_account()
    exam = Fixtures.assignment(person)
    Fixtures.attempt(exam, student)
    Fixtures.ai_payment(person, "paid")
    stranger = Fixtures.other_meta_event()

    waiting = %{
      meta: Fixtures.meta_job(person, "available", [stranger]),
      tiktok: Fixtures.tiktok_job(person, "scheduled"),
      sent: Fixtures.x_job(person, "completed")
    }

    Map.merge(ctx, %{
      person: person,
      project: project,
      student: student,
      exam: exam,
      jobs: waiting,
      stranger: stranger,
      operator: StabileoRepo.Factory.insert(:admin)
    })
  end

  defp quiet(fun), do: fun |> with_log() |> elem(0)
  defp job(%{id: id}), do: Repo.get!(Oban.Job, id)
  defp reload(request), do: Repo.get!(PrivacyRequest, request.id)

  defp nothing_left_but_what_was_decided(ctx) do
    account = Repo.get!(Account, ctx.person.id)
    refute account.is_active
    assert {account.google_subject, account.signup_ip, account.company} == {nil, nil, nil}
    refute inspect(account) =~ ctx.person.email

    for schema <- [Project, Session, Feedback, Consent],
        do: refute(Repo.exists?(from(r in schema, where: r.account_id == ^ctx.person.id)))

    # The exam of another person and the purchase the operator decided to keep.
    assert Repo.get_by!(AssignmentAttempt, account_id: ctx.student.id).answers == %{"a" => 1}

    assert Repo.exists?(
             from(p in AiPayment, where: p.account_id == ^ctx.person.id and p.status == "paid")
           )

    ids = ConversionJobs.identifiers(ctx.person.id, ctx.person.email)

    left =
      from(j in Oban.Job, where: j.state in ["available", "scheduled", "retryable"]) |> Repo.all()

    refute inspect(Enum.map(left, & &1.args)) =~ ids.email
    refute inspect(Enum.map(left, & &1.args)) =~ ids.account
  end

  test "is answered with its own dates, step by step, and a backup from before it does not undo it",
       ctx do
    first_mail = DateTime.add(Fixtures.now(), -9 * 86_400)

    {:ok, request} =
      Requests.register(%{
        "kind" => "erasure",
        "channel" => "email",
        "received_at" => DateTime.to_iso8601(first_mail),
        "contact_email" => ctx.person.email,
        "account_email" => ctx.person.email,
        "locale" => "it",
        "notes" => "Found in spam. Also objects to advertising and to any disclosure"
      })

    assert request.received_at == first_mail
    assert DateTime.compare(request.due_at, DateTime.utc_now()) == :lt
    assert "answer" in RequestJSON.admin(request).late
    assert {:error, :not_verified} = Erasure.restrict(request)
    assert Repo.get!(Account, ctx.person.id).is_active

    {:ok, request} =
      Requests.verify(request, "registered_mailbox", "Same address, SPF and DKIM pass")

    impact = Impact.compute(Repo.get!(Account, ctx.person.id))
    assert Enum.sort(impact.reviews) == ["ai_purchases", "third_party_attempts"]
    Drill.backup(ctx)

    # The objection takes effect here, before anything is erased.
    {:ok, request} = Erasure.restrict(request, actor: ctx.operator)
    assert %{is_active: false, restricted_at: %DateTime{}} = Repo.get!(Account, ctx.person.id)
    assert Repo.get(Project, ctx.project.id)

    refute Repo.exists?(
             from(s in Session, where: s.account_id == ^ctx.person.id and is_nil(s.revoked_at))
           )

    assert job(ctx.jobs.tiktok).state == "cancelled"

    # A batch with other people's events waits whole: the sender leaves out a restricted account's.
    assert length(job(ctx.jobs.meta).args["events"]) == 2

    {:ok, request} = Erasure.execute(request, actor: ctx.operator)
    assert request.status == "needs_review"
    assert Repo.get(Project, ctx.project.id) == nil
    assert %{state: "available", args: %{"events" => [left]}} = job(ctx.jobs.meta)
    assert left == ctx.stranger

    {:ok, request} =
      Erasure.resolve_review(request, "third_party_attempts", "pseudonymize", "academic_record")

    assert {:error, :invalid_transition} = Requests.close(request, "done", nil)

    {:ok, request} =
      Erasure.resolve_review(
        request,
        "ai_purchases",
        "keep",
        "legal_obligation",
        "Accounting",
        [],
        actor: ctx.operator
      )

    assert request.status == "executed"
    nothing_left_but_what_was_decided(ctx)

    # Third parties: X accepted a conversion of this person alone, so it has to be told.
    tasks = Tasks.list(request.id)
    assert Enum.find(tasks, &(&1.system == "x")).action == "notify"
    assert Enum.find(tasks, &(&1.system == "tiktok")).action == "verify"
    assert Enum.any?(tasks, &(&1.system == "backups"))
    assert {:error, :tasks_pending} = answered_and_closed(request)

    for task <- tasks, task.status == "pending" do
      {:ok, _} =
        Tasks.update(
          task,
          %{"status" => "done", "evidence_kind" => "records_checked", "note" => "Made-up check"},
          ctx.operator
        )
    end

    {:ok, closed} = Requests.close(request, "done", nil)
    assert {closed.status, closed.received_at} == {"closed", first_mail}
    assert Ledger.coverage(closed) == "recorded"

    Drill.restore_elsewhere(ctx)
    assert Repo.get!(Account, ctx.person.id).is_active
    assert quiet(fn -> Gate.run() end) == {:held, :restore_needed}
    assert {:ok, %{replayed: 1, uncertain: [], reopen: true}} = Restore.reconcile()
    nothing_left_but_what_was_decided(ctx)
    back = Repo.get_by!(PrivacyRequest, reference: request.reference)
    assert {back.status, back.received_at} == {"executed", first_mail}
    assert back.results["review"]["ai_purchases"]["basis"] == "legal_obligation"
    assert :ok = Register.reopen(first_mail)
    assert quiet(fn -> Gate.run() end) == :open
    Drill.close()
  end

  test "asked from the profile goes through the same steps and leaves the same", ctx do
    {:ok, request} = Requests.erase_from_profile(ctx.person, Fixtures.reauth(ctx.person))
    assert request.status == "needs_review"

    {:ok, _} =
      Erasure.resolve_review(request, "third_party_attempts", "pseudonymize", "academic_record")

    {:ok, _} = Erasure.resolve_review(request, "ai_purchases", "keep", "legal_obligation")
    assert reload(request).status == "executed"
    nothing_left_but_what_was_decided(ctx)
    assert Ledger.coverage(reload(request)) == "recorded"

    {:ok, entries} = Ledger.read()
    assert Enum.map(entries, & &1["phase"]) == ~w(done intent done intent done intent done)
    assert map_size(MemoryStore.objects()) >= 8
    Drill.close()
  end

  defp answered_and_closed(request) do
    {:ok, _} = Requests.record_delivery(request, :both, DateTime.utc_now(), "email")
    Requests.close(request, "done", nil)
  end
end
