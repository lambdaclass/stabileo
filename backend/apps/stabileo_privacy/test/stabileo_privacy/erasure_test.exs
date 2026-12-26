defmodule StabileoPrivacy.ErasureTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoPrivacy.{ConversionJobs, Erasure, Fixtures, Impact, Requests, Tasks}
  alias StabileoRepo.Factory

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
    AdminAction,
    AdminAllowedEmail,
    AiBalance,
    AiLedgerEntry,
    AiPayment,
    AiRequest,
    Assignment,
    AssignmentAttempt,
    AutoresearchSubmission,
    Consent,
    ErasedAccount,
    Feedback,
    PrivacyRequest,
    Project,
    Session,
    SignupSource,
    UsageEvent
  }

  defp erase(account, opts \\ []) do
    request = Fixtures.verified_erasure(account)
    {:ok, request} = Erasure.restrict(request, opts)
    {:ok, request} = Erasure.execute(request, opts)
    request
  end

  defp decide(request, code, decision, basis \\ "academic_record", items \\ []) do
    Erasure.resolve_review(
      Repo.get!(PrivacyRequest, request.id),
      code,
      decision,
      basis,
      "Checked with the course",
      items
    )
  end

  defp owned_rows(account_id) do
    for schema <- [
          Session,
          Consent,
          Project,
          SignupSource,
          AccountMilestone,
          AccountActiveDay,
          AccountAnnotation,
          AiBalance,
          AiLedgerEntry,
          AiPayment,
          AiRequest,
          Feedback
        ],
        into: %{},
        do:
          {schema, Repo.aggregate(from(r in schema, where: r.account_id == ^account_id), :count)}
  end

  defp tasks(request), do: Tasks.list(request.id) |> Map.new(&{{&1.system, &1.action}, &1})

  describe "impact" do
    test "counts every category and writes nothing" do
      %{account: account} = Fixtures.populated()
      before = owned_rows(account.id)

      impact = Impact.compute(account)
      counts = Map.new(impact.categories, &{&1.key, &1.count})

      assert counts["projects_active"] == 1
      assert counts["projects_inactive"] == 1
      assert counts["sessions"] == 1
      assert counts["consents"] == 2
      assert counts["signup_source"] == 1
      assert counts["milestones"] == 1
      assert counts["active_days"] == 1
      assert counts["annotation"] == 1
      assert counts["feedback"] == 1
      refute Map.has_key?(counts, "usage_events_this_browser")
      assert impact.blockers == []
      assert impact.reviews == []
      assert impact.account == %{exists: true, active: true, admin: false, google: true}
      assert owned_rows(account.id) == before
    end

    test "an admin account, an active allowlist row and the actor's own account block it" do
      admin = Factory.insert(:admin)
      assert "admin_account" in Impact.compute(admin).blockers
      assert "admin_access" in Impact.compute(admin).blockers
      assert "self" in Impact.compute(admin, actor_id: admin.id).blockers
    end
  end

  describe "restrict" do
    test "disables and marks the account, revokes sessions, withdraws optional consents and cancels waiting conversions" do
      %{account: account} = Fixtures.populated()
      waiting = Fixtures.meta_job(account, "available")
      request = Fixtures.verified_erasure(account)

      assert {:ok, restricted} = Erasure.restrict(request)
      assert restricted.status == "restricted"
      assert restricted.account_hash == ErasedAccount.hash(account.id)
      stored = Repo.get!(Account, account.id)
      refute stored.is_active
      assert stored.restricted_at

      assert Repo.aggregate(
               from(s in Session, where: s.account_id == ^account.id and is_nil(s.revoked_at)),
               :count
             ) == 0

      assert %{usage_analytics: false, model_research: false} =
               StabileoAuth.Consents.current(account)

      assert Repo.get!(Oban.Job, waiting.id).state == "cancelled"
      assert {:error, :erasure_in_progress} = StabileoAuth.Admin.enable(stored)
    end

    test "refuses an unverified request and an admin account" do
      {:ok, received} =
        Requests.register(%{"kind" => "erasure", "contact_email" => "x@example.invalid"})

      assert {:error, :not_verified} = Erasure.restrict(received)

      admin = Factory.insert(:admin)
      request = Fixtures.verified_erasure(admin)
      assert {:error, {:blocked, blockers}} = Erasure.restrict(request)
      assert "admin_account" in blockers
      assert Repo.get!(Account, admin.id).is_active
    end

    test "an execution before restriction is refused" do
      %{account: account} = Fixtures.populated()
      assert {:error, :not_restricted} = Erasure.execute(Fixtures.verified_erasure(account))
      assert Repo.get(Account, account.id)
    end
  end

  describe "execute" do
    test "deletes the account and everything it owns, remembers it, and opens one task per obligation" do
      %{account: account, projects: projects, feedback: feedback} = Fixtures.populated()
      request = erase(account)

      assert request.status == "executed"
      assert request.results["profile"] == %{"count" => 1, "action" => "deleted"}
      assert Repo.get(Account, account.id) == nil
      assert Enum.all?(owned_rows(account.id), fn {_schema, n} -> n == 0 end)
      for p <- projects, do: assert(Repo.get(Project, p.id) == nil)
      assert Repo.get(Feedback, feedback.id) == nil
      assert Repo.get_by(ErasedAccount, account_hash: ErasedAccount.hash(account.id))

      stored = Repo.get!(PrivacyRequest, request.id)
      assert stored.account_id == nil
      assert stored.account_hash == ErasedAccount.hash(account.id)

      systems = tasks(request) |> Map.keys() |> MapSet.new()

      for pair <- [
            {"meta", "verify"},
            {"tiktok", "verify"},
            {"x", "verify"},
            {"google_ads", "verify"},
            {"ai_provider", "verify"},
            {"mailbox", "verify"},
            {"backups", "verify"},
            {"server_logs", "verify"}
          ],
          do: assert(MapSet.member?(systems, pair), "missing task #{inspect(pair)}")

      refute Enum.any?(systems, fn {_system, action} -> action == "notify" end)
    end

    test "executing twice answers the same receipt and deletes nothing more" do
      %{account: account} = Fixtures.populated()
      request = erase(account)
      assert {:ok, again} = Erasure.execute(request)
      assert again.status == "executed"
      assert again.executed_at == request.executed_at
    end

    test "browsers' usage events are left alone: a browser id proves nobody's identity" do
      %{account: account} = Fixtures.populated()
      event = Fixtures.usage_event("install-shared-0001")
      erase(account)
      assert Repo.get(UsageEvent, event.id)
    end

    test "redacts the audit rows that name the account, its projects and its comments, and keeps the rest" do
      %{account: account, projects: [project | _], feedback: feedback} = Fixtures.populated()
      admin = Factory.insert(:admin)
      other = Fixtures.google_account()

      on_account =
        Fixtures.audit(admin, "account.disable", "account", account.id, %{
          "email" => account.email
        })

      on_project =
        Fixtures.audit(admin, "project.research_download", "project", project.id, %{
          "name" => "Puente"
        })

      on_feedback =
        Fixtures.audit(admin, "feedback.status", "feedback", feedback.id, %{"excerpt" => "More"})

      on_other =
        Fixtures.audit(admin, "account.disable", "account", other.id, %{"email" => other.email})

      request = erase(account)
      marker = %{"redacted" => "privacy", "request" => request.id}

      for row <- [on_account, on_project, on_feedback] do
        saved = Repo.get!(AdminAction, row.id)
        assert saved.target_id == nil
        assert saved.details == marker
        assert saved.admin_id == admin.id
        assert saved.action == row.action
      end

      kept = Repo.get!(AdminAction, on_other.id)
      assert kept.target_id == other.id
      assert kept.details == %{"email" => other.email}
      assert tasks(request)[{"research_copies", "delete"}]
    end

    test "comments and forms that only share the address wait for their own review, with the account kept" do
      %{account: account} = Fixtures.populated()
      other = Fixtures.google_account()

      theirs =
        Repo.insert!(%Feedback{
          account_id: other.id,
          kind: "bug",
          message: "Mine",
          contact_email: account.email
        })

      anonymous =
        Repo.insert!(%Feedback{kind: "bug", message: "No account", contact_email: account.email})

      form = Fixtures.research_form(String.upcase(account.email))

      request = erase(account)

      assert request.status == "needs_review"
      assert Repo.get(Feedback, theirs.id)
      assert Repo.get(Feedback, anonymous.id)
      assert Repo.get(AutoresearchSubmission, form.id)

      assert Enum.sort(request.review_reasons) == [
               "feedback_same_email",
               "research_form_same_email"
             ]

      assert tasks(request)[{"feedback_same_email", "decide"}].status == "pending"
      assert tasks(request)[{"research_form_same_email", "decide"}].status == "pending"

      {:ok, first} = decide(request, "feedback_same_email", "keep", "different_person")
      assert first.status == "needs_review"
      assert Repo.get(Account, account.id)
      assert tasks(request)[{"research_form_same_email", "decide"}].status == "pending"

      {:ok, done} =
        decide(request, "research_form_same_email", "erase", "same_person_confirmed", [form.id])

      assert done.status == "executed"
      assert Repo.get(Feedback, anonymous.id)
      assert Repo.get(AutoresearchSubmission, form.id) == nil
      assert Repo.get(Account, account.id) == nil
      assert done.results["review"]["feedback_same_email"]["basis"] == "different_person"
    end

    test "by-address decisions take named elements only, revalidated, and never another account's" do
      %{account: account} = Fixtures.populated()
      other = Fixtures.google_account()

      [mine, not_mine] =
        for m <- ["mine", "a shared inbox"],
            do: Repo.insert!(%Feedback{kind: "bug", message: m, contact_email: account.email})

      theirs =
        Repo.insert!(%Feedback{
          account_id: other.id,
          kind: "bug",
          message: "x",
          contact_email: account.email
        })

      admin = Factory.insert(:admin)

      audit =
        for f <- [mine, not_mine], do: Fixtures.audit(admin, "feedback.read", "feedback", f.id)

      request = erase(account)
      assert request.review_reasons == ["feedback_same_email"]

      listed = Impact.items(Repo.get!(Account, account.id), "feedback_same_email")
      assert Enum.sort(Enum.map(listed, & &1.id)) == Enum.sort([mine.id, not_mine.id])

      erase_with = &decide(request, "feedback_same_email", "erase", &1, &2)
      assert {:error, {:validation, %{items: _}}} = erase_with.("same_person_confirmed", [])
      assert {:error, {:validation, %{basis: _}}} = erase_with.("academic_record", [mine.id])
      assert {:error, :items_changed} = erase_with.("same_person_confirmed", [mine.id, theirs.id])
      assert Repo.get(Feedback, mine.id)

      late = Repo.insert!(%Feedback{kind: "bug", message: "l", contact_email: account.email})
      assert {:ok, done} = erase_with.("same_person_confirmed", [mine.id])

      assert done.results["review"]["feedback_same_email"]["erased"] == [mine.id]
      assert Repo.get(Feedback, mine.id) == nil
      for kept <- [not_mine, theirs, late], do: assert(Repo.get(Feedback, kept.id))
      [redacted, untouched] = Enum.map(audit, &Repo.get!(AdminAction, &1.id).target_id)
      assert redacted == nil
      assert untouched == not_mine.id
    end

    test "never matches a dotted or + alias or the same name at another domain" do
      account = Fixtures.google_account(email: "ada.lovelace@example.invalid")

      lookalikes = [
        "adalovelace@example.invalid",
        "ada.lovelace+x@example.invalid",
        "ada.lovelace@other.invalid"
      ]

      rows =
        for e <- lookalikes,
            do: Repo.insert!(%Feedback{kind: "bug", message: "m", contact_email: e})

      request = erase(account)

      for row <- rows, do: assert(Repo.get(Feedback, row.id))
      refute "feedback_same_email" in request.review_reasons

      assert {:ok, %PrivacyRequest{account_id: nil}} =
               Requests.register(%{
                 "kind" => "erasure",
                 "account_email" => "adalovelace@example.invalid"
               })
    end

    test "deletes inactive allowlist rows of the address so a future sign-up regains no privilege" do
      %{account: account} = Fixtures.populated()
      row = Repo.insert!(%AdminAllowedEmail{email: account.email, is_active: false})
      erase(account)
      assert Repo.get(AdminAllowedEmail, row.id) == nil
    end

    test "an error in the middle changes nothing, and a retry completes" do
      %{account: account, projects: [project | _]} = Fixtures.populated()
      request = Fixtures.verified_erasure(account)
      {:ok, request} = Erasure.restrict(request)

      Repo.query!("""
      CREATE FUNCTION privacy_test_refuse() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'refused'; END $$ LANGUAGE plpgsql
      """)

      Repo.query!(
        "CREATE TRIGGER privacy_test_refuse BEFORE DELETE ON accounts FOR EACH ROW EXECUTE FUNCTION privacy_test_refuse()"
      )

      assert_raise Postgrex.Error, fn -> Erasure.execute(request) end
      assert Repo.get(Account, account.id)
      assert Repo.get(Project, project.id)
      assert Repo.get!(PrivacyRequest, request.id).status == "restricted"

      Repo.query!("DROP TRIGGER privacy_test_refuse ON accounts")
      assert {:ok, done} = Erasure.execute(request)
      assert done.status == "executed"
      assert Repo.get(Account, account.id) == nil
    end
  end

  describe "conversion jobs" do
    test "waiting cancelled, finished scrubbed, mixed jobs lose only this account's events, executing ones settled later" do
      %{account: account} = Fixtures.populated()
      available = Fixtures.meta_job(account, "available")
      retryable = Fixtures.tiktok_job(account, "retryable")
      scheduled = Fixtures.x_job(account, "scheduled")
      completed = Fixtures.meta_job(account, "completed")
      discarded = Fixtures.x_job(account, "discarded")
      executing = Fixtures.tiktok_job(account, "executing")
      other_event = Fixtures.other_meta_event()
      mixed = Fixtures.meta_job(account, "available", [other_event])
      stranger = Fixtures.meta_job(Fixtures.google_account(), "available")

      request = erase(account)

      for job <- [available, retryable, scheduled] do
        saved = Repo.get!(Oban.Job, job.id)
        assert saved.state == "cancelled"
        assert saved.args == %{"redacted" => "privacy"}
        assert saved.errors == []
      end

      for job <- [completed, discarded] do
        saved = Repo.get!(Oban.Job, job.id)
        assert saved.state == job.state
        assert saved.args == %{"redacted" => "privacy"}
      end

      assert Repo.get!(Oban.Job, executing.id).args == executing.args
      saved_mixed = Repo.get!(Oban.Job, mixed.id)
      assert saved_mixed.state == "available"
      assert saved_mixed.args == %{"events" => [other_event]}
      assert Repo.get!(Oban.Job, stranger.id).args == stranger.args

      t = tasks(request)
      assert t[{"meta", "notify"}].details["accepted_before"] == 1
      assert t[{"x", "verify"}].details["discarded"] == 1
      refute t[{"x", "notify"}]
      in_flight = t[{"conversions_in_flight", "verify"}]

      assert in_flight.details["jobs"] == [
               %{
                 "id" => executing.id,
                 "platform" => "tiktok",
                 "events" => [ConversionJobs.digest(Fixtures.event(executing))],
                 "alone" => true
               }
             ]

      assert request.status == "executed"

      Repo.update_all(from(j in Oban.Job, where: j.id == ^executing.id),
        set: [state: "completed"]
      )

      assert Tasks.settle_in_flight() == 1
      settled = tasks(request)

      assert settled[{"conversions_in_flight", "verify"}].details["outcomes"] == %{
               to_string(executing.id) => "accepted"
             }

      assert Repo.get!(Oban.Job, executing.id).args == %{"redacted" => "privacy"}
      assert settled[{"tiktok", "notify"}]
    end

    test "a batch of three people loses each one's events in turn and keeps the rest, in every platform" do
      [a, b, c] = for _ <- 1..3, do: Fixtures.google_account()

      meta =
        Fixtures.meta_job(
          a,
          "available",
          for(p <- [b, c], do: Fixtures.event(Fixtures.meta_job(p, "cancelled")))
        )

      x =
        Fixtures.x_job(
          a,
          "available",
          for(p <- [b, c], do: Fixtures.event(Fixtures.x_job(p, "cancelled")))
        )

      [_, _, c_meta] = meta.args["events"]
      [_, _, c_x] = x.args["conversions"]

      erase(a)
      erase(b)

      assert %{state: "available", args: %{"events" => [^c_meta]}} = Repo.get!(Oban.Job, meta.id)
      assert %{state: "available", args: %{"conversions" => [^c_x]}} = Repo.get!(Oban.Job, x.id)

      erase(c)

      for job <- [meta, x] do
        assert %{state: "cancelled", args: %{"redacted" => "privacy"}} =
                 Repo.get!(Oban.Job, job.id)
      end
    end

    test "a finished batch proves nothing about one person: that platform stays to be verified" do
      %{account: account} = Fixtures.populated()
      other = Fixtures.other_meta_event()
      batch = Fixtures.meta_job(account, "completed", [other])

      t = account |> erase() |> tasks()

      assert t[{"meta", "verify"}].details["unproven_before"] == 1
      assert t[{"meta", "verify"}].details["accepted_before"] == 0
      refute t[{"meta", "notify"}]
      assert Repo.get!(Oban.Job, batch.id).args == %{"events" => [other]}
    end

    test "whoever leaves a finished batch first, the one who stays has no proof of a send of their own" do
      for order <- [& &1, &Enum.reverse/1], {maker, platform} <- [meta_job: "meta", x_job: "x"] do
        [a, b] = for _ <- 1..2, do: Fixtures.google_account()
        make = &apply(Fixtures, maker, &1)
        event = Fixtures.event(make.([b, "cancelled"]))
        batch = make.([a, "completed", [event]])

        for person <- order.([a, b]) do
          t = person |> erase() |> tasks()
          assert %{status: "pending", details: details} = t[{platform, "verify"}]
          assert {details["accepted_before"], details["unproven_before"]} == {0, 1}
          refute t[{platform, "notify"}]
        end

        assert Repo.get!(Oban.Job, batch.id).args == %{"redacted" => "privacy"}
      end
    end

    test "a batch settled after its send, or tried before failing, proves nothing about who stays" do
      [a, b, c, d] = for _ <- 1..4, do: Fixtures.google_account()

      flying =
        Fixtures.meta_job(a, "executing", [Fixtures.event(Fixtures.meta_job(b, "cancelled"))])

      failing =
        Fixtures.meta_job(c, "retryable", [Fixtures.event(Fixtures.meta_job(d, "cancelled"))])

      erase(a)
      Fixtures.set_job(flying, state: "completed")
      assert Tasks.settle_in_flight() == 1
      t = b |> erase() |> tasks()
      assert t[{"meta", "verify"}].details["unproven_before"] == 1
      refute t[{"meta", "notify"}]

      erase(c)
      Fixtures.set_job(failing, state: "executing")
      request = erase(d)
      Fixtures.set_job(failing, state: "discarded", errors: [])
      Tasks.settle_in_flight()
      t = tasks(request)
      id = to_string(failing.id)
      assert %{^id => "unknown"} = t[{"conversions_in_flight", "verify"}].details["outcomes"]
    end

    test "a send of one person's own, after another left the batch, is still proof" do
      [a, b] = for _ <- 1..2, do: Fixtures.google_account()
      job = Fixtures.meta_job(a, "retryable", [Fixtures.event(Fixtures.meta_job(b, "cancelled"))])

      erase(a)
      Fixtures.set_job(job, state: "completed")

      t = b |> erase() |> tasks()
      assert t[{"meta", "notify"}].details["accepted_before"] == 1
    end

    test "a review that attributes a finished send leaves its platform to follow, proven or not" do
      for {others, action, outcome} <- [
            {[], "notify", "accepted"},
            {[Fixtures.other_meta_event()], "verify", "unknown"}
          ] do
        email = Fixtures.email("reused")
        first = Fixtures.google_account(email: email)
        earlier = Fixtures.meta_job(first, "completed", others)
        Repo.delete!(first)
        request = erase(Fixtures.google_account(email: email))
        item = "#{earlier.id}:#{ConversionJobs.digest(Fixtures.event(earlier))}"

        {:ok, _} =
          decide(request, "conversion_identity_conflict", "scrub", "same_person_confirmed", [item])

        assert %{status: "pending", details: %{^outcome => 1}} = tasks(request)[{"meta", action}]
      end
    end

    test "a batch in flight that ends keeps the others' events, and its outcome is unknown" do
      %{account: account} = Fixtures.populated()
      other = Fixtures.other_meta_event()
      job = Fixtures.meta_job(account, "executing", [other])

      request = erase(account)
      assert Tasks.settle_in_flight() == 0
      assert Repo.get!(Oban.Job, job.id).args == job.args

      Fixtures.set_job(job, state: "completed")
      assert Tasks.settle_in_flight() == 1

      assert Repo.get!(Oban.Job, job.id).args == %{"events" => [other]}
      t = tasks(request)
      id = to_string(job.id)
      assert %{^id => "unknown"} = t[{"conversions_in_flight", "verify"}].details["outcomes"]
      assert t[{"meta", "verify"}].details["unknown"] == 1
    end

    test "a job Oban pruned before it was settled is unknown, never delivered nor not sent" do
      %{account: account} = Fixtures.populated()
      job = Fixtures.tiktok_job(account, "executing")
      request = erase(account)
      Repo.delete_all(from(j in Oban.Job, where: j.id == ^job.id))

      assert Tasks.settle_in_flight() == 1
      t = tasks(request)
      id = to_string(job.id)
      assert %{^id => "unknown"} = t[{"conversions_in_flight", "verify"}].details["outcomes"]
      assert t[{"tiktok", "verify"}].status == "pending"
    end

    test "neither a platform nor the sends close while one has no outcome; a retry keeps it open" do
      %{account: account} = Fixtures.populated()
      job = Fixtures.tiktok_job(account, "executing")
      admin = Factory.insert(:admin)
      request = erase(account)

      done = %{
        "status" => "done",
        "evidence_kind" => "provider_confirmation",
        "note" => "Ticket T-1 answered"
      }

      for system <- ~w(tiktok conversions_in_flight),
          do:
            assert(
              {:error, :sends_unsettled} =
                Tasks.update(tasks(request)[{system, "verify"}], done, admin)
            )

      assert {:ok, %{status: "done"}} = Tasks.update(tasks(request)[{"x", "verify"}], done, admin)

      Fixtures.set_job(job, state: "completed")
      seen = tasks(request)[{"tiktok", "verify"}]
      assert {:error, :task_changed} = Tasks.update(seen, done, admin)
      notify = tasks(request)[{"tiktok", "notify"}]
      assert notify.status == "pending"
      assert notify.details["accepted"] == 1
      assert {:ok, %{status: "done"}} = Tasks.update(notify, done, admin)

      assert {:ok, %{status: "done"}} =
               Tasks.update(tasks(request)[{"conversions_in_flight", "verify"}], done, admin)
    end

    test "every event kind an account produces is recognized as its own" do
      account = Fixtures.google_account()
      ids = ConversionJobs.identifiers(account.id, account.email)

      for prefix <- ["", "first_save-", "activation-", "return-"] do
        event = %{"event_id" => prefix <> ids.account, "user_data" => %{"em" => ids.email}}
        worker = "StabileoMarketing.Workers.MetaConversionSender"
        assert {prefix, ConversionJobs.event_kind(worker, event, ids)} == {prefix, :own}
      end
    end

    test "an event that shares only the address, or names another account with it, waits for a review" do
      first = Fixtures.google_account(email: "reused@example.invalid")
      earlier = Fixtures.meta_job(first, "completed")
      Repo.delete!(first)

      second = Fixtures.google_account(email: "reused@example.invalid")
      own = Fixtures.meta_job(second, "available")

      request = erase(second)

      assert request.status == "needs_review"
      assert request.review_reasons == ["conversion_identity_conflict"]
      assert Repo.get!(Oban.Job, earlier.id).args == earlier.args
      assert Repo.get!(Oban.Job, own.id).args == %{"redacted" => "privacy"}

      {:ok, done} =
        decide(request, "conversion_identity_conflict", "scrub", "same_person_confirmed", [
          "#{earlier.id}:#{ConversionJobs.digest(Fixtures.event(earlier))}"
        ])

      assert done.status == "executed"
      assert Repo.get!(Oban.Job, earlier.id).args == %{"redacted" => "privacy"}
    end
  end

  describe "assignments" do
    setup do
      teacher = Fixtures.google_account()
      students = [Fixtures.google_account(), Fixtures.google_account()]
      shared = Fixtures.assignment(teacher)
      attempts = for s <- students, do: Fixtures.attempt(shared, s)
      %{teacher: teacher, students: students, shared: shared, attempts: attempts}
    end

    test "a teacher with other students' attempts keeps account and assignment for review; separable data goes",
         %{teacher: teacher, shared: shared, attempts: attempts} do
      solo = Fixtures.assignment(teacher)
      project = Fixtures.project(teacher, "Losa")

      request = erase(teacher)

      assert request.status == "needs_review"
      assert request.review_reasons == ["third_party_attempts"]
      for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))
      assert Repo.get(Assignment, shared.id)
      assert Repo.get(Assignment, solo.id) == nil
      assert Repo.get(Project, project.id) == nil
      kept = Repo.get!(Account, teacher.id)
      refute kept.is_active
      assert kept.company == nil
      assert kept.signup_ip == nil
      assert {:error, :erasure_in_progress} = StabileoAuth.Admin.enable(kept)
    end

    test "review: erasing is not a decision the exams allow, by API or by retry", %{
      teacher: teacher,
      attempts: attempts
    } do
      request = erase(teacher)

      assert {:error, {:decision_not_allowed, ["pseudonymize"]}} =
               decide(request, "third_party_attempts", "erase")

      assert {:error, {:decision_not_allowed, ["pseudonymize"]}} =
               decide(request, "third_party_attempts", "erase")

      for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))
      assert Repo.get(Account, teacher.id)
      assert Repo.get!(PrivacyRequest, request.id).status == "needs_review"
    end

    test "the database itself refuses to delete an account that other people's attempts hang from",
         %{teacher: teacher, attempts: attempts} do
      error = assert_raise Ecto.ConstraintError, fn -> Repo.delete!(teacher) end
      assert error.constraint == "accounts_keep_others_attempts"
      for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))
    end

    test "review: pseudonymize keeps both students' attempts under an identity that names no one",
         %{teacher: teacher, attempts: attempts} do
      request = erase(teacher)

      assert {:ok, done} = decide(request, "third_party_attempts", "pseudonymize")
      assert done.status == "executed"
      assert done.results["review"]["third_party_attempts"]["decision"] == "pseudonymize"
      assert done.results["profile"]["action"] == "pseudonymized"

      kept = Repo.get!(Account, teacher.id)
      assert kept.email == "erased-#{String.downcase(request.reference)}@erased.invalid"
      assert kept.google_subject == nil
      assert kept.name == "—"
      for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))
      assert {:error, :not_in_review} = decide(done, "third_party_attempts", "pseudonymize")
    end

    test "an exam decision does not close the other reviews", %{teacher: teacher} do
      Repo.insert!(%Feedback{kind: "bug", message: "m", contact_email: teacher.email})
      request = erase(teacher)
      assert Enum.sort(request.review_reasons) == ["feedback_same_email", "third_party_attempts"]

      {:ok, after_exam} = decide(request, "third_party_attempts", "pseudonymize")
      assert after_exam.status == "needs_review"
      assert tasks(request)[{"third_party_attempts", "decide"}].status == "done"
      assert tasks(request)[{"feedback_same_email", "decide"}].status == "pending"
      assert Repo.get!(Account, teacher.id).email == teacher.email
    end

    test "started attempts continue while the teacher's erasure runs; nobody starts a new one",
         %{teacher: teacher, students: [student, _], shared: shared, attempts: [attempt, _]} do
      {:ok, _} = StabileoRepo.Features.set_assignments_enabled(true)
      newcomer = Fixtures.google_account()
      erase(teacher)

      assert {:ok, {saved, _}} =
               StabileoAssignments.Exams.save_answers(student, attempt.id, %{
                 "answers" => %{"a" => 2},
                 "revision" => attempt.revision
               })

      assert saved.answers == %{"a" => 2}

      assert {:ok, {_, _}} =
               StabileoAssignments.Exams.submit(student, attempt.id, %{
                 "revision" => saved.revision
               })

      assert {:error, :not_found} = StabileoAssignments.Exams.start(newcomer, shared.code)
      assert {:error, :not_found} = StabileoAssignments.Exams.exam(newcomer, shared.code)
    end

    test "a student's own attempts elsewhere: erase deletes them and then the account; keep pseudonymizes",
         %{students: [student, other_student], shared: shared, attempts: [mine, theirs]} do
      request = erase(student)
      assert request.review_reasons == ["attempts_in_other_assignments"]

      {:ok, done} =
        decide(request, "attempts_in_other_assignments", "erase", "same_person_confirmed")

      assert done.status == "executed"
      assert Repo.get(AssignmentAttempt, mine.id) == nil
      assert Repo.get(AssignmentAttempt, theirs.id)
      assert Repo.get(Account, student.id) == nil
      assert Repo.get(Assignment, shared.id)

      kept = erase(other_student)
      {:ok, kept_done} = decide(kept, "attempts_in_other_assignments", "keep", "academic_record")
      assert kept_done.results["profile"]["action"] == "pseudonymized"
      assert Repo.get(AssignmentAttempt, theirs.id)
      assert String.ends_with?(Repo.get!(Account, other_student.id).email, "@erased.invalid")
    end

    test "a review that appears after the decisions opens its own task instead of deleting",
         %{teacher: teacher} do
      Repo.insert!(%Feedback{kind: "bug", message: "m", contact_email: teacher.email})
      request = erase(teacher)
      {:ok, _} = decide(request, "feedback_same_email", "keep", "different_person")

      form = Fixtures.research_form(teacher.email)
      {:ok, after_exam} = decide(request, "third_party_attempts", "pseudonymize")

      assert after_exam.status == "needs_review"
      assert "research_form_same_email" in after_exam.review_reasons
      assert tasks(request)[{"research_form_same_email", "decide"}].status == "pending"
      assert Repo.get(AutoresearchSubmission, form.id)
    end
  end

  describe "Stabileo AI" do
    setup do
      %{account: account} = Fixtures.populated()
      %{account: account, payment: Fixtures.ai_payment(account, "paid")}
    end

    defp ai_rows(account),
      do: Map.take(owned_rows(account.id), [AiBalance, AiLedgerEntry, AiPayment, AiRequest])

    test "purchases wait for a decision; the balance, its entries and the requests go at once", %{
      account: account,
      payment: payment
    } do
      request = erase(account)

      assert request.status == "needs_review"
      assert request.review_reasons == ["ai_purchases"]
      assert request.results["ai_requests"] == %{"count" => 1, "action" => "delete"}
      assert request.results["ai_balance_entries"] == %{"count" => 2, "action" => "delete"}
      assert request.results["ai_purchases"] == %{"count" => 1, "action" => "review"}

      assert ai_rows(account) == %{
               AiBalance => 0,
               AiLedgerEntry => 0,
               AiPayment => 1,
               AiRequest => 0
             }

      assert Repo.get(AiPayment, payment.id)

      assert %{
               {"payment_processor", "verify"} => %{details: %{"count" => 1}},
               {"ai_purchases", "decide"} => %{status: "pending"}
             } = tasks(request)
    end

    test "keeping them leaves the purchase under an identity that names no one, also after retention",
         %{account: account, payment: payment} do
      {:ok, done} = account |> erase() |> decide("ai_purchases", "keep", "legal_obligation")

      assert done.status == "executed"
      assert done.results["profile"]["action"] == "pseudonymized"
      StabileoPrivacy.Retention.run()

      kept = Repo.get!(Account, account.id)
      assert kept.email == "erased-#{String.downcase(done.reference)}@erased.invalid"
      assert %{amount_cents: 1000, status: "paid"} = Repo.get!(AiPayment, payment.id)
    end

    test "erasing them deletes the purchases and then the account", %{account: account} do
      {:ok, done} = account |> erase() |> decide("ai_purchases", "erase", "other")

      assert done.results["profile"]["action"] == "deleted"
      assert Repo.get(Account, account.id) == nil
      assert Enum.all?(owned_rows(account.id), fn {_, n} -> n == 0 end)
    end

    test "a payment under way is reviewed too; one that failed or expired is not" do
      waiting = Fixtures.google_account()
      Fixtures.ai_payment(waiting, "pending")
      assert erase(waiting).review_reasons == ["ai_purchases"]

      never_paid = Fixtures.google_account()
      Fixtures.ai_payment(never_paid, "failed")
      done = erase(never_paid)
      assert done.status == "executed"
      refute Map.has_key?(tasks(done), {"payment_processor", "verify"})
      assert Repo.get(Account, never_paid.id) == nil
    end
  end

  describe "a paid subscription" do
    alias StabileoBilling.Workers.CloseErased
    alias StabileoRepo.Schemas.{BillingCustomer, BillingSubscription, BillingTransaction}

    setup do
      account = Fixtures.google_account()
      %{account: account, billing: Fixtures.billing(account)}
    end

    defp closing(account) do
      hash = ErasedAccount.hash(account.id)

      Repo.all(from(j in Oban.Job, where: like(j.worker, "%CloseErased")))
      |> Enum.filter(&(&1.args["account_hash"] == hash))
      |> Enum.map(&{&1.args["what"], &1.args["external_id"]})
      |> Enum.sort()
    end

    test "the impact warns that it ends now, and counts what is unlinked", %{account: account} do
      impact = Impact.compute(account)
      assert "subscription_ends_now" in impact.warnings
      assert %{key: "subscriptions", count: 1, action: "end"} in impact.categories
      assert %{key: "payments", count: 1, action: "unlink"} in impact.categories
      assert impact.reviews == []
    end

    test "the restriction itself leaves the jobs that end it, before anything is erased", %{
      account: account,
      billing: billing
    } do
      {:ok, request} = Erasure.restrict(Fixtures.verified_erasure(account))

      assert closing(account) ==
               [
                 {"checkout", billing.order.external_id},
                 {"subscription", billing.subscription.external_id}
               ]

      assert Repo.get(BillingSubscription, billing.subscription.id)
      {:ok, done} = Erasure.execute(request)
      assert done.status == "executed"
      assert length(closing(account)) == 2
      assert Repo.get(Account, account.id) == nil
      refute Repo.exists?(BillingCustomer)

      assert %{account_id: nil, total: 2_000} =
               Repo.get!(BillingTransaction, billing.transaction.id)
    end

    test "the payment processor's task names the customer there, and does not close while a charge can still happen",
         %{account: account, billing: billing} do
      admin = Factory.insert(:admin)
      request = erase(account)
      task = tasks(request)[{"payment_processor", "verify"}]
      assert task.details == %{"count" => 1, "customers" => [billing.customer]}

      close = %{
        "status" => "done",
        "evidence_kind" => "records_checked",
        "note" => "checked in the dashboard"
      }

      assert {:error, :sends_unsettled} = Tasks.update(task, close, admin)

      Repo.update_all(from(j in Oban.Job, where: like(j.worker, "%CloseErased")),
        set: [state: "completed"]
      )

      refute CloseErased.pending?(ErasedAccount.hash(account.id))
      assert {:ok, %{status: "done"}} = Tasks.update(task, close, admin)
    end

    test "a refused restriction ends nothing" do
      admin = Factory.insert(:admin)
      Fixtures.billing(admin)
      assert {:error, {:blocked, _}} = Erasure.restrict(Fixtures.verified_erasure(admin))
      assert closing(admin) == []
    end
  end

  describe "after the erasure" do
    test "signing up again with the same Google account starts a new, unlinked account" do
      %{account: account} = Fixtures.populated(google_subject: "sub-again")
      erase(account)
      {:ok, _} = StabileoRepo.Features.set_user_login_enabled(true)

      verifier = "privacy-test-verifier-0123456789abcdef"
      attempt = StabileoAuth.UserOAuth.challenge(verifier)

      user = %{
        "email" => account.email,
        "email_verified" => true,
        "name" => "Again",
        "sub" => "sub-again"
      }

      {:ok, code} = StabileoAuth.UserOAuth.sign_in(user, attempt)
      {:ok, %{signup_token: token}} = StabileoAuth.UserOAuth.exchange(code, verifier)
      {:ok, payload} = StabileoAuth.UserOAuth.register(token, %{"accept_terms" => true})

      assert payload.account.id != account.id

      assert Repo.aggregate(
               from(p in Project, where: p.account_id == ^payload.account.id),
               :count
             ) == 0
    end

    test "retention forgets every typed text of closed requests and removes empty pseudonymized accounts" do
      {:ok, request} =
        Requests.submit_public(%{
          "kind" => "cancellation",
          "email" => "c@example.invalid",
          "name" => "Cliente"
        })

      {:ok, _} =
        Requests.record_delivery(
          request,
          :both,
          DateTime.utc_now(),
          "email",
          request.reference
        )

      {:ok, closed} = Requests.close(request, "done", "Constancia enviada a c@example.invalid")

      Repo.update_all(from(r in PrivacyRequest, where: r.id == ^closed.id),
        set: [closed_at: DateTime.add(Fixtures.now(), -40 * 86_400)]
      )

      tombstone =
        Factory.insert(:account, email: "erased-abcd-efgh-jkmn@erased.invalid", is_active: false)

      result = StabileoPrivacy.Retention.run()

      purged = Repo.get!(PrivacyRequest, closed.id)
      assert purged.contact_email == nil
      assert purged.notes == nil
      assert purged.closing_reason == nil
      assert purged.closing_code == "done"
      assert purged.identifiers_purged_at
      assert purged.reference == closed.reference
      assert result.purged >= 1
      assert Repo.get(Account, tombstone.id) == nil

      assert {:error, :request_closed} =
               Requests.record_delivery(purged, :receipt, DateTime.utc_now(), "email")

      {:ok, unchanged} =
        Requests.update(purged, %{"contact_email" => "again@example.invalid", "notes" => "x"})

      assert unchanged.contact_email == nil
      assert unchanged.notes == nil
    end
  end
end
