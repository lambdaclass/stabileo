defmodule StabileoRepo.Schemas.AiModeReset do
  @moduledoc """
  A moment a mode's credits were wiped: written by the rollback of the second credit migration for
  `test`. Billing records from before it are history only and are never turned into credits
  again, so replaying them after the migration is applied anew cannot rebuild what was wiped.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec, updated_at: false]

  schema "ai_mode_resets" do
    field(:mode, :string)
    field(:reset_at, :utc_datetime_usec)
    field(:reason, :string)

    timestamps()
  end

  def changeset(reset, attrs) do
    reset
    |> cast(attrs, [:mode, :reset_at, :reason])
    |> validate_required([:mode, :reset_at, :reason])
    |> validate_inclusion(:mode, ~w(live test))
  end
end
