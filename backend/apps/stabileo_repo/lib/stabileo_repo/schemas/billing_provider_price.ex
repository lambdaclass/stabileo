defmodule StabileoRepo.Schemas.BillingProviderPrice do
  @moduledoc "The id a payment provider gives one price version, per mode: a sandbox id is never a live id."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.BillingPrice

  @type t :: %__MODULE__{}

  schema "billing_provider_prices" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_product_id, :string)
    field(:external_price_id, :string)

    belongs_to(:price, BillingPrice)

    timestamps()
  end

  def changeset(row, attrs) do
    row
    |> cast(attrs, [:price_id, :provider, :mode, :external_product_id, :external_price_id])
    |> validate_required([:price_id, :provider, :mode, :external_price_id])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_length(:external_price_id, max: 255)
    |> validate_length(:external_product_id, max: 255)
    |> assoc_constraint(:price)
    |> unique_constraint([:provider, :mode, :external_price_id])
    |> unique_constraint([:price_id, :provider, :mode])
  end
end
