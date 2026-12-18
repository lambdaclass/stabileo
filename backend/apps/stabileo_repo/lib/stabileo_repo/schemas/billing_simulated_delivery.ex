defmodule StabileoRepo.Schemas.BillingSimulatedDelivery do
  @moduledoc "A simulated notification held back to arrive late."

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "billing_simulated_deliveries" do
    field(:raw_body, :string)
    field(:event_id, :string)
    field(:deliver_after, :utc_datetime_usec)
    field(:delivered_at, :utc_datetime_usec)

    timestamps(updated_at: false)
  end

  def changeset(delivery, attrs) do
    delivery
    |> cast(attrs, [:raw_body, :event_id, :deliver_after])
    |> validate_required([:raw_body, :event_id, :deliver_after])
  end
end
