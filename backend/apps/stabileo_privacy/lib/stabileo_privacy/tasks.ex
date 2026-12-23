defmodule StabileoPrivacy.Tasks do
  @moduledoc """
  Follow-up of a request outside the database, one task per obligation that has to be checked:
  each advertising platform, Google, the AI provider, the mailbox, backups and server logs, plus
  one task per review reason. `notify` is used only where Stabileo knows a provider accepted the
  person's data; everywhere else the task is to verify whether anything applies. Upserted, so a
  resumed execution never duplicates one.
  """

  import Ecto.Query

  alias StabileoPrivacy.ConversionJobs
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{PrivacyRequest, PrivacyRequestTask}

  @closing ~w(done not_applicable)
  @request_closed ~w(closed rejected cancelled)

  def create_for(%PrivacyRequest{} = request, impact, jobs) do
    ads =
      for %{system: system} = external <- impact.external, system in ~w(meta tiktok x) do
        accepted = Map.get(jobs.completed, system, 0)

        details = %{
          "accepted_before" => accepted,
          "cancelled" => Map.get(jobs.cancelled, system, 0),
          "discarded" => Map.get(jobs.discarded, system, 0)
        }

        {system, if(accepted > 0 or external.action == "notify", do: "notify", else: "verify"),
         details}
      end

    in_flight =
      if jobs.in_flight == [],
        do: [],
        else: [
          {"conversions_in_flight", "verify", %{"jobs" => jobs.in_flight, "outcomes" => %{}}}
        ]

    research =
      for %{system: "research_copies", count: n} <- impact.external,
          do: {"research_copies", "delete", %{"downloads" => n}}

    others =
      for %{system: system} <- impact.external,
          system in ~w(google_ads ai_provider mailbox backups server_logs),
          do: {system, "verify", %{}}

    reviews = for code <- impact.reviews, do: {code, "decide", %{}}

    upsert(request, ads ++ in_flight ++ research ++ others ++ reviews)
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
    for {system, action, details} <- specs do
      %PrivacyRequestTask{request_id: request.id}
      |> PrivacyRequestTask.changeset(%{
        system: system,
        action: action,
        details: details,
        due_at: request.due_at
      })
      |> Repo.insert!(
        on_conflict: {:replace, [:details, :updated_at]},
        conflict_target: [:request_id, :system, :action]
      )
    end

    :ok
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
  the review itself decides.
  """
  def update(%PrivacyRequestTask{id: id}, attrs, admin) do
    Repo.transaction(fn ->
      task = Repo.one!(from(t in PrivacyRequestTask, where: t.id == ^id))

      request =
        Repo.one!(from(r in PrivacyRequest, where: r.id == ^task.request_id, lock: "FOR UPDATE"))

      task = Repo.one!(from(t in PrivacyRequestTask, where: t.id == ^id, lock: "FOR UPDATE"))

      cond do
        request.status in @request_closed -> Repo.rollback(:request_closed)
        task.action == "decide" -> Repo.rollback(:invalid_transition)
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
  Records what became of jobs that were executing when their request ran. A job a provider
  accepted turns its platform's task into a notification.
  """
  def settle_in_flight do
    tasks =
      Repo.all(
        from(t in PrivacyRequestTask,
          where: t.system == "conversions_in_flight" and t.status == "pending"
        )
      )

    Enum.count(tasks, &settle_task/1)
  end

  defp settle_task(task) do
    jobs = List.wrap(task.details["jobs"])
    outcomes = ConversionJobs.settle(Enum.map(jobs, & &1["id"]))

    for %{"id" => id, "platform" => platform} <- jobs,
        outcomes[to_string(id)] in ~w(accepted pruned) do
      notify(task.request_id, platform)
    end

    task
    |> Ecto.Changeset.change(details: Map.put(task.details, "outcomes", outcomes))
    |> Repo.update!()

    not Enum.any?(Map.values(outcomes), &(&1 == "pending"))
  end

  defp notify(request_id, platform) do
    from(t in PrivacyRequestTask,
      where: t.request_id == ^request_id and t.system == ^platform and t.action == "verify",
      where: t.status == "pending"
    )
    |> Repo.update_all(set: [action: "notify", updated_at: now()])
  end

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
