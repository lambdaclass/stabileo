defmodule StabileoRepo.Schemas.BillingSimulatedEntity do
  @moduledoc "The simulated provider's own records, in Paddle's shape. Never read outside the simulator."

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "billing_simulated_entities" do
    field(:kind, :string)
    field(:external_id, :string)
    field(:data, :map)

    timestamps()
  end

  def changeset(entity, attrs) do
    entity
    |> cast(attrs, [:kind, :external_id, :data])
    |> validate_required([:kind, :external_id, :data])
    |> validate_inclusion(:kind, ~w(customer transaction subscription adjustment event))
    |> unique_constraint([:kind, :external_id])
  end
end
