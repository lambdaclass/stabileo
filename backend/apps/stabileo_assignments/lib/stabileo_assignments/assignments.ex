defmodule StabileoAssignments.Assignments do
  @moduledoc false

  import Ecto.Query

  alias StabileoRepo.{AccountLock, Features, Listing, Repo}
  alias StabileoRepo.Schemas.{Account, Assignment, AssignmentAttempt}

  @max_assignments 100
  @retention_days 365
  @code_alphabet ~c"23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
  @sortable [:inserted_at, :updated_at, :title, :opens_at, :closes_at]
  @attempt_sortable [:started_at, :submitted_at]
  @input ~w(title exercise duration_minutes opens_at closes_at reveal)a

  def limits, do: %{max_assignments: @max_assignments}

  def enabled do
    if Features.assignments_enabled?(), do: :ok, else: {:error, :assignments_disabled}
  end

  def list(%Account{id: account_id}, params, at \\ now()) do
    with :ok <- enabled() do
      query =
        from(a in Assignment, where: a.account_id == ^account_id)
        |> search_title(params["search"])

      with {:ok, {rows, meta}} <- page(query, params, @sortable, :inserted_at, :desc) do
        counts = counts(Enum.map(rows, & &1.id), at)
        {:ok, {Enum.map(rows, &{&1, Map.fetch!(counts, &1.id)}), meta}}
      end
    end
  end

  def get(%Account{} = account, id) do
    with :ok <- enabled(),
         {:ok, assignment} <- fetch(account, id) do
      {:ok, with_counts(assignment)}
    end
  end

  @doc "Counts under an advisory lock on the account, so two creates at once cannot pass the limit."
  def create(%Account{id: account_id}, params, now \\ now(), codes \\ &unused_code/0) do
    with :ok <- enabled() do
      attrs =
        params
        |> attrs()
        |> Map.put_new(:opens_at, nil)
        |> default_opening(now)
        |> Map.put(:account_id, account_id)

      insert_with_code(account_id, attrs, codes, 3)
    end
  end

  # The free-code check runs outside the lock, so a code taken in between is drawn again.
  defp insert_with_code(account_id, attrs, codes, tries) do
    case Repo.transaction(fn -> insert_locked(account_id, Map.put(attrs, :code, codes.())) end) do
      {:ok, assignment} ->
        {:ok, {assignment, %{attempts: 0, submitted: 0}}}

      {:error, %Ecto.Changeset{} = changeset} = error ->
        if tries > 1 and code_taken?(changeset),
          do: insert_with_code(account_id, attrs, codes, tries - 1),
          else: error

      error ->
        error
    end
  end

  defp code_taken?(changeset) do
    Enum.any?(changeset.errors, fn {field, {_, opts}} ->
      field == :code and opts[:constraint] == :unique
    end)
  end

  defp insert_locked(account_id, attrs) do
    AccountLock.share!(account_id)
    Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["assignments:" <> account_id])

    with :ok <- below_limit(account_id),
         {:ok, assignment} <- %Assignment{} |> Assignment.create_changeset(attrs) |> Repo.insert() do
      assignment
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  @doc "Locks the row, so an attempt cannot start between the check for attempts and the new exercise."
  def update(%Account{} = account, id, params) do
    with :ok <- enabled() do
      attrs = params |> attrs() |> default_opening(now())
      Repo.transaction(fn -> update_locked(account, id, attrs) end)
    end
  end

  defp default_opening(%{opens_at: nil} = attrs, now), do: %{attrs | opens_at: now}
  defp default_opening(attrs, _now), do: attrs

  defp update_locked(account, id, attrs) do
    AccountLock.share!(account.id)

    with {:ok, assignment} <- fetch(account, id, lock: true),
         :ok <- exercise_editable(assignment, attrs),
         changeset = Assignment.update_changeset(assignment, attrs),
         :ok <- admission_editable(assignment, changeset),
         {:ok, updated} <- Repo.update(changeset) do
      with_counts(updated)
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  def delete(%Account{} = account, id) do
    with :ok <- enabled() do
      Repo.transaction(fn -> delete_locked(account, id) end)
    end
  end

  defp delete_locked(account, id) do
    AccountLock.share!(account.id)

    case fetch(account, id, lock: true) do
      {:ok, assignment} ->
        attempts = from(t in AssignmentAttempt, where: t.assignment_id == ^assignment.id)
        StabileoAssignments.Exams.finalize_expired(attempts, now())
        {count, submitted} = Repo.delete_all(select(attempts, [t], t.submitted_at))

        {Repo.delete!(assignment),
         %{attempts: count, submitted: Enum.count(submitted, &(not is_nil(&1)))}}

      {:error, reason} ->
        Repo.rollback(reason)
    end
  end

  def attempts(%Account{} = account, id, params) do
    with :ok <- enabled(),
         {:ok, assignment} <- fetch(account, id) do
      StabileoAssignments.Exams.finalize_expired(
        from(t in AssignmentAttempt, where: t.assignment_id == ^assignment.id),
        now()
      )

      query =
        from(t in AssignmentAttempt,
          join: s in assoc(t, :account),
          where: t.assignment_id == ^assignment.id,
          select: {t, s}
        )
        |> search_student(params["search"])

      page(query, params, @attempt_sortable, :started_at, :asc)
    end
  end

  defp page(query, %{"cursor" => cursor} = params, _sortable, _sort, _dir) do
    with {:ok, after_id} <- cursor_id(cursor) do
      remaining = if after_id, do: where(query, [r], r.id > ^after_id), else: query
      {rows, meta} = Listing.paginate(remaining, Map.take(params, ["limit"]), [:id], :id)
      last = if length(rows) == meta.limit, do: List.last(rows)

      id =
        case last do
          nil -> nil
          {row, _account} -> row.id
          row -> row.id
        end

      {:ok,
       {rows,
        Map.merge(meta, %{
          next_cursor: id,
          total: Repo.aggregate(query, :count),
          remaining: Repo.aggregate(remaining, :count)
        })}}
    end
  end

  defp page(query, params, sortable, sort, dir) do
    {:ok, Listing.paginate(query, params, sortable, sort, default_dir: dir)}
  end

  defp cursor_id("start"), do: {:ok, nil}

  defp cursor_id(value) do
    case Ecto.UUID.cast(value) do
      {:ok, id} -> {:ok, id}
      :error -> {:error, :not_found}
    end
  end

  @doc "Deletes, with their attempts, assignments #{@retention_days} days past `closes_at`, or past `inserted_at` without one."
  def purge_expired(%DateTime{} = now) do
    now = DateTime.truncate(now, :second)
    cutoff = DateTime.add(now, -@retention_days, :day)

    {:ok, count} =
      Repo.transaction(fn ->
        ids =
          Repo.all(
            from(a in Assignment,
              where: coalesce(a.closes_at, a.inserted_at) < ^cutoff,
              order_by: a.id,
              lock: "FOR UPDATE",
              select: a.id
            )
          )

        StabileoAssignments.Exams.finalize_expired(AssignmentAttempt, now)

        writable =
          from(t in AssignmentAttempt, where: is_nil(t.submitted_at), select: t.assignment_id)

        {deleted, _} =
          Repo.delete_all(
            from(a in Assignment, where: a.id in ^ids and a.id not in subquery(writable))
          )

        deleted
      end)

    count
  end

  defp admission_editable(%Assignment{reveal: "after_close"} = assignment, changeset) do
    closing = Ecto.Changeset.get_field(changeset, :closes_at)

    extends =
      is_nil(closing) or (assignment.closes_at && DateTime.after?(closing, assignment.closes_at))

    changes_policy = Map.has_key?(changeset.changes, :reveal)

    if (changes_policy or extends) and started?(assignment.id) and
         StabileoAssignments.Exams.reveal_allowed?(assignment, nil, now()),
       do: {:error, :assignment_started},
       else: :ok
  end

  defp admission_editable(%Assignment{reveal: "on_submit"} = assignment, changeset) do
    at = now()

    released =
      Map.has_key?(changeset.changes, :reveal) and
        Repo.all(from(t in AssignmentAttempt, where: t.assignment_id == ^assignment.id))
        |> Enum.any?(&StabileoAssignments.Exams.reveal_allowed?(assignment, &1, at))

    if released, do: {:error, :assignment_started}, else: :ok
  end

  defp admission_editable(_, _), do: :ok

  defp exercise_editable(assignment, attrs) do
    changed? = Map.has_key?(attrs, :exercise) and attrs.exercise != assignment.exercise

    if changed? and started?(assignment.id),
      do: {:error, :assignment_started},
      else: :ok
  end

  defp started?(assignment_id),
    do: Repo.exists?(from(t in AssignmentAttempt, where: t.assignment_id == ^assignment_id))

  defp fetch(%Account{id: account_id}, id, opts \\ []) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         query = from(a in Assignment, where: a.id == ^uuid and a.account_id == ^account_id),
         query = if(opts[:lock], do: lock(query, "FOR UPDATE"), else: query),
         %Assignment{} = assignment <- Repo.one(query) do
      {:ok, assignment}
    else
      _ -> {:error, :not_found}
    end
  end

  defp with_counts(assignment),
    do: {assignment, Map.fetch!(counts([assignment.id], now()), assignment.id)}

  defp counts(ids, at) do
    StabileoAssignments.Exams.finalize_expired(
      from(t in AssignmentAttempt, where: t.assignment_id in ^ids),
      at
    )

    found =
      from(t in AssignmentAttempt,
        where: t.assignment_id in ^ids,
        group_by: t.assignment_id,
        select:
          {t.assignment_id,
           %{attempts: count(t.id), submitted: filter(count(t.id), not is_nil(t.submitted_at))}}
      )
      |> Repo.all()
      |> Map.new()

    Map.new(ids, &{&1, Map.get(found, &1, %{attempts: 0, submitted: 0})})
  end

  defp attrs(params) do
    for key <- @input, {:ok, value} <- [Map.fetch(params, Atom.to_string(key))], into: %{} do
      {key, value}
    end
  end

  defp below_limit(account_id) do
    count = Repo.aggregate(from(a in Assignment, where: a.account_id == ^account_id), :count)
    if count < @max_assignments, do: :ok, else: {:error, :assignment_limit_reached}
  end

  defp unused_code do
    code = generate_code()

    if Repo.exists?(from(a in Assignment, where: a.code == ^code)),
      do: unused_code(),
      else: code
  end

  defp generate_code do
    <<bits::bitstring-size(50), _::bitstring>> = :crypto.strong_rand_bytes(7)
    for <<i::5 <- bits>>, into: "", do: <<Enum.at(@code_alphabet, i)>>
  end

  defp search_title(query, term) when is_binary(term) and term != "",
    do: where(query, [a], ilike(a.title, ^like(term)))

  defp search_title(query, _term), do: query

  defp search_student(query, term) when is_binary(term) and term != "" do
    pattern = like(term)
    where(query, [_t, s], ilike(s.name, ^pattern) or ilike(s.email, ^pattern))
  end

  defp search_student(query, _term), do: query

  defp like(term), do: "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
