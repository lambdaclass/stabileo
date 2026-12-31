defmodule StabileoPrivacy.Tasks do
  @moduledoc """
  Follow-up of a request outside the database, one task per obligation that has to be checked:
  each advertising platform, Google, the AI provider, the mailbox, backups and server logs, plus
  one task per review reason. `notify` is used only where Stabileo knows a provider accepted the
  person's data; everywhere else the task is to verify whether anything applies. A request has one
  task per system: a later pass adds to it, and opens it again when it brings new evidence.
  """

  import Ecto.Query

  alias StabileoBilling.Workers.CloseErased
  alias StabileoPrivacy.ConversionJobs
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{PrivacyRequest, PrivacyRequestTask}

  @closing ~w(done not_applicable)
  @request_closed ~w(closed rejected cancelled)

  def create_for(%PrivacyRequest{} = request, impact, jobs) do
    ads =
      for %{system: system} <- impact.external, system in ~w(meta tiktok x) do
        accepted = Map.get(jobs.completed, system, 0)

        details = %{
          "accepted_before" => accepted,
          "unproven_before" => Map.get(jobs.unproven, system, 0),
          "cancelled" => Map.get(jobs.cancelled, system, 0),
          "discarded" => Map.get(jobs.discarded, system, 0)
        }

        {system, if(accepted > 0, do: "notify", else: "verify"), details}
      end

    research =
      for %{system: "research_copies", count: n} <- impact.external,
          do: {"research_copies", "delete", %{"downloads" => n}}

    others =
      for %{system: system} = external <- impact.external,
          system in ~w(google_ads ai_provider payment_processor mailbox backups server_logs),
          do: {system, "verify", evidence(external)}

    reviews = for code <- impact.reviews, do: {code, "decide", %{}}

    upsert(request, ads ++ research ++ others ++ reviews)
    follow_sends(request, jobs.in_flight)
  end

  defp evidence(external) do
    for {key, value} <- [{"count", external[:count]}, {"customers", external[:customers]}],
        value not in [nil, []],
        into: %{},
        do: {key, value}
  end

  @doc "Follows jobs a worker was executing, next to the ones already followed."
  def follow_sends(_request, []), do: :ok

  def follow_sends(%PrivacyRequest{} = request, in_flight) do
    task =
      Repo.get_by(PrivacyRequestTask, request_id: request.id, system: "conversions_in_flight")

    details = if task, do: task.details, else: %{}
    jobs = Enum.reduce(in_flight, List.wrap(details["jobs"]), &merge_job/2)
    outcomes = Map.drop(details["outcomes"] || %{}, Enum.map(in_flight, &to_string(&1["id"])))

    upsert(request, [
      {"conversions_in_flight", "verify", %{"jobs" => jobs, "outcomes" => outcomes}}
    ])

    if task && task.status in @closing, do: reopen(task, "verify", %{})
    :ok
  end

  defp merge_job(job, jobs) do
    case Enum.split_with(jobs, &(&1["id"] == job["id"])) do
      {[], rest} -> rest ++ [job]
      {[known], rest} -> rest ++ [Map.update!(known, "events", &Enum.uniq(&1 ++ job["events"]))]
    end
  end

  @doc "The tasks a request without an account needs: every system that could hold the person's data."
  def create_without_account(%PrivacyRequest{} = request) do
    upsert(
      request,
      for(
        system <- ~w(meta tiktok x google_ads ai_provider mailbox backups server_logs),
        do: {system, "verify", %{"account" => "none"}}
      )
    )
  end

  @doc """
  The tasks of an erasure made by hand, from the conversion jobs its script listed. Only a finished
  job that carried nothing but this account proves its event was accepted.
  """
  def create_for_manual(%PrivacyRequest{} = request, conversions) do
    ads =
      for system <- ~w(meta tiktok x) do
        jobs = Enum.filter(conversions, &(&1["platform"] == system))
        accepted = Enum.count(jobs, &(&1["state"] == "completed" and &1["alone"]))
        unproven = Enum.count(jobs, &(&1["state"] == "completed" and not &1["alone"]))

        {system, if(accepted > 0, do: "notify", else: "verify"),
         %{"accepted_before" => accepted, "unproven_before" => unproven}}
      end

    others =
      for system <- ~w(google_ads ai_provider mailbox backups server_logs research_copies),
          do: {system, "verify", %{}}

    upsert(request, ads ++ others)
  end

  def create_reviews(%PrivacyRequest{} = request, codes),
    do: upsert(request, for(code <- codes, do: {code, "decide", %{}}))

  defp upsert(request, specs) do
    existing = request.id |> list() |> Map.new(&{&1.system, &1})

    for {system, action, details} <- specs do
      case existing[system] do
        nil ->
          %PrivacyRequestTask{request_id: request.id}
          |> PrivacyRequestTask.changeset(%{
            system: system,
            action: action,
            details: details,
            due_at: request.due_at
          })
          |> Repo.insert!()

        %{action: "verify"} = task when action == "notify" ->
          reopen(task, "notify", details)

        task ->
          task
          |> Ecto.Changeset.change(details: Map.merge(task.details, details))
          |> Repo.update!()
      end
    end

    :ok
  end

  defp reopen(task, action, details) do
    Repo.get!(PrivacyRequestTask, task.id)
    |> then(
      &Ecto.Changeset.change(&1,
        action: action,
        details: Map.merge(&1.details, details),
        status: "pending",
        evidence_kind: nil,
        completed_at: nil,
        completed_by_id: nil
      )
    )
    |> Repo.update!()
  end

  @doc "Marks a review's task decided. Called inside the review's transaction."
  def decide(%PrivacyRequest{id: id}, code, decision) do
    Repo.update_all(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^id and t.system == ^code and t.action == "decide"
      ),
      set: [
        status: "done",
        evidence_kind: "decision_recorded",
        note: "decision: #{decision}",
        completed_at: now(),
        updated_at: now()
      ]
    )
  end

  def list(request_id) do
    Repo.all(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^request_id,
        order_by: [asc: t.inserted_at, asc: t.system]
      )
    )
  end

  def get(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> Repo.get(PrivacyRequestTask, uuid)
      :error -> nil
    end
  end

  @doc """
  Under the request's lock. Refused once the request is closed, and for review tasks, which only
  the review itself decides. A platform, and the sends themselves, cannot be closed while one of
  them has no outcome, the payment processor's while a subscription is still to be ended there, nor on what was known before an outcome changed the task.
  """
  def update(%PrivacyRequestTask{id: id, action: seen}, attrs, admin) do
    task = Repo.get!(PrivacyRequestTask, id)
    if attrs["status"] in @closing, do: settle_request(task.request_id)

    Repo.transaction(fn ->
      request =
        Repo.one!(from(r in PrivacyRequest, where: r.id == ^task.request_id, lock: "FOR UPDATE"))

      task = Repo.one!(from(t in PrivacyRequestTask, where: t.id == ^id, lock: "FOR UPDATE"))

      cond do
        request.status in @request_closed -> Repo.rollback(:request_closed)
        task.action == "decide" -> Repo.rollback(:invalid_transition)
        task.action != seen -> Repo.rollback(:task_changed)
        attrs["status"] in @closing and unsettled?(task) -> Repo.rollback(:sends_unsettled)
        true -> save(task, attrs, admin)
      end
    end)
  end

  defp save(task, attrs, admin) do
    changeset = PrivacyRequestTask.status_changeset(task, attrs)

    changeset =
      if Ecto.Changeset.get_field(changeset, :status) in @closing,
        do: Ecto.Changeset.change(changeset, completed_at: now(), completed_by_id: admin.id),
        else: Ecto.Changeset.change(changeset, completed_at: nil, completed_by_id: nil)

    case Repo.update(changeset) do
      {:ok, task} -> task
      {:error, changeset} -> Repo.rollback(changeset)
    end
  end

  @doc """
  Records what became of the jobs that were executing when their request ran, whatever the state
  of its tasks. An outcome that may have reached a platform opens that platform's task again.
  Answers how many requests have every outcome.
  """
  def settle_in_flight do
    from(t in PrivacyRequestTask, where: t.system == "conversions_in_flight")
    |> Repo.all()
    |> Enum.filter(&(pending_jobs(&1) != []))
    |> Enum.count(&settle_request(&1.request_id))
  end

  defp settle_request(request_id) do
    {:ok, settled?} =
      Repo.transaction(fn ->
        Repo.one!(from(r in PrivacyRequest, where: r.id == ^request_id, lock: "FOR UPDATE"))

        case Repo.get_by(PrivacyRequestTask,
               request_id: request_id,
               system: "conversions_in_flight"
             ) do
          nil -> true
          task -> settle_task(task)
        end
      end)

    settled?
  end

  defp settle_task(task) do
    waiting = pending_jobs(task)
    found = ConversionJobs.settle(waiting)

    for job <- waiting,
        outcome = found[to_string(job["id"])],
        outcome in ~w(accepted unknown),
        do: platform_evidence(task.request_id, job["platform"], outcome)

    outcomes = Map.merge(task.details["outcomes"] || %{}, found)

    task =
      task
      |> Ecto.Changeset.change(details: Map.put(task.details, "outcomes", outcomes))
      |> Repo.update!()

    pending_jobs(task) == []
  end

  @doc "What a review found out about sends that were already over, on each platform's task."
  def record_outcomes(%PrivacyRequest{} = request, outcomes) do
    for {platform, outcome} <- outcomes, outcome in ~w(accepted unknown) do
      upsert(
        request,
        for(p <- [platform], get_system(request.id, p) == nil, do: {p, "verify", %{}})
      )

      platform_evidence(request.id, platform, outcome)
    end

    :ok
  end

  defp get_system(request_id, system),
    do: Repo.get_by(PrivacyRequestTask, request_id: request_id, system: system)

  defp platform_evidence(request_id, platform, outcome) do
    case get_system(request_id, platform) do
      nil ->
        :ok

      task ->
        action = if outcome == "accepted", do: "notify", else: task.action
        reopen(task, action, %{outcome => (task.details[outcome] || 0) + 1})
    end
  end

  defp pending_jobs(task) do
    outcomes = task.details["outcomes"] || %{}

    Enum.filter(
      List.wrap(task.details["jobs"]),
      &(Map.get(outcomes, to_string(&1["id"]), "pending") == "pending")
    )
  end

  defp unsettled?(%{system: "conversions_in_flight"} = task), do: pending_jobs(task) != []

  defp unsettled?(%{system: system, request_id: request_id}) when system in ~w(meta tiktok x) do
    case Repo.get_by(PrivacyRequestTask, request_id: request_id, system: "conversions_in_flight") do
      nil -> false
      task -> Enum.any?(pending_jobs(task), &(&1["platform"] == system))
    end
  end

  defp unsettled?(%{system: "payment_processor", request_id: request_id}),
    do:
      PrivacyRequest |> Repo.get!(request_id) |> Map.get(:account_hash) |> CloseErased.pending?()

  defp unsettled?(_task), do: false

  def all_closed?(request_id) do
    not Repo.exists?(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^request_id and t.status not in ^@closing
      )
    )
  end

  def pending_count(request_id) do
    Repo.aggregate(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^request_id and t.status not in ^@closing
      ),
      :count
    )
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
