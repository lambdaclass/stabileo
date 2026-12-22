defmodule StabileoPrivacy.Erasure do
  @moduledoc """
  Restriction, execution and review of an erasure request. Each stage commits on its own, so a
  failure leaves the request in the last stage it reached and the next call resumes it. No
  function here calls a third party.
  """

  import Ecto.Query

  alias StabileoAuth.{Consents, Sessions}
  alias StabileoPrivacy.{ConversionJobs, Impact, Tasks}
  alias StabileoRepo.{Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
    AdminAllowedEmail,
    Assignment,
    AssignmentAttempt,
    Consent,
    ErasedAccount,
    Feedback,
    PrivacyRequest,
    Project,
    Session,
    SignupSource,
    UsageEvent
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
    account = lock_account(request.account_id) || Repo.rollback(:no_account)

    case Impact.compute(account, actor_id: opts[:actor_id]).blockers do
      [] -> :ok
      blockers -> Repo.rollback({:blocked, blockers})
    end

    account |> Ecto.Changeset.change(is_active: false) |> Repo.update!()
    {:ok, _} = Sessions.revoke_all(account.id)

    for kind <- ~w(usage_analytics model_research),
        do: {:ok, _} = Consents.record(account, kind, false, %{})

    ConversionJobs.cancel_waiting(account.id, account.email)

    request
    |> Ecto.Changeset.change(status: "restricted", restricted_at: now())
    |> Repo.update!()
  end

  @doc """
  Erases everything separable in one transaction. Answers the request: `executed` when the account
  row is gone, `needs_review` when data shared with other people keeps it. Executing an executed
  or closed request answers it unchanged.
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
  end

  defp execute_locked(request, opts) do
    case request.account_id && lock_account(request.account_id) do
      nil ->
        finish(request, %{"account" => %{"count" => 0, "action" => "not_found"}}, [], "executed")

      account ->
        lock_owned(account)
        impact = Impact.compute(account, install_id: opts[:install_id], actor_id: opts[:actor_id])
        if impact.blockers != [], do: Repo.rollback({:blocked, impact.blockers})
        erase_locked(request, account, impact, opts)
    end
  end

  defp erase_locked(request, account, impact, opts) do
    redact_audit(request, account)
    jobs = ConversionJobs.cancel_and_scrub(account.id, account.email)
    delete_all(from(f in Feedback, where: f.account_id == ^account.id))
    delete_all(from(e in AdminAllowedEmail, where: e.email == ^account.email and not e.is_active))

    if install_id = Impact.valid_install_id(opts[:install_id]),
      do: delete_all(from(e in UsageEvent, where: e.install_id == ^install_id))

    {status, row} =
      if Impact.row_blocked?(impact) do
        erase_separable(account)
        {"needs_review", "kept_for_review"}
      else
        delete_account(account)
        {"executed", "deleted"}
      end

    results =
      impact.categories
      |> Map.new(fn c -> {c.key, %{"count" => c.count, "action" => c.action}} end)
      |> Map.put("profile", %{"count" => 1, "action" => row})

    request = finish(request, results, impact.reviews, status)
    Tasks.create_for(request, impact, jobs)
    request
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
  An admin's decision on data shared with other people. `erase` deletes the account and with it
  its assignments and every attempt on them; `pseudonymize` keeps them under an identity that
  names no one until the assignments' own retention removes them.
  """
  def resolve_review(%PrivacyRequest{id: id}, decision, reason)
      when decision in ~w(erase pseudonymize) do
    Repo.transaction(fn ->
      request = lock_request(id)
      if request.status != "needs_review", do: Repo.rollback(:not_in_review)
      account = request.account_id && lock_account(request.account_id)

      cond do
        is_nil(account) -> :ok
        decision == "erase" -> account |> lock_owned() |> delete_account()
        true -> account |> pseudonymize(request.reference) |> remember()
      end

      results =
        Map.put(request.results, "review", %{
          "action" => decision,
          "reason" => reason,
          "count" => 1
        })

      request
      |> Ecto.Changeset.change(status: "executed", results: results, review_due_at: nil)
      |> Repo.update!()
      |> tap(&Tasks.complete(&1, "review", "decide"))
    end)
  end

  @doc "Deletes again the accounts a restored backup brought back. Answers how many it deleted."
  def reapply do
    now = now()

    hashes =
      Repo.all(from(e in ErasedAccount, where: e.expires_at > ^now, select: e.account_hash))
      |> MapSet.new()

    if MapSet.size(hashes) == 0 do
      0
    else
      Repo.all(from(a in Account, select: a.id))
      |> Enum.filter(&MapSet.member?(hashes, ErasedAccount.hash(&1)))
      |> Enum.count(&reapply_one/1)
    end
  end

  defp reapply_one(id) do
    match?(
      {:ok, :done},
      Repo.transaction(fn -> id |> lock_account() |> lock_owned() |> erase_again() end)
    )
  end

  defp erase_again(%Account{email: email} = account) do
    cond do
      String.ends_with?(email, "@erased.invalid") ->
        :kept

      Impact.row_blocked?(Impact.compute(account)) ->
        pseudonymize(account, String.upcase(binary_part(Ecto.UUID.generate(), 0, 8)))
        :done

      true ->
        delete_account(account)
        :done
    end
  end

  defp erase_separable(account) do
    shared =
      from(t in AssignmentAttempt,
        where: t.account_id != ^account.id,
        select: t.assignment_id
      )

    delete_all(
      from(a in Assignment, where: a.account_id == ^account.id and a.id not in subquery(shared))
    )

    delete_all(from(p in Project, where: p.account_id == ^account.id))
    delete_all(from(s in Session, where: s.account_id == ^account.id))
    delete_all(from(c in Consent, where: c.account_id == ^account.id))
    delete_all(from(s in SignupSource, where: s.account_id == ^account.id))
    delete_all(from(m in AccountMilestone, where: m.account_id == ^account.id))
    delete_all(from(d in AccountActiveDay, where: d.account_id == ^account.id))
    delete_all(from(n in AccountAnnotation, where: n.account_id == ^account.id))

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
      is_active: false
    )
    |> Repo.update!()
  end

  defp pseudonymize(account, reference) do
    erase_separable(account)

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
    Repo.delete!(account)
    remember(account)
    :ok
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

  defp lock_account(id), do: Repo.one(from(a in Account, where: a.id == ^id, lock: "FOR UPDATE"))

  defp delete_all(query), do: Repo.delete_all(query)

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
