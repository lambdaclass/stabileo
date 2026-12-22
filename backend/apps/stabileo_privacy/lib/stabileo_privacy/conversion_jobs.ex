defmodule StabileoPrivacy.ConversionJobs do
  @moduledoc """
  The advertising conversion jobs that carry one account, matched by exact fields of each
  worker's own argument shape. A job is the account's only when every event in it is; a job
  that mixes accounts is reported apart and never touched.
  """

  import Ecto.Query

  alias StabileoRepo.Repo

  @meta "StabileoMarketing.Workers.MetaConversionSender"
  @tiktok "StabileoMarketing.Workers.TikTokConversionSender"
  @x "StabileoMarketing.Workers.XConversionSender"
  @workers [@meta, @tiktok, @x]
  @waiting ~w(available scheduled retryable)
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

  @doc "`%{own: [job], shared: [job]}` for the account, any state."
  def find(account_id, email) do
    ids = identifiers(account_id, email)

    jobs =
      from(j in Oban.Job,
        where: j.worker in ^@workers,
        where: ^candidate_filter(ids),
        select: %{id: j.id, worker: j.worker, state: j.state, args: j.args}
      )
      |> Repo.all()

    Enum.reduce(jobs, %{own: [], shared: []}, fn job, acc ->
      case ownership(job, ids) do
        :own -> %{acc | own: [job | acc.own]}
        :shared -> %{acc | shared: [job | acc.shared]}
        :none -> acc
      end
    end)
  end

  @doc "Counts by platform and state: `%{\"meta\" => %{\"available\" => 1}}`."
  def summary(%{own: own, shared: shared}) do
    %{
      own: count_by(own),
      shared: length(shared)
    }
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
  Cancels the account's waiting jobs and replaces the args and errors of every own job that is
  not executing. Answers what was done per platform, for the request's tasks.
  """
  def cancel_and_scrub(account_id, email) do
    %{own: own, shared: shared} = find(account_id, email)
    now = DateTime.utc_now()

    {executing, rest} = Enum.split_with(own, &(&1.state == "executing"))
    {waiting, finished} = Enum.split_with(rest, &(&1.state in @waiting))

    update_jobs(waiting, state: "cancelled", cancelled_at: now, args: @redacted, errors: [])
    update_jobs(finished, args: @redacted, errors: [])

    %{
      cancelled: by_platform(waiting),
      completed: by_platform(Enum.filter(finished, &(&1.state == "completed"))),
      discarded: by_platform(Enum.filter(finished, &(&1.state == "discarded"))),
      executing: by_platform(executing),
      scrubbed: length(waiting) + length(finished),
      shared: length(shared)
    }
  end

  @doc "Only cancels waiting jobs, leaving their args: restriction stops sends before the erasure runs."
  def cancel_waiting(account_id, email) do
    %{own: own} = find(account_id, email)
    waiting = Enum.filter(own, &(&1.state in @waiting))
    update_jobs(waiting, state: "cancelled", cancelled_at: DateTime.utc_now())
    length(waiting)
  end

  defp update_jobs([], _set), do: :ok

  defp update_jobs(jobs, set) do
    ids = Enum.map(jobs, & &1.id)
    Repo.update_all(from(j in Oban.Job, where: j.id in ^ids), set: set)
    :ok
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

  defp ownership(%{worker: @meta, args: %{"events" => events}}, ids) when is_list(events),
    do: classify(events, &meta_event?(&1, ids))

  defp ownership(%{worker: @tiktok, args: %{"events" => events}}, ids) when is_list(events),
    do: classify(events, &tiktok_event?(&1, ids))

  defp ownership(%{worker: @x, args: %{"conversions" => conversions}}, ids)
       when is_list(conversions),
       do: classify(conversions, &x_conversion?(&1, ids))

  defp ownership(_job, _ids), do: :none

  defp classify([], _match?), do: :none

  defp classify(events, match?) do
    matches = Enum.count(events, match?)

    cond do
      matches == 0 -> :none
      matches == length(events) -> :own
      true -> :shared
    end
  end

  defp meta_event?(%{} = event, ids) do
    user = event["user_data"] || %{}

    event["event_id"] in ids.event_ids or user["external_id"] == ids.external_id or
      email?(user["em"], ids)
  end

  defp meta_event?(_event, _ids), do: false

  defp tiktok_event?(%{} = event, ids) do
    user = event["user"] || %{}

    event["event_id"] in ids.event_ids or user["external_id"] == ids.external_id or
      email?(user["email"], ids)
  end

  defp tiktok_event?(_event, _ids), do: false

  defp x_conversion?(%{} = conversion, ids) do
    identifiers = List.wrap(conversion["identifiers"])

    conversion["conversion_id"] in ids.event_ids or
      Enum.any?(identifiers, &(is_map(&1) and email?(&1["hashed_email"], ids)))
  end

  defp x_conversion?(_conversion, _ids), do: false

  defp email?(value, %{email: email}) when is_binary(email), do: value == email
  defp email?(_value, _ids), do: false

  defp hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)
end
