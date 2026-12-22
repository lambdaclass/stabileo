defmodule StabileoPrivacy.Erasure do
  @moduledoc """
  Restriction, execution and review of an erasure request. Each stage commits on its own, so a
  failure leaves the request in the last stage it reached and the next call resumes it. No
  function here calls a third party.

  Lock order, shared with every writer of account data (`StabileoRepo.AccountLock`): the request
  row, then the account row, then the account's advisory locks, then its assignment rows.

  An account is never deleted while another account's attempt hangs from one of its assignments:
  the review can only pseudonymize it, and a trigger on `accounts` refuses the delete anyway.
  """

  import Ecto.Query

  require Logger

  alias StabileoAuth.{Consents, Sessions}
  alias StabileoPrivacy.{ConversionJobs, Impact, Ledger, Tasks}
  alias StabileoRepo.{AccountLock, Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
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
    SignupSource
  }

  @redacted_audit "privacy"

  @doc "Stops the optional uses and every way back in. Blocked for admin accounts and for the actor's own account."
  def restrict(%PrivacyRequest{id: id}, opts \\ []) do
    Repo.transaction(fn ->
      request = lock_request(id)

      cond do
        request.kind != "erasure" -> Repo.rollback(:invalid_transition)
        request.status in ~w(restricted needs_review executed closed) -> request
        request.status != "verified" -> Repo.rollback(:not_verified)
        is_nil(request.account_id) -> Repo.rollback(:no_account)
        true -> restrict_locked(request, opts)
      end
    end)
  end

  defp restrict_locked(request, opts) do
    account = AccountLock.exclusive(request.account_id) || Repo.rollback(:no_account)

    case Impact.compute(account, actor_id: opts[:actor_id]).blockers do
      [] -> :ok
      blockers -> Repo.rollback({:blocked, blockers})
    end

    account |> Ecto.Changeset.change(is_active: false, restricted_at: now()) |> Repo.update!()
    {:ok, _} = Sessions.revoke_all(account.id)

    for kind <- ~w(usage_analytics model_research),
        do: {:ok, _} = Consents.record(account, kind, false, %{})

    ConversionJobs.cancel_waiting(account.id, account.email)

    request
    |> Ecto.Changeset.change(
      status: "restricted",
      restricted_at: now(),
      account_hash: ErasedAccount.hash(account.id)
    )
    |> Repo.update!()
  end

  @doc """
  Erases everything separable in one transaction. Answers the request: `executed` when the account
  row is gone, `needs_review` when data shared with other people keeps it, one review per reason.
  Executing an executed, closed or reviewing request answers it unchanged.
  """
  def execute(%PrivacyRequest{id: id}, opts \\ []) do
    Repo.transaction(fn ->
      request = lock_request(id)

      cond do
        request.status in ~w(executed closed needs_review) -> request
        request.status != "restricted" -> Repo.rollback(:not_restricted)
        true -> execute_locked(request, opts)
      end
    end)
    |> ledger()
  end

  defp execute_locked(request, opts) do
    case request.account_id && AccountLock.exclusive(request.account_id) do
      nil ->
        finish(request, %{"profile" => %{"count" => 0, "action" => "not_found"}}, [], "executed")

      account ->
        lock_owned(account)
        impact = Impact.compute(account, actor_id: opts[:actor_id])
        if impact.blockers != [], do: Repo.rollback({:blocked, impact.blockers})
        erase_locked(request, account, impact)
    end
  end

  defp erase_locked(request, account, impact) do
    jobs = erase_common(request, account)

    {status, row} =
      if impact.reviews == [] do
        delete_account(account)
        {"executed", "deleted"}
      else
        erase_separable(account)
        {"needs_review", "kept_for_review"}
      end

    results =
      impact.categories
      |> Map.new(fn c -> {c.key, %{"count" => c.count, "action" => c.action}} end)
      |> Map.put("profile", %{"count" => 1, "action" => row})
      |> Map.put("conversions", conversions_result(jobs))

    request = finish(request, results, impact.reviews, status)
    Tasks.create_for(request, impact, jobs)
    request
  end

  # What every pass does, also after a restored backup: audit, conversions, own comments.
  defp erase_common(request, account) do
    redact_audit(request, account)
    jobs = ConversionJobs.cancel_and_scrub(account.id, account.email)
    Repo.delete_all(from(f in Feedback, where: f.account_id == ^account.id))

    Repo.delete_all(
      from(e in AdminAllowedEmail, where: e.email == ^account.email and not e.is_active)
    )

    jobs
  end

  defp conversions_result(jobs) do
    %{
      "cancelled" => jobs.cancelled,
      "accepted_before" => jobs.completed,
      "discarded" => jobs.discarded,
      "in_flight" => length(jobs.in_flight),
      "mixed_isolated" => jobs.mixed,
      "conflict" => jobs.conflict
    }
  end

  defp finish(request, results, reviews, status) do
    changes = [status: status, results: results, review_reasons: reviews, executed_at: now()]

    changes =
      if status == "needs_review",
        do:
          Keyword.put(changes, :review_due_at, request.due_at || DateTime.add(now(), 5 * 86_400)),
        else: changes

    request |> Ecto.Changeset.change(changes) |> Repo.update!()
  end

  @doc """
  An admin's decision on one review. `code` names the reason, `decision` one of
  `Impact.decisions/0` for it, `basis` a typed justification. The account itself goes only when
  the last review is decided: pseudonymized if exams of other people or kept attempts still hang
  from it, deleted otherwise. A decision never touches the other reviews.
  """
  def resolve_review(%PrivacyRequest{id: id}, code, decision, basis, note \\ nil) do
    Repo.transaction(fn ->
      request = lock_request(id)
      review = Map.get(request.results, "review", %{})

      cond do
        request.status != "needs_review" ->
          Repo.rollback(:not_in_review)

        code not in request.review_reasons ->
          Repo.rollback(:not_in_review)

        Map.has_key?(review, code) ->
          Repo.rollback(:review_decided)

        decision not in Map.get(Impact.decisions(), code, []) ->
          Repo.rollback({:decision_not_allowed, Map.get(Impact.decisions(), code, [])})

        true ->
          decide_locked(request, code, decision, basis, note)
      end
    end)
    |> ledger()
  end

  defp decide_locked(request, code, decision, basis, note) do
    account = request.account_id && AccountLock.exclusive(request.account_id)
    if account, do: account |> lock_owned() |> apply_decision(code, decision)

    entry = %{
      "decision" => decision,
      "basis" => basis,
      "note" => note && String.slice(note, 0, 500),
      "decided_at" => DateTime.to_iso8601(now())
    }

    results = Map.update(request.results, "review", %{code => entry}, &Map.put(&1, code, entry))
    request = request |> Ecto.Changeset.change(results: results) |> Repo.update!()
    Tasks.decide(request, code, decision)

    if Enum.all?(request.review_reasons, &Map.has_key?(results["review"], &1)),
      do: settle_account(request, account),
      else: request
  end

  defp apply_decision(account, "attempts_in_other_assignments", "erase") do
    Repo.delete_all(
      from(t in AssignmentAttempt,
        join: a in Assignment,
        on: a.id == t.assignment_id,
        where: t.account_id == ^account.id and a.account_id != ^account.id
      )
    )
  end

  defp apply_decision(account, "feedback_same_email", "erase") do
    Repo.delete_all(
      from(f in Feedback,
        where:
          f.contact_email == ^account.email and
            (is_nil(f.account_id) or f.account_id != ^account.id)
      )
    )
  end

  defp apply_decision(account, "research_form_same_email", "erase") do
    Repo.delete_all(
      from(s in AutoresearchSubmission,
        where: fragment("lower(?)", s.contact_email) == ^account.email
      )
    )
  end

  defp apply_decision(account, "conversion_identity_conflict", "scrub"),
    do: ConversionJobs.scrub_conflicts(account.id, account.email)

  defp apply_decision(_account, _code, _decision), do: :ok

  # Every review is decided: what remains of the account goes, as far as other people's data allows.
  defp settle_account(request, nil),
    do: close_review(request, "not_found")

  defp settle_account(request, account) do
    impact = Impact.compute(account)
    undecided = impact.reviews -- request.review_reasons

    cond do
      undecided != [] ->
        request = reopen_review(request, undecided)
        Tasks.create_reviews(request, undecided)
        request

      Impact.row_blocked?(impact) ->
        account |> pseudonymize(request.reference) |> remember()
        close_review(request, "pseudonymized")

      true ->
        delete_account(account)
        close_review(request, "deleted")
    end
  end

  defp reopen_review(request, codes) do
    request
    |> Ecto.Changeset.change(review_reasons: request.review_reasons ++ codes)
    |> Repo.update!()
  end

  defp close_review(request, row) do
    results = Map.put(request.results, "profile", %{"count" => 1, "action" => row})

    request
    |> Ecto.Changeset.change(status: "executed", results: results, review_due_at: nil)
    |> Repo.update!()
  end

  @doc """
  Brings a restored account back to where the ledger says its request had reached, with the same
  steps as the first pass. Runs inside the caller's transaction.
  """
  def replay(%PrivacyRequest{} = request, %Account{} = account, entry) do
    account = AccountLock.exclusive(account.id)
    lock_owned(account)

    account
    |> Ecto.Changeset.change(is_active: false, restricted_at: account.restricted_at || now())
    |> Repo.update!()

    {:ok, _} = Sessions.revoke_all(account.id)
    jobs = erase_common(request, account)

    for {code, decision} <- entry["decisions"] || %{}, do: apply_decision(account, code, decision)

    case {entry["stage"], entry["outcome"]} do
      {"final", "deleted"} ->
        if Impact.row_blocked?(Impact.compute(account)),
          do: account |> pseudonymize(request.reference) |> remember(),
          else: delete_account(account)

      {"final", "pseudonymized"} ->
        account |> pseudonymize(request.reference) |> remember()

      _separable ->
        erase_separable(account)
    end

    jobs
  end

  defp erase_separable(account) do
    shared =
      from(t in AssignmentAttempt,
        where: t.account_id != ^account.id,
        select: t.assignment_id
      )

    Repo.delete_all(
      from(a in Assignment, where: a.account_id == ^account.id and a.id not in subquery(shared))
    )

    Repo.delete_all(from(p in Project, where: p.account_id == ^account.id))
    Repo.delete_all(from(s in Session, where: s.account_id == ^account.id))
    Repo.delete_all(from(c in Consent, where: c.account_id == ^account.id))
    Repo.delete_all(from(s in SignupSource, where: s.account_id == ^account.id))
    Repo.delete_all(from(m in AccountMilestone, where: m.account_id == ^account.id))
    Repo.delete_all(from(d in AccountActiveDay, where: d.account_id == ^account.id))
    Repo.delete_all(from(n in AccountAnnotation, where: n.account_id == ^account.id))

    account
    |> Ecto.Changeset.change(
      company: nil,
      job_title: nil,
      country: nil,
      given_name: nil,
      family_name: nil,
      picture_url: nil,
      signup_ip: nil,
      last_ip: nil,
      is_active: false,
      restricted_at: account.restricted_at || now()
    )
    |> Repo.update!()
  end

  defp pseudonymize(account, reference) do
    account = erase_separable(account)

    account
    |> Ecto.Changeset.change(
      email: "erased-#{String.downcase(reference)}@erased.invalid",
      name: "—",
      google_subject: nil,
      password_hash: nil,
      email_verified_at: nil,
      last_sign_in_at: nil,
      last_active_at: nil,
      locale: "es"
    )
    |> Repo.update!()
  end

  defp delete_account(account) do
    account
    |> Ecto.Changeset.change()
    |> Ecto.Changeset.foreign_key_constraint(:id, name: :accounts_keep_others_attempts)
    |> Repo.delete()
    |> case do
      {:ok, _deleted} -> remember(account)
      {:error, _changeset} -> Repo.rollback(:third_party_data)
    end
  end

  defp remember(account) do
    expires = DateTime.add(now(), Features.privacy_backup_retention_days() * 86_400)

    Repo.insert_all(
      ErasedAccount,
      [
        %{
          id: Ecto.UUID.generate(),
          account_hash: ErasedAccount.hash(account.id),
          erased_at: now(),
          expires_at: expires,
          inserted_at: now()
        }
      ],
      on_conflict: {:replace, [:expires_at]},
      conflict_target: :account_hash
    )

    :ok
  end

  defp redact_audit(request, account) do
    project_ids = Repo.all(from(p in Project, where: p.account_id == ^account.id, select: p.id))
    feedback_ids = Repo.all(from(f in Feedback, where: f.account_id == ^account.id, select: f.id))

    allowlist_ids =
      Repo.all(
        from(e in AdminAllowedEmail,
          where: e.email == ^account.email and not e.is_active,
          select: type(e.id, :string)
        )
      )

    audit = Impact.audit_query(account.id, project_ids, feedback_ids)

    allowlist_audit =
      from(a in StabileoRepo.Schemas.AdminAction,
        where: a.target_type == "allowed_email" and a.target_id in ^allowlist_ids
      )

    marker = %{"redacted" => @redacted_audit, "request" => request.id}

    for query <- [audit, allowlist_audit],
        do: Repo.update_all(query, set: [target_id: nil, details: marker])
  end

  defp lock_owned(account) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["projects:" <> account.id])
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["assignments:" <> account.id])

    Repo.all(
      from(a in Assignment, where: a.account_id == ^account.id, lock: "FOR UPDATE", select: a.id)
    )

    account
  end

  defp lock_request(id) do
    Repo.one(from(r in PrivacyRequest, where: r.id == ^id, lock: "FOR UPDATE")) ||
      Repo.rollback(:not_found)
  end

  # The ledger line follows the commit. Inside a caller's transaction the caller records it once
  # that commits (`record_ledger/1`); a line lost in between is appended by `Ledger.check/0`.
  defp ledger({:ok, %PrivacyRequest{} = request} = result) do
    unless Repo.in_transaction?(), do: record_ledger(request)
    result
  end

  defp ledger(other), do: other

  def record_ledger(%PrivacyRequest{} = request) do
    case Ledger.record(request) do
      :ok ->
        :ok

      {:error, :ledger_unconfigured} ->
        :ok

      {:error, reason} ->
        Logger.error("privacy ledger: #{request.reference} not recorded: #{inspect(reason)}")
        {:error, reason}
    end
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
