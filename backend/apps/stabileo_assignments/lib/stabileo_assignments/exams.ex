defmodule StabileoAssignments.Exams do
  @moduledoc "Nothing here grades: answers and `client_score` are stored as the browser sends them."

  import Ecto.Query

  alias StabileoAssignments.Assignments
  alias StabileoRepo.{AccountLock, Repo}
  alias StabileoRepo.Schemas.{Account, Assignment, AssignmentAttempt}

  @grace_seconds 30

  def grace_seconds, do: @grace_seconds

  def exam(%Account{id: account_id}, code) do
    with :ok <- Assignments.enabled(),
         {:ok, {assignment, owner}} <- by_code(code) do
      Repo.transaction(fn -> read_exam(assignment, owner, account_id) end)
    end
  end

  defp read_exam(assignment, owner, account_id) do
    case attempt_for(assignment.id, account_id) do
      nil when owner.is_active -> {assignment, owner, nil}
      nil -> Repo.rollback(:not_found)
      attempt -> {assignment, owner, finalize_read(attempt, now())}
    end
  end

  @doc """
  Returns the account's attempt, creating it if the window is open. Two starts at once return the
  same row: the insert does nothing on the unique index and the row is read back.
  """
  def start(%Account{id: account_id}, code, now \\ nil) do
    with :ok <- Assignments.enabled() do
      Repo.transaction(fn -> start_locked(account_id, code, now) end)
    end
  end

  defp start_locked(account_id, code, now) do
    AccountLock.share!(account_id)

    with {:ok, {assignment, owner}} <- by_code(code, lock: true),
         {:ok, attempt} <- existing_or_new(assignment, owner, account_id, now) do
      {attempt, assignment}
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  def get(%Account{} = account, id) do
    with :ok <- Assignments.enabled() do
      Repo.transaction(fn -> read_locked(account, id) end)
    end
  end

  def student_response({attempt, assignment}, clock) do
    Repo.transaction(fn ->
      with {:ok, {current, _owner}} when current.id == assignment.id <-
             by_code(assignment.code, lock: true),
           %{id: id} = latest when id == attempt.id <- attempt_for(current.id, attempt.account_id) do
        at = clock.()
        StabileoAssignments.AssignmentJSON.attempt({finalize_read(latest, at), current}, at)
      else
        _ -> Repo.rollback(:not_found)
      end
    end)
  end

  defp read_locked(account, id) do
    case fetch(account, id, lock: true) do
      {:ok, attempt} -> {finalize_read(attempt, now()), attempt.assignment}
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  @doc "Accepted until `deadline_at` plus the grace, and never after the submit."
  def save_answers(%Account{} = account, id, params, now \\ nil) do
    with :ok <- Assignments.enabled(),
         {:ok, answers} <- required_answers(params) do
      locked_write(
        account,
        id,
        now,
        params["revision"],
        fn attempt, _at -> AssignmentAttempt.answers_changeset(attempt, %{answers: answers}) end
      )
    end
  end

  @doc "`answers` is optional: without it the last autosave is what gets submitted."
  def submit(%Account{} = account, id, params, now \\ nil) do
    with :ok <- Assignments.enabled() do
      attrs = Map.take(params, ["answers", "client_score"])

      locked_write(
        account,
        id,
        now,
        params["revision"],
        &AssignmentAttempt.submit_changeset(&1, attrs, &2)
      )
    end
  end

  def status(%Assignment{} = assignment, now) do
    cond do
      DateTime.compare(now, assignment.opens_at) == :lt -> "upcoming"
      closed_window?(assignment, now) -> "closed"
      true -> "open"
    end
  end

  def closed?(%AssignmentAttempt{} = attempt, now) do
    not is_nil(attempt.submitted_at) or
      DateTime.compare(now, DateTime.add(attempt.deadline_at, @grace_seconds)) == :gt
  end

  def reveal_allowed?(%Assignment{reveal: "on_submit"}, attempt, now), do: closed?(attempt, now)

  def reveal_allowed?(%Assignment{reveal: "after_close", closes_at: nil}, _attempt, _now),
    do: false

  def reveal_allowed?(%Assignment{reveal: "after_close"} = assignment, _attempt, now),
    do: DateTime.compare(now, DateTime.add(last_write(assignment), @grace_seconds)) == :gt

  # closes_at can move earlier after attempts started; their deadlines do not move with it.
  defp last_write(%Assignment{id: id, closes_at: closes_at}) do
    open =
      Repo.one(
        from(t in AssignmentAttempt,
          where: t.assignment_id == ^id and is_nil(t.submitted_at),
          select: max(t.deadline_at)
        )
      )

    if open && DateTime.compare(open, closes_at) == :gt, do: open, else: closes_at
  end

  # An owner whose erasure is under way keeps the attempts already started; nobody starts a new one.
  defp existing_or_new(assignment, owner, account_id, now) do
    case attempt_for(assignment.id, account_id) do
      %AssignmentAttempt{} = attempt -> {:ok, finalize_read(attempt, now || now())}
      nil when owner.is_active -> insert(assignment, account_id, now || now())
      nil -> {:error, :not_found}
    end
  end

  defp attempt_for(assignment_id, account_id) do
    Repo.one(
      from(t in AssignmentAttempt,
        where: t.assignment_id == ^assignment_id and t.account_id == ^account_id,
        lock: "FOR UPDATE"
      )
    )
  end

  defp finalize_read(attempt, at) do
    if is_nil(attempt.submitted_at) and closed?(attempt, at) do
      attempt
      |> Ecto.Changeset.change(submitted_at: attempt.deadline_at, revision: attempt.revision + 1)
      |> Repo.update!()
    else
      attempt
    end
  end

  defp insert(assignment, account_id, now) do
    seed = seed()

    with :ok <- window_open(assignment, now),
         true <- Assignment.usable_variant?(assignment.exercise, seed),
         {:ok, _} <-
           %AssignmentAttempt{}
           |> AssignmentAttempt.start_changeset(%{
             assignment_id: assignment.id,
             account_id: account_id,
             seed: seed,
             started_at: now,
             deadline_at: deadline(assignment, now)
           })
           |> Repo.insert(on_conflict: :nothing, conflict_target: [:assignment_id, :account_id]) do
      {:ok, Repo.get_by!(AssignmentAttempt, assignment_id: assignment.id, account_id: account_id)}
    else
      false -> {:error, {:validation, %{exercise: ["cannot be opened"]}}}
      error -> error
    end
  end

  defp window_open(assignment, now) do
    case status(assignment, now) do
      "open" -> :ok
      "upcoming" -> {:error, :assignment_not_open}
      "closed" -> {:error, :assignment_closed}
    end
  end

  defp closed_window?(%Assignment{closes_at: nil}, _now), do: false

  defp closed_window?(%Assignment{closes_at: closes_at}, now),
    do: DateTime.compare(now, closes_at) != :lt

  defp deadline(%Assignment{duration_minutes: minutes, closes_at: closes_at}, now) do
    by_duration = DateTime.add(now, minutes, :minute)

    if closes_at && DateTime.compare(closes_at, by_duration) == :lt,
      do: closes_at,
      else: by_duration
  end

  defp seed do
    <<seed::unsigned-32>> = :crypto.strong_rand_bytes(4)
    seed
  end

  defp locked_write(account, id, now, revision, changeset) do
    Repo.transaction(fn ->
      AccountLock.share!(account.id)

      with {:ok, attempt} <- fetch(account, id, lock: true),
           at = now || now(),
           :ok <- writable(attempt, at),
           :ok <- check_revision(attempt, revision),
           {:ok, saved} <-
             attempt
             |> changeset.(at)
             |> Ecto.Changeset.put_change(:revision, revision + 1)
             |> Repo.update() do
        {saved, attempt.assignment}
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp check_revision(%{revision: revision}, revision) when is_integer(revision), do: :ok
  defp check_revision(_, revision) when is_integer(revision), do: {:error, :stale_revision}

  defp check_revision(_, _),
    do: {:error, {:validation, %{revision: ["must be the last acknowledged revision"]}}}

  def finalize_expired(query, now) do
    cutoff = DateTime.add(now, -@grace_seconds)

    from(t in query,
      where: is_nil(t.submitted_at) and t.deadline_at < ^cutoff,
      update: [set: [submitted_at: t.deadline_at, updated_at: ^now], inc: [revision: 1]]
    )
    |> Repo.update_all([])
  end

  defp writable(%AssignmentAttempt{submitted_at: %DateTime{}}, _now),
    do: {:error, :attempt_submitted}

  defp writable(attempt, now),
    do: if(closed?(attempt, now), do: {:error, :attempt_closed}, else: :ok)

  defp required_answers(%{"answers" => answers}), do: {:ok, answers}
  defp required_answers(_params), do: {:error, {:validation, %{answers: ["can't be blank"]}}}

  defp owner_reachable,
    do: dynamic([owner: o], o.is_active or not is_nil(o.restricted_at))

  defp by_code(code, opts \\ [])

  defp by_code(code, opts) when is_binary(code) do
    query =
      from(a in Assignment,
        join: o in assoc(a, :account),
        as: :owner,
        where: a.code == ^String.upcase(code),
        where: ^owner_reachable(),
        select: {a, o}
      )

    query = if opts[:lock], do: lock(query, "FOR SHARE OF a0"), else: query

    case Repo.one(query) do
      {assignment, owner} -> {:ok, {assignment, owner}}
      nil -> {:error, :not_found}
    end
  end

  defp by_code(_code, _opts), do: {:error, :not_found}

  defp fetch(%Account{id: account_id}, id, opts) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         query =
           from(t in AssignmentAttempt,
             join: a in assoc(t, :assignment),
             join: o in assoc(a, :account),
             as: :owner,
             where: t.id == ^uuid and t.account_id == ^account_id,
             where: ^owner_reachable(),
             preload: [assignment: a]
           ),
         query = if(opts[:lock], do: lock(query, "FOR UPDATE OF a0"), else: query),
         %AssignmentAttempt{} = attempt <- Repo.one(query) do
      {:ok, attempt}
    else
      _ -> {:error, :not_found}
    end
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
