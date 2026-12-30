defmodule StabileoRepo.Schemas.AiLimitChange do
  @moduledoc """
  One change of the limit of the key an environment uses at OpenRouter, asked for by a person or
  made by the automatic raise, and what became of it. Only one can be open per environment.

  `pending`: claimed, its outcome unknown until `sent_at` and after. `uncertain`: sent, and
  OpenRouter has not said what the limit is. `refused`: never sent. `failed`: sent and not made.
  `superseded`: somebody set another amount meanwhile.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiProviderMonitor}

  @type t :: %__MODULE__{}

  @origins ~w(admin automatic)
  @open ~w(pending uncertain)
  @settled ~w(confirmed refused failed superseded)

  schema "ai_limit_changes" do
    field(:environment, :string)
    field(:origin, :string)
    field(:status, :string, default: "pending")
    field(:failure, :string)
    field(:previous_micros, :integer)
    field(:requested_micros, :integer)
    field(:found_micros, :integer)
    field(:reset, :string)
    field(:period_on, :date)
    field(:requested_at, :utc_datetime)
    field(:sent_at, :utc_datetime)
    field(:settled_at, :utc_datetime)

    belongs_to(:admin, Account)

    timestamps()
  end

  def open_statuses, do: @open

  def changeset(change, attrs) do
    change
    |> cast(attrs, [
      :environment,
      :origin,
      :admin_id,
      :status,
      :failure,
      :previous_micros,
      :requested_micros,
      :found_micros,
      :reset,
      :period_on,
      :requested_at,
      :sent_at,
      :settled_at
    ])
    |> validate_required([:environment, :origin, :status, :requested_micros, :requested_at])
    |> validate_inclusion(:environment, AiProviderMonitor.environments())
    |> validate_inclusion(:origin, @origins)
    |> validate_inclusion(:status, @open ++ @settled)
    |> validate_number(:requested_micros, greater_than: 0)
    |> foreign_key_constraint(:admin_id)
    |> unique_constraint(:environment, name: :ai_limit_changes_open_index)
  end
end
