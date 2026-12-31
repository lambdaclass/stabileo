defmodule StabileoRepo.Schemas.AiProviderAlert do
  @moduledoc """
  A condition that puts Stabileo AI at risk, from when it shows until it clears. One is open per
  environment and kind; when it worsens its `level` rises and it is notified again.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiProviderMonitor}

  @type t :: %__MODULE__{}

  @kinds ~w(usage reserve projection balance recharge refused provider credential stale spike expiry peer raise)
  @severities ~w(warning critical)
  @statuses ~w(open resolved)
  @deliveries ~w(pending sent failed off quiet)

  schema "ai_provider_alerts" do
    field(:environment, :string)
    field(:kind, :string)
    field(:level, :integer, default: 0)
    field(:severity, :string)
    field(:status, :string, default: "open")
    field(:details, :map, default: %{})
    field(:opened_at, :utc_datetime)
    field(:seen_at, :utc_datetime)
    field(:resolved_at, :utc_datetime)
    field(:acknowledged_at, :utc_datetime)
    field(:delivery, :string, default: "pending")
    field(:notified_at, :utc_datetime)
    field(:escalated_at, :utc_datetime)

    belongs_to(:acknowledged_by, Account)

    timestamps()
  end

  def kinds, do: @kinds
  def severities, do: @severities

  def changeset(alert, attrs) do
    alert
    |> cast(attrs, [
      :environment,
      :kind,
      :level,
      :severity,
      :status,
      :details,
      :opened_at,
      :seen_at,
      :resolved_at,
      :acknowledged_at,
      :acknowledged_by_id,
      :delivery,
      :notified_at,
      :escalated_at
    ])
    |> validate_required([
      :environment,
      :kind,
      :severity,
      :status,
      :opened_at,
      :seen_at,
      :delivery
    ])
    |> validate_inclusion(:environment, AiProviderMonitor.environments())
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:severity, @severities)
    |> validate_inclusion(:status, @statuses)
    |> validate_inclusion(:delivery, @deliveries)
    |> unique_constraint([:environment, :kind], name: :ai_provider_alerts_open_index)
  end
end
