defmodule StabileoPrivacy.ErasureTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoPrivacy.{Erasure, Fixtures, Impact, Requests, Tasks}
  alias StabileoRepo.Factory

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
    AdminAction,
    AdminAllowedEmail,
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

  defp verified_request(account) do
    {:ok, request} = Requests.create_profile_erasure(account)
    request
  end

  defp erase(account, opts \\ []) do
    request = verified_request(account)
    {:ok, request} = Erasure.restrict(request, opts)
    {:ok, request} = Erasure.execute(request, opts)
    request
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
          Feedback
        ],
        into: %{},
        do:
          {schema, Repo.aggregate(from(r in schema, where: r.account_id == ^account_id), :count)}
  end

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
    test "disables the account, revokes sessions, withdraws optional consents and cancels waiting conversions" do
      %{account: account} = Fixtures.populated()
      waiting = Fixtures.meta_job(account, "available")
      request = verified_request(account)

      assert {:ok, restricted} = Erasure.restrict(request)
      assert restricted.status == "restricted"
      refute Repo.get!(Account, account.id).is_active

      assert Repo.aggregate(
               from(s in Session, where: s.account_id == ^account.id and is_nil(s.revoked_at)),
               :count
             ) == 0

      assert %{usage_analytics: false, model_research: false} =
               StabileoAuth.Consents.current(account)

      assert Repo.get!(Oban.Job, waiting.id).state == "cancelled"

      assert {:error, :erasure_in_progress} =
               StabileoAuth.Admin.enable(Repo.get!(Account, account.id))
    end

    test "refuses an unverified request and an admin account" do
      {:ok, received} =
        Requests.register(%{"kind" => "erasure", "contact_email" => "x@example.invalid"})

      assert {:error, :not_verified} = Erasure.restrict(received)

      admin = Factory.insert(:admin)
      request = verified_request(admin)
      assert {:error, {:blocked, blockers}} = Erasure.restrict(request)
      assert "admin_account" in blockers
      assert Repo.get!(Account, admin.id).is_active
    end

    test "an execution before restriction is refused" do
      %{account: account} = Fixtures.populated()
      assert {:error, :not_restricted} = Erasure.execute(verified_request(account))
      assert Repo.get(Account, account.id)
    end
  end

  describe "execute" do
    test "deletes the account and everything it owns, and remembers it for restored backups" do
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
      tasks = Tasks.list(request.id) |> Enum.map(&{&1.system, &1.action})
      assert {"mailbox", "verify"} in tasks
      assert {"backups", "verify"} in tasks
      assert {"server_logs", "verify"} in tasks
    end

    test "executing twice answers the same receipt and deletes nothing more" do
      %{account: account} = Fixtures.populated()
      request = erase(account)
      assert {:ok, again} = Erasure.execute(request)
      assert again.status == "executed"
      assert again.executed_at == request.executed_at
    end

    test "deletes the browser's own usage events and no other" do
      %{account: account} = Fixtures.populated()
      mine = Fixtures.usage_event("install-mine-0001")
      theirs = Fixtures.usage_event("install-other-0002")
      visit = Fixtures.usage_event("v-session-0003")

      erase(account, install_id: "install-mine-0001")

      assert Repo.get(UsageEvent, mine.id) == nil
      assert Repo.get(UsageEvent, theirs.id)
      assert Repo.get(UsageEvent, visit.id)
    end

    test "a visit-scoped id is never taken as the browser's" do
      %{account: account} = Fixtures.populated()
      visit = Fixtures.usage_event("v-session-0004")
      erase(account, install_id: "v-session-0004")
      assert Repo.get(UsageEvent, visit.id)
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

      assert Enum.any?(
               Tasks.list(request.id),
               &(&1.system == "research_copies" and &1.action == "delete")
             )
    end

    test "keeps other people's comments and forms that only share the address, for review" do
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

      assert Repo.get(Feedback, theirs.id)
      assert Repo.get(Feedback, anonymous.id)
      assert Repo.get(AutoresearchSubmission, form.id)
      assert "feedback_same_email" in request.review_reasons
      assert "research_form_same_email" in request.review_reasons
      assert request.status == "executed"
      assert Enum.any?(Tasks.list(request.id), &(&1.system == "review"))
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
      assert {:ok, nil} == match_by_email("adalovelace@example.invalid")
    end

    test "deletes inactive allowlist rows of the address so a future sign-up regains no privilege" do
      %{account: account} = Fixtures.populated()
      row = Repo.insert!(%AdminAllowedEmail{email: account.email, is_active: false})
      erase(account)
      assert Repo.get(AdminAllowedEmail, row.id) == nil
    end

    test "conversion jobs: waiting cancelled, finished scrubbed, executing left with a task, shared untouched" do
      %{account: account} = Fixtures.populated()
      available = Fixtures.meta_job(account, "available")
      retryable = Fixtures.tiktok_job(account, "retryable")
      scheduled = Fixtures.x_job(account, "scheduled")
      completed = Fixtures.meta_job(account, "completed")
      discarded = Fixtures.x_job(account, "discarded")
      executing = Fixtures.tiktok_job(account, "executing")
      shared = Fixtures.meta_job(account, "available", [Fixtures.other_meta_event()])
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
      assert Repo.get!(Oban.Job, shared.id).args == shared.args
      assert Repo.get!(Oban.Job, shared.id).state == "available"
      assert Repo.get!(Oban.Job, stranger.id).args == stranger.args

      tasks = Map.new(Tasks.list(request.id), &{{&1.system, &1.action}, &1})
      assert tasks[{"meta", "notify"}].details["completed"] == 1
      assert tasks[{"tiktok", "notify"}].details["executing"] == 1
      assert tasks[{"x", "verify"}].details["discarded"] == 1
      refute Map.has_key?(tasks, {"x", "notify"})
      assert "shared_conversion_job" in request.review_reasons
    end

    test "an error in the middle changes nothing, and a retry completes" do
      %{account: account, projects: [project | _]} = Fixtures.populated()
      request = verified_request(account)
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

  describe "assignments" do
    test "a teacher with other students' attempts keeps account and assignment for review; separable data goes" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      shared = Fixtures.assignment(teacher)
      solo = Fixtures.assignment(teacher)
      theirs = Fixtures.attempt(shared, student)
      project = Fixtures.project(teacher, "Losa")

      request = erase(teacher)

      assert request.status == "needs_review"
      assert "third_party_attempts" in request.review_reasons
      assert Repo.get(AssignmentAttempt, theirs.id)
      assert Repo.get(Assignment, shared.id)
      assert Repo.get(Assignment, solo.id) == nil
      assert Repo.get(Project, project.id) == nil
      kept = Repo.get!(Account, teacher.id)
      refute kept.is_active
      assert kept.company == nil
      assert kept.signup_ip == nil
      assert {:error, :erasure_in_progress} = StabileoAuth.Admin.enable(kept)
    end

    test "review: pseudonymize keeps the students' attempts under an identity that names no one" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      shared = Fixtures.assignment(teacher)
      theirs = Fixtures.attempt(shared, student)
      request = erase(teacher)

      assert {:ok, done} =
               Erasure.resolve_review(
                 request,
                 "pseudonymize",
                 "La cátedra conserva las notas del parcial"
               )

      assert done.status == "executed"
      assert done.results["review"]["action"] == "pseudonymize"

      kept = Repo.get!(Account, teacher.id)
      assert kept.email == "erased-#{String.downcase(request.reference)}@erased.invalid"
      assert kept.google_subject == nil
      assert kept.name == "—"
      assert Repo.get(AssignmentAttempt, theirs.id)
    end

    test "review: erase deletes the account, its assignments and the attempts on them" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      shared = Fixtures.assignment(teacher)
      theirs = Fixtures.attempt(shared, student)
      request = erase(teacher)

      assert {:ok, done} =
               Erasure.resolve_review(
                 request,
                 "erase",
                 "La cátedra confirmó que no necesita las entregas"
               )

      assert done.status == "executed"
      assert Repo.get(Account, teacher.id) == nil
      assert Repo.get(AssignmentAttempt, theirs.id) == nil
      assert Repo.get(Account, student.id)
      assert {:error, :not_in_review} = Erasure.resolve_review(done, "erase", "again")
    end

    test "a student's attempt on someone else's assignment waits for review" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      attempt = Fixtures.attempt(Fixtures.assignment(teacher), student)

      request = erase(student)

      assert request.status == "needs_review"
      assert "attempts_in_other_assignments" in request.review_reasons
      assert Repo.get(AssignmentAttempt, attempt.id)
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

    test "a restored backup row is erased again by reapply" do
      %{account: account} = Fixtures.populated()
      erase(account)

      restored = %Account{id: account.id, email: account.email, name: "Restored", is_active: true}
      Repo.insert!(restored)
      Fixtures.project(restored, "Restored project")

      assert Erasure.reapply() == 1
      assert Repo.get(Account, account.id) == nil
      assert Erasure.reapply() == 0
    end

    test "a restored backup of a pseudonymized teacher is pseudonymized again, keeping the students' attempts" do
      teacher = Fixtures.google_account()
      student = Fixtures.google_account()
      attempt = Fixtures.attempt(Fixtures.assignment(teacher), student)
      request = erase(teacher)
      {:ok, _} = Erasure.resolve_review(request, "pseudonymize", "Grades kept by the course")
      assert Erasure.reapply() == 0

      Repo.update_all(from(a in Account, where: a.id == ^teacher.id),
        set: [email: teacher.email, name: teacher.name, google_subject: teacher.google_subject]
      )

      assert Erasure.reapply() == 1
      restored = Repo.get!(Account, teacher.id)
      assert String.ends_with?(restored.email, "@erased.invalid")
      assert restored.google_subject == nil
      assert Repo.get(AssignmentAttempt, attempt.id)
    end

    test "retention forgets the contact address of closed requests and removes empty pseudonymized accounts" do
      {:ok, request} =
        Requests.submit_public(%{"kind" => "cancellation", "email" => "c@example.invalid"})

      {:ok, closed} =
        Requests.update(request, %{"status" => "closed", "reason" => "Constancia enviada"})

      Repo.update_all(from(r in PrivacyRequest, where: r.id == ^closed.id),
        set: [closed_at: DateTime.add(Fixtures.now(), -40 * 86_400)]
      )

      tombstone =
        Factory.insert(:account, email: "erased-abcd-efgh-jkmn@erased.invalid", is_active: false)

      result = StabileoPrivacy.Retention.run()

      purged = Repo.get!(PrivacyRequest, closed.id)
      assert purged.contact_email == nil
      assert purged.notes == nil
      assert purged.identifiers_purged_at
      assert purged.reference == closed.reference
      assert result.purged >= 1
      assert Repo.get(Account, tombstone.id) == nil
    end
  end

  defp match_by_email(email) do
    {:ok, request} = Requests.register(%{"kind" => "erasure", "account_email" => email})
    {:ok, request.account_id}
  end
end
