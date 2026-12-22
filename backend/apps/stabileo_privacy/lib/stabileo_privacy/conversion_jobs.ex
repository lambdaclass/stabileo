defmodule StabileoPrivacy.ConversionJobs do
  @moduledoc """
  The advertising conversion jobs that carry one account, read event by event with each worker's
  own argument shape. An event is the account's when an identifier derived from the account id
  names it. An event that only shares the email hash, or shares it while naming another account,
  is a conflict and waits for a review: an address can belong to two accounts at different times.

  Every write is conditional on the state the job was read in, so a job a worker took in between
  is reported as in flight and never rewritten under it. Executing a job is not delivering it:
  the request keeps the job ids and settles them once the worker is done.
  """

  import Ecto.Query

  alias StabileoRepo.Repo

  @meta "StabileoMarketing.Workers.MetaConversionSender"
  @tiktok "StabileoMarketing.Workers.TikTokConversionSender"
  @x "StabileoMarketing.Workers.XConversionSender"
  @workers [@meta, @tiktok, @x]
  @waiting ~w(available scheduled retryable)
  @finished ~w(completed discarded cancelled)
  @redacted %{"redacted" => "privacy"}

  def platform(@meta), do: "meta"
  def platform(@tiktok), do: "tiktok"
  def platform(@x), do: "x"

  @doc "Event ids and hashes as `StabileoMarketing.Conversions` computes them for this account."
  def identifiers(account_id, email) do
    id_hash = hash(account_id)

    %{
      event_ids: [id_hash, "first_save-" <> id_hash],
      external_id: id_hash,
      email: if(is_binary(email), do: email |> String.trim() |> String.downcase() |> hash())
    }
  end

  @doc """
  `%{own: [job], mixed: [job], conflict: [job]}` for the account, any state. `own` jobs carry only
  the account's events, `mixed` ones also other accounts' events, `conflict` ones at least one event
  matched by the email hash alone.
  """
  def find(account_id, email) do
    ids = identifiers(account_id, email)

    from(j in Oban.Job,
      where: j.worker in ^@workers,
      where: ^candidate_filter(ids),
      select: %{id: j.id, worker: j.worker, state: j.state, args: j.args}
    )
    |> Repo.all()
    |> Enum.reduce(%{own: [], mixed: [], conflict: []}, fn job, acc ->
      case ownership(job, ids) do
        :none -> acc
        kind -> Map.update!(acc, kind, &[job | &1])
      end
    end)
  end

  @doc "Counts by platform and state for own jobs, and how many jobs are mixed or in conflict."
  def summary(%{own: own, mixed: mixed, conflict: conflict}) do
    %{own: count_by(own), mixed: length(mixed), conflict: length(conflict)}
  end

  defp count_by(jobs) do
    Enum.reduce(jobs, %{}, fn job, acc ->
      Map.update(
        acc,
        platform(job.worker),
        %{job.state => 1},
        &Map.update(&1, job.state, 1, fn n -> n + 1 end)
      )
    end)
  end

  @doc """
  Cancels the account's waiting jobs, removes its events from mixed jobs and replaces the args and
  errors of its finished ones. Conflicts are left for the review. Answers, per platform, what was
  cancelled, what a provider had already accepted, and which job ids were executing.
  """
  def cancel_and_scrub(account_id, email) do
    %{own: own, mixed: mixed, conflict: conflict} = found = find(account_id, email)
    hook(:read, found)
    ids = identifiers(account_id, email)
    now = DateTime.utc_now()

    {waiting, rest} = Enum.split_with(own, &(&1.state in @waiting))
    {finished, executing} = Enum.split_with(rest, &(&1.state in @finished))

    cancelled =
      conditional(waiting, @waiting,
        state: "cancelled",
        cancelled_at: now,
        args: @redacted,
        errors: [],
        meta: %{}
      )

    scrubbed = conditional(finished, @finished, args: @redacted, errors: [], meta: %{})

    moved = (waiting -- cancelled) ++ (finished -- scrubbed)
    {isolated, mixed_in_flight} = isolate(mixed, ids)

    in_flight = executing ++ moved ++ mixed_in_flight

    %{
      cancelled: by_platform(cancelled),
      completed: by_platform(Enum.filter(scrubbed, &(&1.state == "completed"))),
      discarded: by_platform(Enum.filter(scrubbed, &(&1.state == "discarded"))),
      in_flight: Enum.map(in_flight, &%{"id" => &1.id, "platform" => platform(&1.worker)}),
      mixed: length(isolated),
      conflict: length(conflict)
    }
  end

  @doc "Restriction stops sends before the erasure runs: only cancels waiting own jobs, keeping their args."
  def cancel_waiting(account_id, email) do
    %{own: own} = find(account_id, email)
    waiting = Enum.filter(own, &(&1.state in @waiting))
    length(conditional(waiting, @waiting, state: "cancelled", cancelled_at: DateTime.utc_now()))
  end

  @doc "After a review decided to scrub them: removes the email-matched events from conflicting jobs."
  def scrub_conflicts(account_id, email) do
    %{conflict: conflict} = find(account_id, email)
    ids = identifiers(account_id, email)

    Enum.reduce(conflict, %{scrubbed: 0, in_flight: []}, fn job, acc ->
      remaining = Enum.filter(events(job), &(event_kind(job.worker, &1, ids) == :none))

      if write_events(job, remaining) do
        %{acc | scrubbed: acc.scrubbed + 1}
      else
        flying = %{"id" => job.id, "platform" => platform(job.worker)}
        %{acc | in_flight: [flying | acc.in_flight]}
      end
    end)
  end

  @doc """
  Settles jobs that were executing when the request ran: answers each one's outcome and replaces
  the args of those that finished. `accepted` means the provider answered 2xx, which is as much as
  Stabileo can know about a delivery; `pruned` means Oban already deleted the row.
  """
  def settle(job_ids) when is_list(job_ids) do
    jobs =
      Repo.all(
        from(j in Oban.Job,
          where: j.id in ^job_ids,
          select: %{id: j.id, state: j.state, worker: j.worker}
        )
      )

    conditional(Enum.filter(jobs, &(&1.state in @finished)), @finished,
      args: @redacted,
      errors: [],
      meta: %{}
    )

    outcomes = Map.new(jobs, &{to_string(&1.id), outcome(&1.state)})

    Enum.reduce(job_ids, outcomes, fn id, acc -> Map.put_new(acc, to_string(id), "pruned") end)
  end

  defp outcome("completed"), do: "accepted"
  defp outcome(state) when state in ~w(cancelled discarded), do: "not_sent"
  defp outcome(_state), do: "pending"

  defp isolate(mixed, ids) do
    Enum.reduce(mixed, {[], []}, fn job, {done, flying} ->
      remaining = Enum.reject(events(job), &(event_kind(job.worker, &1, ids) == :own))

      if write_events(job, remaining),
        do: {[job | done], flying},
        else: {done, [job | flying]}
    end)
  end

  defp write_events(%{state: state} = job, remaining) do
    cond do
      state in @waiting -> conditional([job], @waiting, rewrite(job, remaining, true)) != []
      state in @finished -> conditional([job], @finished, rewrite(job, remaining, false)) != []
      true -> false
    end
  end

  defp rewrite(_job, [], waiting?) do
    base = [args: @redacted, errors: [], meta: %{}]
    if waiting?, do: [state: "cancelled", cancelled_at: DateTime.utc_now()] ++ base, else: base
  end

  defp rewrite(job, remaining, _waiting?) do
    key = if job.worker == @x, do: "conversions", else: "events"
    [args: Map.put(job.args, key, remaining), errors: []]
  end

  # Only the jobs still in one of `states` are written; the rest moved under us.
  defp conditional([], _states, _set), do: []

  defp conditional(jobs, states, set) do
    ids = Enum.map(jobs, & &1.id)

    {_count, written} =
      Repo.update_all(
        from(j in Oban.Job, where: j.id in ^ids and j.state in ^states, select: j.id),
        set: set
      )

    written = MapSet.new(written)
    Enum.filter(jobs, &MapSet.member?(written, &1.id))
  end

  # Tests set `config :stabileo_privacy, :conversion_jobs_hook, fun` to move a job between the read and the write.
  defp hook(stage, found) do
    case Application.get_env(:stabileo_privacy, :conversion_jobs_hook) do
      fun when is_function(fun, 2) -> fun.(stage, found)
      _ -> :ok
    end
  end

  defp by_platform(jobs), do: Enum.frequencies_by(jobs, &platform(&1.worker))

  defp candidate_filter(ids) do
    values = Enum.reject([ids.external_id, ids.email | ids.event_ids], &is_nil/1)

    dynamic(
      [j],
      fragment(
        "EXISTS (SELECT 1 FROM jsonb_path_query(?, '$.**') v WHERE jsonb_typeof(v) = 'string' AND v #>> '{}' = ANY(?))",
        j.args,
        ^values
      )
    )
  end

  defp events(%{worker: @x, args: %{"conversions" => list}}) when is_list(list), do: list

  defp events(%{worker: worker, args: %{"events" => list}}) when worker != @x and is_list(list),
    do: list

  defp events(_job), do: []

  defp ownership(job, ids) do
    kinds = Enum.map(events(job), &event_kind(job.worker, &1, ids))

    cond do
      Enum.all?(kinds, &(&1 == :none)) -> :none
      :conflict in kinds -> :conflict
      Enum.all?(kinds, &(&1 == :own)) -> :own
      true -> :mixed
    end
  end

  @doc false
  def event_kind(worker, %{} = event, ids) do
    {account_ids, emails} = event_identifiers(worker, event)

    cond do
      Enum.any?(account_ids, &(&1 in [ids.external_id | ids.event_ids])) -> :own
      is_binary(ids.email) and ids.email in emails -> :conflict
      true -> :none
    end
  end

  def event_kind(_worker, _event, _ids), do: :none

  @doc false
  def event_identifiers(@meta, event) do
    user = map(event["user_data"])
    {compact([event["event_id"], user["external_id"]]), compact([user["em"]])}
  end

  def event_identifiers(@tiktok, event) do
    user = map(event["user"])
    {compact([event["event_id"], user["external_id"]]), compact([user["email"]])}
  end

  def event_identifiers(@x, event) do
    emails = event["identifiers"] |> List.wrap() |> Enum.map(&map(&1)["hashed_email"])
    {compact([event["conversion_id"]]), compact(emails)}
  end

  def event_identifiers(_worker, _event), do: {[], []}

  defp map(%{} = value), do: value
  defp map(_value), do: %{}

  defp compact(values), do: Enum.filter(values, &is_binary/1)

  defp hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)
end
