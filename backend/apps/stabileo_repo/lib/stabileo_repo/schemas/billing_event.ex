defmodule StabileoRepo.Schemas.BillingEvent do
  @moduledoc """
  A provider notification as it arrived, kept once per event id. Applying it again is a no-op, so a
  delivery repeated, delayed or raced is harmless.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}

  @statuses ~w(received processed ignored failed)
  @timestamps_opts [type: :utc_datetime_usec]

  schema "billing_events" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_id, :string)
    field(:event_type, :string)
    field(:occurred_at, :utc_datetime_usec)
    field(:payload, :map)
    field(:status, :string, default: "received")
    field(:attempts, :integer, default: 0)
    field(:last_error, :string)
    field(:processed_at, :utc_datetime_usec)
    field(:deliveries, :integer, default: 1)

    timestamps()
  end

  def statuses, do: @statuses

  def changeset(event, attrs) do
    event
    |> cast(attrs, [:provider, :mode, :external_id, :event_type, :occurred_at, :payload])
    |> validate_required([:provider, :mode, :external_id, :event_type, :payload])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_length(:external_id, max: 255)
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
