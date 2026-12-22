defmodule StabileoRepo.Schemas.PrivacyRequestTask do
  @moduledoc "Work outside the database that an erasure leaves behind. `details` holds counts and states, never identifiers."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @type t :: %__MODULE__{}

  @systems ~w(meta tiktok x google_ads research_copies mailbox backups server_logs ai_provider review)
  @actions ~w(notify verify delete decide)
  @statuses ~w(pending done not_applicable failed)

  schema "privacy_request_tasks" do
    field(:system, :string)
    field(:action, :string)
    field(:status, :string, default: "pending")
    field(:details, :map, default: %{})
    field(:due_at, :utc_datetime)
    field(:completed_at, :utc_datetime)
    field(:note, :string)

    belongs_to(:request, PrivacyRequest)
    belongs_to(:completed_by, Account)

    timestamps()
  end

  def systems, do: @systems
  def statuses, do: @statuses

  def changeset(task, attrs) do
    task
    |> cast(attrs, [:system, :action, :status, :details, :due_at])
    |> validate_required([:request_id, :system, :action, :status])
    |> validate_inclusion(:system, @systems)
    |> validate_inclusion(:action, @actions)
    |> validate_inclusion(:status, @statuses)
    |> unique_constraint([:request_id, :system, :action])
    |> assoc_constraint(:request)
  end

  def status_changeset(task, attrs) do
    task
    |> cast(attrs, [:status, :note])
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
    |> validate_length(:note, max: 2000)
  end
end
