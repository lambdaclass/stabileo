defmodule StabileoRepo.Schemas.AiProviderMonitor do
  @moduledoc """
  The state of reading OpenRouter's account for one environment, and the row whose lock keeps two
  servers from reading or alerting twice. `snapshot` holds what another environment answered.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}

  @environments ~w(production staging development test)

  schema "ai_provider_monitors" do
    field(:environment, :string)
    field(:next_sample_at, :utc_datetime)
    field(:last_attempt_at, :utc_datetime)
    field(:last_ok_at, :utc_datetime)
    field(:failures, :integer, default: 0)
    field(:failure, :string)
    field(:fingerprint, :string)
    field(:rotated_at, :utc_datetime)
    field(:balance_failure, :string)
    field(:snapshot, :map)

    timestamps()
  end

  def environments, do: @environments

  def changeset(monitor, attrs) do
    monitor
    |> cast(attrs, [
      :environment,
      :next_sample_at,
      :last_attempt_at,
      :last_ok_at,
      :failures,
      :failure,
      :fingerprint,
      :rotated_at,
      :balance_failure,
      :snapshot
    ])
    |> validate_required([:environment, :next_sample_at, :failures])
    |> validate_inclusion(:environment, @environments)
    |> validate_number(:failures, greater_than_or_equal_to: 0)
    |> unique_constraint(:environment)
  end
end
