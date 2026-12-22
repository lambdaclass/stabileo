defmodule StabileoPrivacy.Tasks do
  @moduledoc "External follow-up of a request. Upserted, so a resumed execution never duplicates one."

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{PrivacyRequest, PrivacyRequestTask}

  @closing ~w(done not_applicable)

  def create_for(%PrivacyRequest{} = request, impact, jobs) do
    due = request.due_at

    ads =
      for {platform, counts} <- ad_counts(jobs),
          counts["completed"] + counts["executing"] + counts["discarded"] > 0 do
        action =
          if counts["completed"] > 0 or counts["executing"] > 0, do: "notify", else: "verify"

        {platform, action, counts}
      end

    research =
      for %{system: "research_copies", count: n} <- impact.external,
          do: {"research_copies", "delete", %{"downloads" => n}}

    review =
      if impact.reviews == [],
        do: [],
        else: [{"review", "decide", %{"reasons" => impact.reviews}}]

    always = for system <- ~w(mailbox backups server_logs), do: {system, "verify", %{}}

    for {system, action, details} <- ads ++ research ++ review ++ always do
      %PrivacyRequestTask{request_id: request.id}
      |> PrivacyRequestTask.changeset(%{
        system: system,
        action: action,
        details: details,
        due_at: due
      })
      |> Repo.insert!(
        on_conflict: {:replace, [:details, :updated_at]},
        conflict_target: [:request_id, :system, :action]
      )
    end

    :ok
  end

  defp ad_counts(jobs) do
    platforms =
      Enum.uniq(
        Map.keys(jobs.cancelled) ++
          Map.keys(jobs.completed) ++ Map.keys(jobs.executing) ++ Map.keys(jobs.discarded)
      )

    for platform <- platforms, into: %{} do
      {platform,
       %{
         "cancelled" => Map.get(jobs.cancelled, platform, 0),
         "completed" => Map.get(jobs.completed, platform, 0),
         "executing" => Map.get(jobs.executing, platform, 0),
         "discarded" => Map.get(jobs.discarded, platform, 0)
       }}
    end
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

  def update(%PrivacyRequestTask{} = task, attrs, admin) do
    changeset = PrivacyRequestTask.status_changeset(task, attrs)

    changeset =
      if Ecto.Changeset.get_field(changeset, :status) in @closing,
        do: Ecto.Changeset.change(changeset, completed_at: now(), completed_by_id: admin.id),
        else: Ecto.Changeset.change(changeset, completed_at: nil, completed_by_id: nil)

    Repo.update(changeset)
  end

  def complete(%PrivacyRequest{id: id}, system, action) do
    Repo.update_all(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^id and t.system == ^system and t.action == ^action
      ),
      set: [status: "done", completed_at: now(), updated_at: now()]
    )
  end

  def all_closed?(request_id) do
    not Repo.exists?(
      from(t in PrivacyRequestTask,
        where: t.request_id == ^request_id and t.status not in ^@closing
      )
    )
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
