defmodule StabileoRepo.Schemas.PrivacyRequestTask do
  @moduledoc "Work outside the database that an erasure leaves behind. `details` holds counts and states, never identifiers."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @type t :: %__MODULE__{}

  @reviews ~w(third_party_attempts attempts_in_other_assignments ai_purchases feedback_same_email research_form_same_email conversion_identity_conflict)
  @systems ~w(meta tiktok x google_ads research_copies mailbox backups server_logs ai_provider payment_processor conversions_in_flight) ++
             @reviews
  @actions ~w(notify verify delete decide)
  @statuses ~w(pending done not_applicable failed)
  @done_evidence ~w(provider_confirmation system_check records_checked message_sent decision_recorded)
  @not_applicable_evidence ~w(system_not_used no_data_found outside_scope)

  schema "privacy_request_tasks" do
    field(:system, :string)
    field(:action, :string)
    field(:status, :string, default: "pending")
    field(:details, :map, default: %{})
    field(:due_at, :utc_datetime)
    field(:completed_at, :utc_datetime)
    field(:evidence_kind, :string)
    field(:note, :string)

    belongs_to(:request, PrivacyRequest)
    belongs_to(:completed_by, Account)

    timestamps()
  end

  def systems, do: @systems
  def reviews, do: @reviews
  def statuses, do: @statuses

  def evidence_kinds,
    do: %{"done" => @done_evidence, "not_applicable" => @not_applicable_evidence}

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

  @doc """
  Closing a task needs a kind of evidence from the list for its status and a note of at least
  ten characters saying what was checked; `failed` needs the note.
  """
  def status_changeset(task, attrs) do
    task
    |> cast(attrs, [:status, :evidence_kind, :note])
    |> update_change(:note, &String.trim/1)
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
    |> validate_length(:note, max: 2000)
    |> validate_evidence()
  end

  defp validate_evidence(changeset) do
    case get_field(changeset, :status) do
      "done" -> changeset |> evidence(@done_evidence) |> noted()
      "not_applicable" -> changeset |> evidence(@not_applicable_evidence) |> noted()
      "failed" -> noted(changeset)
      _ -> change(changeset, evidence_kind: nil)
    end
  end

  defp evidence(changeset, allowed) do
    changeset
    |> validate_required([:evidence_kind])
    |> validate_inclusion(:evidence_kind, allowed)
  end

  defp noted(changeset) do
    changeset
    |> validate_required([:note])
    |> validate_length(:note, min: 10, max: 2000)
  end
end
