defmodule StabileoPrivacy.ConversionJobs do
  @moduledoc """
  The advertising conversion jobs that carry one account, event by event. An event is the
  account's when `StabileoMarketing.EventIdentity` says so. One that names it next to another
  account, or only shares its email hash, is a conflict: it stays for a review that decides each
  event on its own, because an address can belong to two accounts at different times.

  Every write happens under the job's row lock, on the arguments read under it. Oban skips locked
  rows, so a worker either took the job before, and it is reported in flight and left alone, or
  takes it after with what is left. A finished job proves an event was accepted only when it
  was sent carrying nothing else. Taking somebody out of a batch that was already sent, or tried,
  leaves that written in the job's `meta`, so what remains is never taken for a send of its own.
  """

  import Ecto.Query

  alias StabileoMarketing.EventIdentity
  alias StabileoRepo.Repo

  @platforms %{
    "StabileoMarketing.Workers.MetaConversionSender" => :meta,
    "StabileoMarketing.Workers.TikTokConversionSender" => :tiktok,
    "StabileoMarketing.Workers.XConversionSender" => :x
  }
  @workers Map.keys(@platforms)
  @waiting ~w(available scheduled retryable)
  @finished ~w(completed discarded cancelled)
  @redacted %{"redacted" => "privacy"}
  @sent_as "privacy_sent_as"
  @not_sent ~r/privacy_suppressed|not_configured|http_error, 4\d\d|tiktok_error, 4\d{4}/

  def platform(worker), do: @platforms |> Map.fetch!(worker) |> to_string()

  def identifiers(account_id, email) do
    %{
      account: hash(account_id),
      email: if(is_binary(email), do: email |> String.trim() |> String.downcase() |> hash())
    }
  end

  @doc """
  `%{own: [job], mixed: [job], conflict: [job]}` for the account, any state. `own` jobs carry only
  the account's events, `conflict` ones at least one event in conflict, `mixed` the rest.
  """
  def find(account_id, email) do
    ids = identifiers(account_id, email)

    ids
    |> candidates()
    |> Repo.all()
    |> Enum.reduce(%{own: [], mixed: [], conflict: []}, fn job, acc ->
      kinds = Enum.map(events(job), &event_kind(job.worker, &1, ids))

      cond do
        :conflict in kinds -> Map.update!(acc, :conflict, &[job | &1])
        :own not in kinds -> acc
        Enum.all?(kinds, &(&1 == :own)) -> Map.update!(acc, :own, &[job | &1])
        true -> Map.update!(acc, :mixed, &[job | &1])
      end
    end)
  end

  @doc "Counts by platform and state for own jobs, and how many jobs are mixed or in conflict."
  def summary(%{own: own, mixed: mixed, conflict: conflict}),
    do: %{own: count_by(own), mixed: length(mixed), conflict: length(conflict)}

  defp count_by(jobs) do
    Enum.reduce(jobs, %{}, fn job, acc ->
      Map.update(
        acc,
        platform(job.worker),
        %{proven(job) => 1},
        &Map.update(&1, proven(job), 1, fn n -> n + 1 end)
      )
    end)
  end

  defp proven(%{state: "completed"} = job),
    do: if(own_send?(job), do: "completed", else: "unproven")

  defp proven(job), do: job.state

  @doc """
  Removes the account's events from every job not being executed, cancelling the ones left empty.
  Conflicts stay. Must run inside a transaction. Answers per platform: `cancelled` jobs,
  `completed` ones whose event a provider accepted, `unproven` ones that may or may not have
  delivered it, `discarded` ones; the `in_flight` jobs with the digests of the account's events in
  them; and how many jobs were `mixed` or hold a `conflict`.
  """
  def cancel_and_scrub(account_id, email) do
    ids = identifiers(account_id, email)
    jobs = lock(candidates(ids))
    hook(:locked, jobs)

    touched = Enum.flat_map(jobs, &remove_own(&1, ids))
    done = for {job, all?, :removed} <- touched, do: {job, all?}
    finished = for {%{state: "completed"} = job, all?} <- done, do: {job, all? and own_send?(job)}

    %{
      cancelled: by_platform(for {%{state: s} = j, true} <- done, s in @waiting, do: j),
      completed: by_platform(for {j, true} <- finished, do: j),
      unproven: by_platform(for {j, false} <- finished, do: j),
      discarded: by_platform(for {%{state: "discarded"} = j, _} <- done, do: j),
      in_flight: for({_job, _all?, %{} = flying} <- touched, do: flying),
      mixed: Enum.count(done, fn {_job, all?} -> not all? end),
      conflict: Enum.count(jobs, &(conflicts(&1, ids) != []))
    }
  end

  defp remove_own(job, ids) do
    events = events(job)

    case Enum.filter(events, &(event_kind(job.worker, &1, ids) == :own)) do
      [] -> []
      own -> [{job, length(own) == length(events), remove(job, own)}]
    end
  end

  # Whether what a finished job still carries is all it was sent with.
  defp own_send?(job), do: job.meta[@sent_as] != "batch"

  @doc "What `cancel_and_scrub/2` answers when there is nothing."
  def none,
    do: %{
      cancelled: %{},
      completed: %{},
      unproven: %{},
      discarded: %{},
      in_flight: [],
      mixed: 0,
      conflict: 0,
      outcomes: []
    }

  @doc "Restriction stops sends before the erasure runs: only cancels waiting own jobs, keeping their args."
  def cancel_waiting(account_id, email) do
    ids = identifiers(account_id, email)

    own =
      for job <- lock(candidates(ids)),
          job.state in @waiting,
          Enum.all?(events(job), &(event_kind(job.worker, &1, ids) == :own)),
          do: job.id

    {count, _} =
      Repo.update_all(from(j in Oban.Job, where: j.id in ^own),
        set: [state: "cancelled", cancelled_at: DateTime.utc_now()]
      )

    count
  end

  @doc "Each event in conflict, for a person to decide on: where it is, what it is and why it is in doubt."
  def conflict_items(account_id, email) do
    ids = identifiers(account_id, email)

    for job <- Repo.all(candidates(ids)), event <- conflicts(job, ids) do
      %{
        id: "#{job.id}:#{digest(event)}",
        platform: platform(job.worker),
        state: job.state,
        event: event["event_name"] || event["event"] || "conversion",
        reason: reason(job.worker, event, ids)
      }
    end
  end

  defp conflicts(job, ids),
    do: Enum.filter(events(job), &(event_kind(job.worker, &1, ids) == :conflict))

  defp reason(worker, event, ids) do
    case EventIdentity.account(@platforms[worker], event) do
      :none -> "address_only"
      {:ok, other} when other != ids.account -> "names_another_account"
      _ -> "identifiers_disagree"
    end
  end

  @doc """
  Removes exactly the events named by `items` (`"<job id>:<digest>"`), each decided on its own.
  Must run inside a transaction. Answers `{in_flight, outcomes}`: the jobs being executed, like
  `cancel_and_scrub/2`, and for every other one `{platform, outcome}` as `settle/1` tells them.
  """
  def scrub_items(items) do
    by_job =
      items
      |> Enum.map(&String.split(&1, ":", parts: 2))
      |> Enum.group_by(fn [id, _] -> String.to_integer(id) end, fn [_, digest] -> digest end)

    query = from(j in Oban.Job, where: j.id in ^Map.keys(by_job) and j.worker in ^@workers)

    touched =
      for job <- lock(query),
          chosen = Enum.filter(events(job), &(digest(&1) in by_job[job.id])),
          chosen != [],
          do: {job, length(chosen) == length(events(job)), remove(job, chosen)}

    {for({_job, _alone?, %{} = flying} <- touched, do: flying),
     for({job, alone?, :removed} <- touched, do: {platform(job.worker), outcome(job, alone?)})}
  end

  @doc """
  Settles what `cancel_and_scrub/2` and `scrub_items/1` left in flight. Once a worker is done with
  a job, only the listed events leave it and the others stay. Answers each job's outcome:
  `pending`; `accepted`, when the provider answered 2xx to a job that carried nothing else;
  `not_sent`, when every attempt was refused or never made; `unknown` otherwise, also when Oban
  already deleted the row. Must run inside a transaction.
  """
  def settle(in_flight) when is_list(in_flight) do
    jobs =
      from(j in Oban.Job, where: j.id in ^Enum.map(in_flight, & &1["id"]))
      |> lock()
      |> Map.new(&{&1.id, &1})

    Map.new(in_flight, &{to_string(&1["id"]), settle_job(jobs[&1["id"]], &1)})
  end

  defp settle_job(nil, _flying), do: "unknown"

  defp settle_job(job, flying) do
    chosen = Enum.filter(events(job), &(digest(&1) in List.wrap(flying["events"])))

    case remove(job, chosen) do
      :removed -> outcome(job, flying["alone"] == true)
      _still_executing -> "pending"
    end
  end

  defp outcome(%{state: "completed"} = job, alone?),
    do: if(alone? and own_send?(job), do: "accepted", else: "unknown")

  defp outcome(job, _alone?), do: if(refused?(job), do: "not_sent", else: "unknown")

  defp refused?(job) do
    job.meta[@sent_as] == nil and
      Enum.all?(job.errors, &(is_binary(&1["error"]) and &1["error"] =~ @not_sent))
  end

  # `:removed`, or the entry to follow up when a worker holds the job.
  defp remove(%{state: state} = job, chosen) when state in @waiting or state in @finished do
    if chosen != [] do
      Repo.update_all(from(j in Oban.Job, where: j.id == ^job.id),
        set: rewrite(job, events(job) -- chosen)
      )
    end

    :removed
  end

  defp remove(job, chosen) do
    %{
      "id" => job.id,
      "platform" => platform(job.worker),
      "events" => Enum.map(chosen, &digest/1),
      "alone" => length(chosen) == length(events(job))
    }
  end

  defp rewrite(job, []) do
    base = [args: @redacted, errors: [], meta: %{}]

    if job.state in @waiting,
      do: [state: "cancelled", cancelled_at: DateTime.utc_now()] ++ base,
      else: base
  end

  defp rewrite(job, remaining) do
    [args: Map.put(job.args, key(job), remaining), errors: [], meta: sent_as(job)]
  end

  # `errors` goes because a provider's answer may quote what was sent; what it proved stays here.
  # "attempt": an earlier try of the whole batch may have arrived, though a later one can still be
  # a send of what is left.
  defp sent_as(%{state: "completed"} = job), do: Map.put(job.meta, @sent_as, "batch")

  defp sent_as(job),
    do: if(refused?(job), do: job.meta, else: Map.put_new(job.meta, @sent_as, "attempt"))

  defp candidates(ids) do
    values = Enum.reject([ids.account, ids.email], &is_nil/1)

    from(j in Oban.Job,
      where: j.worker in ^@workers,
      where:
        fragment(
          "EXISTS (SELECT 1 FROM unnest(?::text[]) v WHERE strpos(?::text, v) > 0)",
          ^values,
          j.args
        ),
      select: %{
        id: j.id,
        worker: j.worker,
        state: j.state,
        args: j.args,
        errors: j.errors,
        meta: j.meta
      }
    )
  end

  defp lock(query) do
    query
    |> exclude(:select)
    |> order_by([j], j.id)
    |> Ecto.Query.lock("FOR UPDATE")
    |> select([j], %{
      id: j.id,
      worker: j.worker,
      state: j.state,
      args: j.args,
      errors: j.errors,
      meta: j.meta
    })
    |> Repo.all()
  end

  # Tests set `config :stabileo_privacy, :conversion_jobs_hook, fun` to act while the jobs are locked.
  defp hook(stage, jobs) do
    case Application.get_env(:stabileo_privacy, :conversion_jobs_hook) do
      fun when is_function(fun, 2) -> fun.(stage, jobs)
      _ -> :ok
    end
  end

  defp by_platform(jobs), do: Enum.frequencies_by(jobs, &platform(&1.worker))

  defp key(%{worker: worker}), do: if(@platforms[worker] == :x, do: "conversions", else: "events")

  defp events(job) do
    case job.args[key(job)] do
      list when is_list(list) -> Enum.filter(list, &is_map/1)
      _ -> []
    end
  end

  @doc false
  def event_kind(worker, %{} = event, %{account: account} = ids) do
    case EventIdentity.account(@platforms[worker], event) do
      {:ok, ^account} -> :own
      _ -> if mentions?(event, ids), do: :conflict, else: :none
    end
  end

  defp mentions?(event, ids) do
    text = Jason.encode!(event)
    Enum.any?([ids.account, ids.email], &(is_binary(&1) and String.contains?(text, &1)))
  end

  @doc "Names one event inside its job by its content, whatever the order of its keys."
  def digest(event), do: event |> canonical() |> IO.iodata_to_binary() |> hash()

  defp canonical(%{} = map) do
    [
      "{",
      map |> Enum.sort() |> Enum.map(fn {k, v} -> [Jason.encode!(k), ":", canonical(v), ","] end),
      "}"
    ]
  end

  defp canonical(list) when is_list(list), do: ["[", Enum.map(list, &[canonical(&1), ","]), "]"]
  defp canonical(value), do: Jason.encode!(value)

  defp hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)
end
