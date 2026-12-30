defmodule StabileoPrivacy.Erasure do
  @moduledoc """
  Restriction, execution and review of an erasure request. Each stage commits on its own, so a
  failure leaves the request in the last stage it reached and the next call resumes it. No
  function here calls a third party: ending a subscription at its provider is left to jobs that
  commit with the restriction (`StabileoBilling.Erasure`).

  Lock order, shared with every writer of account data (`StabileoRepo.AccountLock`): the request
  row, then the account row, then the account's advisory locks, then its assignment rows.

  An execution and each decision record their intent, wait until the register outside the machine
  has it, and only then erase, in a second transaction that also records what was done
  (`StabileoPrivacy.Ledger`). No transaction waits for the network. A restriction does not wait for
  the register, because it protects the person.

  An execution ordered while the register is down stays ordered, and `StabileoPrivacy.Keeper`
  finishes it: the person who asked has no session left to insist with. A decision is taken back.

  With `actor:`, the admin acting, each change goes in one transaction with its audit row.

  An account is never deleted while another account's attempt hangs from one of its assignments:
  the review can only pseudonymize it, and a trigger on `accounts` refuses the delete anyway.
  """

  import Ecto.Query

  require Logger

  alias StabileoAuth.{AdminAudit, Consents, Sessions}
  alias StabileoBilling.Erasure, as: Billing
  alias StabileoPrivacy.{ConversionJobs, Impact, Ledger, Register, Tasks}
  alias StabileoRepo.{AccountLock, Features, Hold, Repo}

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
    SignupSource
  }

  @redacted_audit "privacy"

  @doc """
  Stops the optional uses and every way back in. Blocked for admin accounts and for the actor's own
  account. With `order: true` the execution is ordered in the same step, for `execute/2` to follow.
  """
  def restrict(%PrivacyRequest{id: id}, opts \\ []) do
    result =
      transact(opts[:actor], "privacy.restrict", fn ->
        request = lock_request(id)

        cond do
          request.kind != "erasure" -> Repo.rollback(:invalid_transition)
          request.status in ~w(restricted needs_review executed closed) -> request
          request.status != "verified" -> Repo.rollback(:not_verified)
          is_nil(request.account_id) -> Repo.rollback(:no_account)
          true -> restrict_locked(request, opts)
        end
      end)

    if match?({:ok, _}, result) and opts[:order] != true, do: publish()
    result
  end

  defp restrict_locked(request, opts) do
    account = AccountLock.exclusive(request.account_id) || Repo.rollback(:no_account)

    unblocked(account, opts[:actor])
    stop_uses(account)

    request
    |> Ecto.Changeset.change(
      status: "restricted",
      restricted_at: now(),
      account_hash: ErasedAccount.hash(account.id)
    )
    |> Repo.update!()
    |> then(&if(opts[:order], do: ordered(&1, opts[:actor]), else: &1))
    |> Ledger.record!()
  end

  defp unblocked(account, actor) do
    impact = Impact.compute(account, actor_id: actor && actor.id)
    if impact.blockers != [], do: Repo.rollback({:blocked, impact.blockers})
    impact
  end

  defp ordered(%{results: %{"ordered" => _}} = request, _actor), do: request

  defp ordered(request, actor) do
    order = %{"at" => DateTime.to_iso8601(now()), "by" => actor && actor.id}

    request
    |> Ecto.Changeset.change(results: Map.put(request.results, "ordered", order))
    |> Repo.update!()
  end

  defp stop_uses(account) do
    account
    |> Ecto.Changeset.change(is_active: false, restricted_at: account.restricted_at || now())
    |> Repo.update!()

    {:ok, _} = Sessions.revoke_all(account.id)

    for kind <- ~w(usage_analytics model_research),
        do: {:ok, _} = Consents.record(account, kind, false, %{})

    ConversionJobs.cancel_waiting(account.id, account.email)
    :ok = Billing.stop(account.id)
  end

  @doc """
  Erases everything separable in one transaction. Answers the request: `executed` when the account
  row is gone, `needs_review` when data shared with other people keeps it, one review per reason.
  Executing an executed, closed or reviewing request answers it unchanged.
  """
  def execute(%PrivacyRequest{id: id}, opts \\ []) do
    actor = opts[:actor]

    with {:ok, {:intended, op}} <- order(id, actor),
         :ok <- published(op) do
      "privacy.execute"
      |> then(&transact(actor, &1, fn -> id |> lock_request() |> execute_once(op, actor) end))
      |> finished(id, op)
    else
      {:ok, {:settled, request}} -> {:ok, request}
      {:error, {:blocked, _}} = error -> finished(error, id, nil)
      error -> error
    end
  end

  defp order(id, actor), do: Repo.transaction(fn -> id |> lock_request() |> settle(actor) end)

  defp settle(%{status: status} = request, _actor)
       when status in ~w(executed closed needs_review),
       do: {:settled, request}

  defp settle(%{status: "restricted"} = request, actor) do
    account = lock_account(request)
    if account, do: unblocked(account, actor)
    {:intended, order_locked(request, actor)}
  end

  defp settle(_request, _actor), do: Repo.rollback(:not_restricted)

  # The same order goes on with the operation it had. One that came back in a restored copy is not
  # an order anymore, so its uncertain operation is never taken for this one.
  defp order_locked(%{results: %{"ordered" => _}} = request, _actor) do
    open_execution(request) || intend(request, "execute")
  end

  defp order_locked(request, actor), do: request |> ordered(actor) |> intend("execute")

  defp open_execution(request),
    do: Ledger.configured?() && Ledger.open_operation(request, "execute")

  # Another call of the same order may have finished it while this one was publishing.
  defp execute_once(%{status: "restricted"} = request, op, actor),
    do: request |> execute_locked(actor) |> Ledger.record!(op)

  defp execute_once(request, _op, _actor), do: request

  defp execute_locked(request, actor) do
    case lock_account(request) do
      nil ->
        request =
          finish(request, %{"profile" => %{"count" => 0, "action" => "absent"}}, [], "executed")

        Tasks.create_without_account(request)
        request

      account ->
        lock_owned(account)
        erase_locked(request, account, unblocked(account, actor))
    end
  end

  @doc "Requests somebody ordered to execute and that were not, most of them because the register was down."
  def waiting do
    Repo.all(
      from(r in PrivacyRequest,
        where: r.kind == "erasure" and r.status == "restricted",
        where: fragment("jsonb_exists(?, 'ordered')", r.results),
        order_by: r.restricted_at
      )
    )
  end

  @doc "Finishes an order in the name of whoever gave it."
  def resume(%PrivacyRequest{results: %{"ordered" => order}} = request) do
    case order["by"] && Repo.get(Account, order["by"]) do
      nil -> execute(request)
      admin -> execute(request, actor: admin)
    end
  end

  # The hash finds the account of a request whose link was lost, as after a restored copy.
  defp lock_account(request) do
    id =
      request.account_id ||
        (request.account_hash &&
           Repo.one(from(a in Ledger.by_hash(request.account_hash), select: a.id)))

    id && AccountLock.exclusive(id)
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
    :ok = Billing.erase(account.id)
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
      "unproven_before" => jobs.unproven,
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

  For the reviews in `Impact.by_item/0`, erasing needs `items`: the ids of the elements proved to
  be this person's, one by one. Whatever is not named stays, including what arrived meanwhile.
  """
  def resolve_review(
        %PrivacyRequest{id: id},
        code,
        decision,
        basis,
        note \\ nil,
        items \\ [],
        opts \\ []
      ) do
    details = %{
      code: code,
      decision: decision,
      items: items |> List.wrap() |> length(),
      basis: basis
    }

    intent = fn ->
      request = reviewable(id, code, decision)
      chosen(lock_account(request), code, decision, basis, items)
      intend(request, "review:#{code}:#{decision}")
    end

    decide = fn op ->
      id
      |> reviewable(code, decision)
      |> decide_locked(code, decision, basis, note, items)
      |> Ledger.record!(op)
    end

    once_published = fn op ->
      transact(opts[:actor], "privacy.review", fn -> decide.(op) end, details)
    end

    with {:ok, op} <- Repo.transaction(intent),
         do: op |> published() |> and_then(fn -> once_published.(op) end) |> finished(id, op)
  end

  defp and_then(:ok, fun), do: fun.()
  defp and_then(error, _fun), do: error

  defp reviewable(id, code, decision) do
    request = lock_request(id)
    allowed = Map.get(Impact.decisions(), code, [])

    cond do
      request.status != "needs_review" or code not in request.review_reasons ->
        Repo.rollback(:not_in_review)

      Map.has_key?(Map.get(request.results, "review", %{}), code) ->
        Repo.rollback(:review_decided)

      decision not in allowed ->
        Repo.rollback({:decision_not_allowed, allowed})

      true ->
        request
    end
  end

  defp decide_locked(request, code, decision, basis, note, items) do
    account = lock_account(request)
    if account, do: lock_owned(account)
    erased = chosen(account, code, decision, basis, items)
    {flying, outcomes} = apply_decision(request, account, code, decision, erased)

    entry =
      %{
        "decision" => decision,
        "basis" => basis,
        "note" => note && String.slice(note, 0, 500),
        "decided_at" => DateTime.to_iso8601(now())
      }
      |> Map.merge(if(erased == [], do: %{}, else: %{"erased" => erased}))

    results = Map.update(request.results, "review", %{code => entry}, &Map.put(&1, code, entry))
    request = request |> Ecto.Changeset.change(results: results) |> Repo.update!()
    Tasks.follow_sends(request, flying)
    Tasks.record_outcomes(request, outcomes)
    Tasks.decide(request, code, decision)

    if Enum.all?(request.review_reasons, &Map.has_key?(results["review"], &1)),
      do: settle_account(request, account),
      else: request
  end

  defp chosen(account, code, decision, basis, items) do
    by_item? = code in Impact.by_item() and decision != "keep"

    case invalid_choice(by_item?, basis, items) do
      nil when by_item? -> revalidated(account, code, Enum.uniq(items))
      nil -> []
      errors -> Repo.rollback({:validation, errors})
    end
  end

  defp invalid_choice(false, _basis, items) when items in [nil, []], do: nil
  defp invalid_choice(false, _basis, _items), do: %{items: ["must be empty"]}

  defp invalid_choice(true, "same_person_confirmed", [_ | _] = items) do
    unless Enum.all?(items, &is_binary/1),
      do: %{items: ["choose each element that is this person's"]}
  end

  defp invalid_choice(true, "same_person_confirmed", _items),
    do: %{items: ["choose each element that is this person's"]}

  defp invalid_choice(true, _basis, _items),
    do: %{basis: ["must be same_person_confirmed to erase"]}

  defp revalidated(nil, _code, _items), do: Repo.rollback(:no_account)

  defp revalidated(account, code, items) do
    lock_items(code, items)
    known = account |> Impact.items(code) |> MapSet.new(& &1.id)
    if Enum.all?(items, &(&1 in known)), do: items, else: Repo.rollback(:items_changed)
  end

  defp lock_items(code, items) when code != "conversion_identity_conflict" do
    schema = if code == "feedback_same_email", do: Feedback, else: AutoresearchSubmission
    ids = for item <- items, {:ok, id} <- [Ecto.UUID.cast(item)], do: id

    Repo.all(
      from(r in schema, where: r.id in ^ids, order_by: r.id, lock: "FOR UPDATE", select: r.id)
    )
  end

  defp lock_items(_code, items) do
    ids = for item <- items, {id, ":" <> _} <- [Integer.parse(item)], do: id

    Repo.all(
      from(j in Oban.Job, where: j.id in ^ids, order_by: j.id, lock: "FOR UPDATE", select: j.id)
    )
  end

  # Answers the sends in flight it could not touch, and what became of the others. `erased` are the ids decided one by one, the
  # only thing that identifies them here, so a restored copy loses the same elements and no more.
  defp apply_decision(_request, account, "attempts_in_other_assignments", "erase", _erased)
       when account != nil do
    Repo.delete_all(
      from(t in AssignmentAttempt,
        join: a in Assignment,
        on: a.id == t.assignment_id,
        where: t.account_id == ^account.id and a.account_id != ^account.id
      )
    )

    {[], []}
  end

  defp apply_decision(_request, account, "ai_purchases", "erase", _erased) when account != nil do
    Repo.delete_all(Impact.purchases(account.id))
    {[], []}
  end

  defp apply_decision(request, _account, "feedback_same_email", "erase", erased) do
    Repo.delete_all(from(f in Feedback, where: f.id in ^erased and is_nil(f.account_id)))

    Repo.update_all(
      from(a in AdminAction, where: a.target_type == "feedback" and a.target_id in ^erased),
      set: [target_id: nil, details: marker(request)]
    )

    {[], []}
  end

  defp apply_decision(_request, _account, "research_form_same_email", "erase", erased) do
    Repo.delete_all(from(s in AutoresearchSubmission, where: s.id in ^erased))
    {[], []}
  end

  defp apply_decision(_request, _account, "conversion_identity_conflict", "scrub", erased),
    do: ConversionJobs.scrub_items(erased)

  defp apply_decision(_request, _account, _code, _decision, _erased), do: {[], []}

  # Every review is decided: what remains of the account goes, as far as other people's data allows.
  defp settle_account(request, nil),
    do: close_review(request, "absent")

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
  Brings a restored copy back to where the ledger says the request had reached, with the same
  steps as the first pass. `account` is nil when that copy does not have it: what was decided
  element by element is applied all the same. Runs inside the caller's transaction and answers the
  conversion jobs it touched.
  """
  def replay(%PrivacyRequest{}, nil, %{"stage" => "restricted"}), do: ConversionJobs.none()

  def replay(%PrivacyRequest{}, %Account{} = account, %{"stage" => "restricted"}) do
    account.id |> AccountLock.exclusive() |> stop_uses()
    ConversionJobs.none()
  end

  def replay(%PrivacyRequest{} = request, account, entry) do
    account = account && account.id |> AccountLock.exclusive() |> lock_owned()

    jobs =
      if account do
        stop_uses(account)
        erase_common(request, account)
      else
        ConversionJobs.none()
      end

    touched =
      for {code, d} <- entry["decisions"],
          do: apply_decision(request, account, code, d["decision"], List.wrap(d["erased"]))

    if account, do: replay_row(request, Repo.get!(Account, account.id), entry)

    jobs
    |> Map.update!(:in_flight, &(&1 ++ Enum.flat_map(touched, fn {flying, _} -> flying end)))
    |> Map.put(:outcomes, Enum.flat_map(touched, fn {_, outcomes} -> outcomes end))
  end

  defp replay_row(request, account, %{"stage" => "final"} = entry) do
    if entry["outcome"] == "pseudonymized" or Impact.row_blocked?(Impact.compute(account)),
      do: account |> pseudonymize(request.reference) |> remember(),
      else: delete_account(account)
  end

  defp replay_row(_request, account, _separable), do: erase_separable(account)

  defp erase_separable(account) do
    shared =
      from(t in AssignmentAttempt,
        where: t.account_id != ^account.id,
        select: t.assignment_id
      )

    Repo.delete_all(
      from(a in Assignment, where: a.account_id == ^account.id and a.id not in subquery(shared))
    )

    for schema <- [AiLedgerEntry, AiRequest, AiBalance],
        do: Repo.delete_all(from(r in schema, where: r.account_id == ^account.id))

    kept = from(p in Impact.purchases(account.id), select: p.id)

    Repo.delete_all(
      from(p in AiPayment, where: p.account_id == ^account.id and p.id not in subquery(kept))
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
      from(a in AdminAction,
        where: a.target_type == "allowed_email" and a.target_id in ^allowlist_ids
      )

    for query <- [audit, allowlist_audit],
        do: Repo.update_all(query, set: [target_id: nil, details: marker(request)])
  end

  defp marker(request), do: %{"redacted" => @redacted_audit, "request" => request.id}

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

  # Where there is no register, which only dev and test accept, there is no operation to name.
  defp intend(request, step) do
    cond do
      Ledger.configured?() -> Ledger.intend!(request, step)
      Hold.required?() -> Repo.rollback({:ledger_unavailable, :register_unconfigured})
      true -> nil
    end
  end

  defp published(nil), do: :ok

  defp published(_op),
    do: with({:error, reason} <- Register.sync(), do: {:error, {:ledger_unavailable, reason}})

  # Done and recorded here; if the register does not have it yet, `Keeper` insists. Otherwise the
  # transaction rolled back or never started, so this database knows it did not happen.
  defp finished(result, id, op) do
    with {:error, _reason} <- result do
      {:ok, _} = Repo.transaction(fn -> id |> lock_request() |> withdraw(op) end)
    end

    publish()
    result
  end

  defp withdraw(request, op) do
    op = op || (Map.has_key?(request.results, "ordered") && open_execution(request))
    if op, do: Ledger.void!(request, op)

    request
    |> Ecto.Changeset.change(results: Map.delete(request.results, "ordered"))
    |> Repo.update!()
  end

  @doc "Sends to the register what was just recorded. Only logs a failure: `Keeper` insists."
  def publish do
    with {:error, reason} <- Register.sync() do
      Logger.error("privacy register: not up to date: #{inspect(reason)}")
      {:error, reason}
    end
  end

  defp transact(actor, action, fun, details \\ %{})
  defp transact(nil, _action, fun, _details), do: Repo.transaction(fun)

  defp transact(%Account{} = actor, action, fun, details) do
    AdminAudit.run(actor, action, fn ->
      request = fun.()

      {:ok, request, {"privacy_request", request.id}, Map.put(details, :status, request.status)}
    end)
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
