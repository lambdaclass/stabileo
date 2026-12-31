defmodule StabileoRepo.Schemas.AiProviderReading do
  @moduledoc """
  What OpenRouter answered about an environment's key at one moment, in millionths of a dollar.
  `fingerprint` tells one key from the next, so spending is never compared across a rotation.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.AiProviderMonitor

  @type t :: %__MODULE__{}

  @required [
    :environment,
    :taken_at,
    :fingerprint,
    :spent_day_micros,
    :spent_week_micros,
    :spent_month_micros,
    :spent_total_micros
  ]
  @optional [
    :limit_micros,
    :remaining_micros,
    :reset,
    :effective_scope,
    :effective_limit_micros,
    :effective_remaining_micros,
    :effective_reset,
    :effective_resets_at,
    :expires_at,
    :byok_in_limit,
    :byok_month_micros,
    :byok_total_micros,
    :balance_micros,
    :account_spent_micros
  ]

  schema "ai_provider_readings" do
    field(:environment, :string)
    field(:taken_at, :utc_datetime)
    field(:fingerprint, :string)
    field(:limit_micros, :integer)
    field(:remaining_micros, :integer)
    field(:reset, :string)
    field(:effective_scope, :string)
    field(:effective_limit_micros, :integer)
    field(:effective_remaining_micros, :integer)
    field(:effective_reset, :string)
    field(:effective_resets_at, :utc_datetime)
    field(:expires_at, :utc_datetime)
    field(:spent_day_micros, :integer)
    field(:spent_week_micros, :integer)
    field(:spent_month_micros, :integer)
    field(:spent_total_micros, :integer)
    field(:byok_in_limit, :boolean, default: false)
    field(:byok_month_micros, :integer, default: 0)
    field(:byok_total_micros, :integer, default: 0)
    field(:balance_micros, :integer)
    field(:account_spent_micros, :integer)

    timestamps(updated_at: false)
  end

  def changeset(reading, attrs) do
    reading
    |> cast(attrs, @required ++ @optional)
    |> validate_required(@required)
    |> validate_inclusion(:environment, AiProviderMonitor.environments())
    |> unique_constraint([:environment, :taken_at])
  end
end
