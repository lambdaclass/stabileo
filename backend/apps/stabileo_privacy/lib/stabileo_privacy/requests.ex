defmodule StabileoPrivacy.Requests do
  @moduledoc """
  Reception, verification and closure of privacy and contract requests. Accounts are matched by
  UUID or by the exact stored email only; a public request never looks one up. Every change of an
  existing request runs under its row lock.
  """

  import Ecto.Query

  require Logger

  alias StabileoAuth.Accounts
  alias StabileoPrivacy.{Deadlines, Erasure, Impact, Ledger, Tasks}
  alias StabileoRepo.{Listing, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    ErasedAccount,
    PrivacyReauthUse,
    PrivacyRequest,
    PrivacyRequestTask
  }

  @alphabet ~c"23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
  @closed ~w(closed rejected cancelled)
  @public_kinds ~w(cancellation withdrawal)

  @doc "Twelve symbols from a 32-symbol alphabet (60 random bits), grouped by four."
  def reference do
    for(<<byte <- :crypto.strong_rand_bytes(12)>>, do: Enum.at(@alphabet, rem(byte, 32)))
    |> to_string()
    |> String.replace(~r/(.{4})(?!$)/, "\\1-")
  end

  @doc "From the public form: cancellation or withdrawal only, stored and acknowledged, never matched to an account here."
  def submit_public(attrs) do
    attrs = Map.new(attrs)

    cond do
      attrs["kind"] not in @public_kinds ->
        {:error, {:validation, %{kind: ["is invalid"]}}}

      blank?(attrs["email"]) ->
        {:error, {:validation, %{email: ["can't be blank"]}}}

      true ->
        insert(%{
          "kind" => attrs["kind"],
          "channel" => "form",
          "contact_email" => attrs["email"],
          "locale" => attrs["locale"],
          "notes" => public_notes(attrs)
        })
    end
  end

  defp blank?(value), do: not is_binary(value) or String.trim(value) == ""

  defp public_notes(attrs) do
    [name: attrs["name"], contract: attrs["contract"], details: attrs["details"]]
    |> Enum.filter(fn {_k, v} -> is_binary(v) and String.trim(v) != "" end)
    |> Enum.map_join("\n", fn {k, v} -> "#{k}: #{String.slice(String.trim(v), 0, 1000)}" end)
    |> case do
      "" -> nil
      text -> text
    end
  end

  @doc """
  An erasure asked from the profile. `reauth` is what `StabileoAuth.UserOAuth.verify_reauth/3`
  answered: its code is spent here, once. The same code again answers the request it opened.
  """
  def erase_from_profile(%Account{} = account, reauth) do
    with :ok <- unblocked(account),
         {:ok, request} <- open_from_profile(account, reauth),
         {:ok, request} <- Erasure.restrict(request, order: true) do
      case Erasure.execute(request) do
        {:ok, executed} ->
          {:ok, executed}

        {:error, reason} ->
          Logger.error(
            "privacy request #{request.id} stopped before execution: #{inspect(reason)}"
          )

          {:ok, Repo.get!(PrivacyRequest, request.id)}
      end
    end
  end

  defp unblocked(account) do
    case Impact.compute(account).blockers do
      [] -> :ok
      blockers -> {:error, {:blocked, blockers}}
    end
  end

  defp open_from_profile(account, reauth) do
    Repo.transaction(fn ->
      {inserted, _} =
        Repo.insert_all(
          PrivacyReauthUse,
          [
            %{
              id: Ecto.UUID.generate(),
              code_hash: reauth.code_hash,
              consumed_at: now(),
              inserted_at: now()
            }
          ],
          on_conflict: :nothing,
          conflict_target: :code_hash
        )

      if inserted == 1 do
        request = profile_request(account, reauth)

        Repo.update_all(from(u in PrivacyReauthUse, where: u.code_hash == ^reauth.code_hash),
          set: [request_id: request.id]
        )

        request
      else
        spent(reauth.code_hash, account)
      end
    end)
  end

  # The account may be gone by now if another confirmation of the same person finished first:
  # that request is the answer. The insert runs in a savepoint so a vanished account does not
  # abort the transaction.
  defp new_profile_request(account) do
    result =
      insert(
        %{
          "kind" => "erasure",
          "channel" => "profile",
          "contact_email" => account.email,
          "locale" => account.locale
        },
        [account_id: account.id, account_hash: ErasedAccount.hash(account.id)],
        mode: :savepoint
      )

    case result do
      {:ok, request} ->
        request

      {:error, _reason} ->
        latest_for_hash(ErasedAccount.hash(account.id)) || Repo.rollback(:account_unavailable)
    end
  end

  defp latest_for_hash(hash) do
    Repo.one(
      from(r in PrivacyRequest,
        where: r.account_hash == ^hash and r.kind == "erasure",
        order_by: [desc: r.inserted_at],
        limit: 1
      )
    )
  end

  defp spent(code_hash, account) do
    case Repo.one(
           from(u in PrivacyReauthUse,
             join: r in PrivacyRequest,
             on: r.id == u.request_id,
             where: u.code_hash == ^code_hash,
             select: r
           )
         ) do
      %PrivacyRequest{account_hash: hash} = request ->
        if hash == ErasedAccount.hash(account.id), do: request, else: Repo.rollback(:reauth_used)

      nil ->
        Repo.rollback(:reauth_used)
    end
  end

  defp profile_request(account, reauth) do
    verification = %{
      "method" => "google_reauth",
      "prompt" => "select_account",
      "auth_time" => reauth[:auth_time]
    }

    serialize_open(account.id)
    request = open_erasure(account.id) || new_profile_request(account)
    request = Repo.one!(from(r in PrivacyRequest, where: r.id == ^request.id, lock: "FOR UPDATE"))

    if request.status == "received" do
      request
      |> Ecto.Changeset.change(
        status: "verified",
        verification_method: "google_reauth",
        verified_at: now(),
        verification: verification,
        account_hash: ErasedAccount.hash(account.id)
      )
      |> Repo.update!()
    else
      request
    end
  end

  @doc """
  A request an admin registers, usually received by mail, with its original date.
  `contact_email` is where to answer, which may be a representative's; `account_email` names the
  account the request is about. With both an id and an address, they must name the same account.
  """
  def register(attrs) do
    attrs = Map.new(attrs)

    with {:ok, account} <- match_account(attrs) do
      Repo.transaction(fn -> register_locked(attrs, account) end)
    end
  end

  defp register_locked(attrs, nil), do: insert_registered(attrs, nil, [])

  defp register_locked(attrs, account) do
    serialize_open(account.id)

    if attrs["kind"] == "erasure" and open_erasure(account.id),
      do: Repo.rollback(:erasure_already_open)

    insert_registered(attrs, account.email,
      account_id: account.id,
      account_hash: ErasedAccount.hash(account.id)
    )
  end

  defp insert_registered(attrs, account_email, server) do
    attrs
    |> Map.take(~w(kind received_at due_at contact_email notes locale))
    |> Map.merge(%{
      "channel" => attrs["channel"] || "email",
      "subject_email" => present(attrs["account_email"]) || account_email
    })
    |> insert(server, mode: :savepoint)
    |> case do
      {:ok, request} -> request
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  # Taken before looking for an open erasure of the account and inserting one, so two of them
  # never race into the unique index and abort their transaction.
  defp serialize_open(nil), do: :ok

  defp serialize_open(account_id) do
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["privacy-open:" <> account_id])
    :ok
  end

  defp present(value) when is_binary(value),
    do: if(String.trim(value) == "", do: nil, else: value)

  defp present(_value), do: nil

  defp match_account(attrs) do
    by_id = present(attrs["account_id"])
    email = present(attrs["account_email"])

    case {by_id && account_by_id(by_id), email && account_by_email(email)} do
      {{:error, _} = error, _} -> error
      {nil, by_email} -> {:ok, by_email}
      {{:ok, account}, nil} when is_nil(email) -> {:ok, account}
      {{:ok, account}, %Account{id: id}} when id == account.id -> {:ok, account}
      {{:ok, _account}, _other} -> {:error, :identity_conflict}
    end
  end

  defp account_by_id(id) do
    case Accounts.get_account(id) do
      %Account{} = account -> {:ok, account}
      nil -> {:error, {:validation, %{account_id: ["does not exist"]}}}
    end
  end

  defp account_by_email(email),
    do: Repo.get_by(Account, email: PrivacyRequest.normalize_email(email))

  @doc """
  Names the account of a request registered without one, before it is restricted. The account's
  address must match the one the request named, when it named one.
  """
  def link_account(%PrivacyRequest{id: id}, attrs) do
    Repo.transaction(fn ->
      request = lock(id)

      with :ok <- linkable(request),
           {:ok, %Account{} = account} <- match_account(Map.new(attrs)),
           :ok <- same_subject(request, account),
           :ok <- serialize_open(account.id),
           nil <- (request.kind == "erasure" && open_erasure(account.id)) || nil do
        link(request, account)
      else
        {:ok, nil} -> Repo.rollback({:validation, %{account_email: ["does not exist"]}})
        %PrivacyRequest{} -> Repo.rollback(:erasure_already_open)
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp link(request, account) do
    request
    |> Ecto.Changeset.change(account_id: account.id, account_hash: ErasedAccount.hash(account.id))
    |> Ecto.Changeset.unique_constraint(:account_id,
      name: :privacy_requests_one_open_erasure_index
    )
    |> Repo.update()
    |> case do
      {:ok, linked} -> linked
      {:error, _changeset} -> Repo.rollback(:erasure_already_open)
    end
  end

  defp linkable(%{account_id: id}) when not is_nil(id), do: {:error, :account_already_linked}
  defp linkable(%{status: status}) when status in ~w(received verified), do: :ok
  defp linkable(_request), do: {:error, :invalid_transition}

  defp same_subject(%{subject_email: nil}, _account), do: :ok

  defp same_subject(%{subject_email: email}, account),
    do: if(email == account.email, do: :ok, else: {:error, :identity_conflict})

  defp insert(attrs, server \\ [], opts \\ []) do
    case bad_times(attrs) do
      [] -> insert_checked(attrs, server, opts)
      fields -> {:error, {:validation, Map.new(fields, &{&1, ["is invalid"]})}}
    end
  end

  defp bad_times(attrs) do
    for {field, key} <- [received_at: "received_at", due_at: "due_at"],
        attrs[key] not in [nil, ""] and parse_time(attrs[key]) == nil,
        do: field
  end

  defp insert_checked(attrs, server, opts) do
    received_at = parse_time(attrs["received_at"]) || now()
    kind = attrs["kind"]
    known? = kind in PrivacyRequest.kinds()

    attrs =
      Map.merge(attrs, %{
        "reference" => reference(),
        "received_at" => received_at,
        "due_at" =>
          parse_time(attrs["due_at"]) || if(known?, do: Deadlines.default_due(kind, received_at))
      })

    server =
      Keyword.put(server, :ack_due_at, if(known?, do: Deadlines.ack_due(kind, received_at)))

    %PrivacyRequest{}
    |> PrivacyRequest.create_changeset(attrs)
    |> Ecto.Changeset.change(server)
    |> Repo.insert(opts)
    |> case do
      {:error, %Ecto.Changeset{errors: [reference: _]}} ->
        insert_checked(Map.delete(attrs, "reference"), server, opts)

      other ->
        other
    end
  end

  defp parse_time(%DateTime{} = t), do: DateTime.truncate(t, :second)

  defp parse_time(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, t, _} -> DateTime.truncate(t, :second)
      _ -> nil
    end
  end

  defp parse_time(_value), do: nil

  def open_erasure(account_id) do
    Repo.one(
      from(r in PrivacyRequest,
        where:
          r.account_id == ^account_id and r.kind == "erasure" and
            r.status in ^PrivacyRequest.open_statuses()
      )
    )
  end

  def erasure_open?(account_id), do: not is_nil(open_erasure(account_id))

  def get(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> Repo.get(PrivacyRequest, uuid)
      :error -> nil
    end
  end

  @doc "`match`: whether the request names an account, and that account's state, for admins only."
  def match(%PrivacyRequest{account_id: nil}), do: %{status: "none"}

  def match(%PrivacyRequest{account_id: id}) do
    case Repo.get(Account, id) do
      nil -> %{status: "none"}
      %Account{is_active: true} -> %{status: "one", account_id: id}
      %Account{} -> %{status: "disabled", account_id: id}
    end
  end

  def list(params) do
    query =
      from(r in PrivacyRequest)
      |> filter(:status, params["status"])
      |> filter(:kind, params["kind"])
      |> filter(:overdue, params["overdue"])
      |> filter(:account_id, params["account_id"])

    Listing.paginate(query, params, [:received_at, :due_at, :updated_at], :received_at,
      default_dir: :desc
    )
  end

  defp filter(query, _field, value) when value in [nil, ""], do: query

  defp filter(query, :status, "open"),
    do: where(query, [r], r.status in ^PrivacyRequest.open_statuses())

  defp filter(query, :status, value), do: where(query, [r], r.status == ^value)
  defp filter(query, :kind, value), do: where(query, [r], r.kind == ^value)

  defp filter(query, :account_id, value) do
    case Ecto.UUID.cast(value) do
      {:ok, id} -> where(query, [r], r.account_id == ^id)
      :error -> where(query, false)
    end
  end

  defp filter(query, :overdue, "true") do
    now = now()

    late_tasks =
      from(t in PrivacyRequestTask,
        where: t.status not in ~w(done not_applicable) and t.due_at < ^now,
        select: t.request_id
      )

    late =
      dynamic(
        [r],
        (r.ack_due_at < ^now and is_nil(r.receipt_sent_at)) or
          (r.status == "needs_review" and r.review_due_at < ^now) or
          r.id in subquery(late_tasks)
      )

    late = dynamic([r], ^late or (r.due_at < ^now and ^unanswered()))
    query |> where([r], r.status in ^PrivacyRequest.open_statuses()) |> where(^late)
  end

  defp filter(query, :overdue, _value), do: query

  # `answer_covers?/1`, in SQL.
  defp unanswered do
    dynamic(
      [r],
      is_nil(r.answered_at) or
        r.answered_at <
          fragment(
            "date_trunc('minute', GREATEST(?, (SELECT max((d.value->>'decided_at')::timestamp) FROM jsonb_each(?->'review') d)))",
            r.executed_at,
            r.results
          )
    )
  end

  @doc "Which milestones of an open request are late: acknowledgement, answer, review, tasks."
  def late(%PrivacyRequest{} = request, now \\ DateTime.utc_now()) do
    if request.status in PrivacyRequest.open_statuses() do
      [
        {"acknowledgement", request.ack_due_at, request.receipt_sent_at},
        {"answer", request.due_at, if(answer_covers?(request), do: request.answered_at)},
        {"review", request.status == "needs_review" && request.review_due_at, nil}
      ]
      |> Enum.filter(fn {_name, due, done} ->
        due && is_nil(done) && DateTime.compare(due, now) == :lt
      end)
      |> Enum.map(&elem(&1, 0))
      |> Kernel.++(if late_tasks?(request.id, now), do: ["tasks"], else: [])
    else
      []
    end
  end

  defp late_tasks?(id, now) do
    Repo.exists?(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^id and t.status not in ~w(done not_applicable) and t.due_at < ^now
      )
    )
  end

  @doc "Open requests about the same person: same account, contact address or named address."
  def duplicates(%PrivacyRequest{} = request) do
    emails = Enum.reject([request.contact_email, request.subject_email], &is_nil/1)

    same =
      Enum.reduce(emails, dynamic(false), fn email, acc ->
        dynamic([r], ^acc or r.contact_email == ^email or r.subject_email == ^email)
      end)

    same =
      if request.account_id,
        do: dynamic([r], ^same or r.account_id == ^request.account_id),
        else: same

    Repo.aggregate(
      from(r in PrivacyRequest,
        where: r.id != ^request.id and r.status in ^PrivacyRequest.open_statuses(),
        where: ^same
      ),
      :count
    )
  end

  @doc "Records how identity was checked. Only a received request can be verified."
  def verify(%PrivacyRequest{id: id}, method, note) do
    locked(id, fn request ->
      cond do
        request.status != "received" ->
          {:error, :invalid_transition}

        method not in PrivacyRequest.methods() ->
          {:error, {:validation, %{method: ["is invalid"]}}}

        not is_binary(note) or String.trim(note) == "" ->
          {:error, {:validation, %{note: ["can't be blank"]}}}

        true ->
          request
          |> Ecto.Changeset.change(
            status: "verified",
            verification_method: method,
            verified_at: now(),
            verification: %{"method" => method}
          )
          |> Ecto.Changeset.put_change(
            :notes,
            append(request.notes, "verification: " <> String.slice(note, 0, 1000))
          )
          |> Repo.update()
      end
    end)
  end

  @doc """
  A verified erasure that names no account: the systems that could still hold the person's data
  get a task each, and the request moves on to be answered as having no account.
  """
  def without_account(%PrivacyRequest{id: id}) do
    locked(id, fn request ->
      cond do
        request.kind != "erasure" or request.status != "verified" -> {:error, :invalid_transition}
        request.account_id -> {:error, :account_already_linked}
        true -> close_without_account(request)
      end
    end)
  end

  defp close_without_account(request) do
    {:ok, request} =
      request
      |> Ecto.Changeset.change(
        status: "executed",
        executed_at: now(),
        results: %{"profile" => %{"count" => 0, "action" => "not_found"}}
      )
      |> Repo.update()

    Tasks.create_without_account(request)
    {:ok, request}
  end

  @doc """
  The acknowledgement (`receipt`), the final answer (`answer`), or one message that was `both`,
  sent outside Stabileo: when it really left, between the reception and now, however late.
  Recording one again corrects it. The acknowledgement of a cancellation or a withdrawal is the
  identification code, so `code` has to be the one that message carried.
  """
  def record_delivery(%PrivacyRequest{id: id}, kind, at, channel, code \\ nil)
      when kind in [:receipt, :answer, :both] do
    locked(id, fn request ->
      at = parse_time(at)

      cond do
        request.status in @closed ->
          {:error, :request_closed}

        at == nil ->
          {:error, {:validation, %{at: ["is invalid"]}}}

        kind != :answer and contract?(request) and not same_code?(request, code) ->
          {:error, {:validation, %{code: ["must be the code the message carried"]}}}

        true ->
          request |> PrivacyRequest.delivery_changeset(kind, at, channel) |> Repo.update()
      end
    end)
  end

  defp contract?(%{kind: kind}), do: kind in @public_kinds

  defp same_code?(%{reference: reference}, code),
    do: is_binary(code) and String.upcase(String.trim(code)) == reference

  @doc """
  What a cancellation or a withdrawal met after its term. Recording it later settles what was
  missing, never the delay, which stays after closure too.
  """
  def delays(%PrivacyRequest{} = request) do
    for {name, due, done} <- [
          {"acknowledgement", request.ack_due_at, request.receipt_sent_at},
          {"answer", request.due_at, request.answered_at}
        ],
        contract?(request) and due != nil and done != nil,
        DateTime.compare(done, due) == :gt,
        do: name
  end

  def update(%PrivacyRequest{id: id}, attrs) do
    locked(id, fn request ->
      attrs = Map.new(attrs)

      if attrs["due_at"] not in [nil, ""] and parse_time(attrs["due_at"]) == nil,
        do: {:error, {:validation, %{due_at: ["is invalid"]}}},
        else: request |> PrivacyRequest.admin_changeset(attrs) |> Repo.update()
    end)
  end

  @doc """
  Closes a request with a typed code. Every closure needs the answer recorded first, that of a
  cancellation or a withdrawal its acknowledgement as well, and one that
  says something was done needs an answer sent after the last thing that was done. An erasure
  closes as `done` or `no_account` only once executed, with every task closed and in the register
  that a restored backup is compared with; a restricted or partly erased one cannot be rejected or
  cancelled.
  """
  def close(%PrivacyRequest{id: id}, code, reason) do
    locked(id, fn request ->
      with :ok <- closable(request, code),
           :ok <- acknowledged(request),
           :ok <- answered(request, code) do
        request
        |> Ecto.Changeset.change(
          status: closed_status(code),
          closing_code: code,
          closing_reason: reason && String.slice(String.trim(reason), 0, 500),
          closed_at: now()
        )
        |> Repo.update()
      end
    end)
  end

  defp closable(%{status: status}, _code) when status in @closed, do: {:error, :request_closed}

  defp closable(_request, code) when not is_binary(code),
    do: {:error, {:validation, %{code: ["can't be blank"]}}}

  defp closable(request, code) do
    cond do
      code not in PrivacyRequest.closing_codes() ->
        {:error, {:validation, %{code: ["is invalid"]}}}

      request.kind == "erasure" ->
        erasure_closable(request, code)

      true ->
        :ok
    end
  end

  defp erasure_closable(request, code) when code in ~w(done no_account) do
    cond do
      request.status != "executed" ->
        {:error, :invalid_transition}

      code == "done" and request.results["profile"]["action"] == "not_found" ->
        {:error, :invalid_transition}

      code == "no_account" and request.results["profile"]["action"] != "not_found" ->
        {:error, :invalid_transition}

      not Tasks.all_closed?(request.id) ->
        {:error, :tasks_pending}

      Ledger.coverage(request) in ~w(missing unconfirmed) ->
        {:error, :register_pending}

      true ->
        :ok
    end
  end

  defp erasure_closable(%{status: status}, _code) when status in ~w(received verified), do: :ok
  defp erasure_closable(_request, _code), do: {:error, :invalid_transition}

  defp acknowledged(%{receipt_sent_at: nil} = request),
    do: if(contract?(request), do: {:error, :receipt_missing}, else: :ok)

  defp acknowledged(_request), do: :ok

  defp answered(%{answered_at: nil}, _code), do: {:error, :answer_missing}

  defp answered(request, code) when code in ~w(done no_account),
    do: if(answer_covers?(request), do: :ok, else: {:error, :answer_before_action})

  defp answered(_request, _code), do: :ok

  # A refusal or a duplicate is answered without doing anything; an erasure, after its last step,
  # to the minute, which is what mail clients show.
  defp answer_covers?(%{answered_at: nil}), do: false

  defp answer_covers?(request) do
    case last_action(request) do
      nil -> true
      at -> DateTime.compare(request.answered_at, at) != :lt
    end
  end

  defp last_action(%{executed_at: nil}), do: nil

  defp last_action(request) do
    decided =
      for {_code, %{"decided_at" => iso}} <- request.results["review"] || %{},
          {:ok, at, _} <- [DateTime.from_iso8601(iso)],
          do: at

    %{Enum.max([request.executed_at | decided], DateTime) | second: 0}
  end

  defp closed_status(code) when code in ~w(done no_account), do: "closed"
  defp closed_status("withdrawn_by_requester"), do: "cancelled"
  defp closed_status(_code), do: "rejected"

  defp locked(id, fun) do
    Repo.transaction(fn ->
      case fun.(lock(id)) do
        {:ok, result} -> result
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp lock(id) do
    Repo.one(from(r in PrivacyRequest, where: r.id == ^id, lock: "FOR UPDATE")) ||
      Repo.rollback(:not_found)
  end

  @doc """
  Forgets, for requests closed more than `days` ago, everything typed by people: addresses,
  notes, the closing text, the free text of review decisions and of tasks. Each request goes with
  its tasks in one transaction, and one that fails is left whole for the next run without
  stopping the others. A request marked as purged whose tasks still have notes is purged again.
  """
  def purge_identifiers(days) do
    cutoff = DateTime.add(now(), -days * 86_400)

    cutoff
    |> purgeable()
    |> select([r], r.id)
    |> Repo.all()
    |> Enum.count(&purge_one(&1, cutoff))
  end

  defp purgeable(cutoff) do
    with_notes = from(t in PrivacyRequestTask, where: not is_nil(t.note), select: t.request_id)

    from(r in PrivacyRequest,
      where: r.status in ^@closed and r.closed_at < ^cutoff,
      where: is_nil(r.identifiers_purged_at) or r.id in subquery(with_notes)
    )
  end

  defp purge_one(id, cutoff) do
    {:ok, purged?} =
      Repo.transaction(fn ->
        # Two statements: what the lock waited for is only visible to the one after it.
        lock = from(r in PrivacyRequest, where: r.id == ^id, lock: "FOR UPDATE SKIP LOCKED")

        with %PrivacyRequest{} <- Repo.one(lock),
             %PrivacyRequest{} = request <- Repo.one(where(purgeable(cutoff), id: ^id)) do
          forget(request)
        else
          nil -> false
        end
      end)

    purged?
  rescue
    error ->
      Logger.error("privacy purge of #{id} failed: #{Exception.message(error)}")
      false
  end

  defp forget(request) do
    request
    |> Ecto.Changeset.change(
      contact_email: nil,
      subject_email: nil,
      notes: nil,
      closing_reason: nil,
      results: forget_review_notes(request.results),
      identifiers_purged_at: request.identifiers_purged_at || now()
    )
    |> Repo.update!()

    Repo.update_all(from(t in PrivacyRequestTask, where: t.request_id == ^request.id),
      set: [note: nil]
    )

    true
  end

  defp forget_review_notes(%{"review" => review} = results) when is_map(review),
    do: %{results | "review" => Map.new(review, fn {k, v} -> {k, Map.delete(v, "note")} end)}

  defp forget_review_notes(results), do: results

  defp append(nil, text), do: text
  defp append(notes, text), do: notes <> "\n" <> text

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
