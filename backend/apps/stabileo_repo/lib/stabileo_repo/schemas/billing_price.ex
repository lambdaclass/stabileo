defmodule StabileoRepo.Schemas.BillingPrice do
  @moduledoc """
  One version of a product's price. Amounts are integers in the currency's minor unit. A version is
  never edited once created: a new price is a new version, and a subscription keeps the version it
  was sold on until it is moved explicitly. `credits` are whole credits per period or per purchase.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{BillingProduct, BillingProviderPrice}

  @type t :: %__MODULE__{}

  @intervals ~w(month year)
  @currencies ~w(USD EUR ARS BRL MXN COP CLP GBP)

  schema "billing_prices" do
    field(:version, :integer)
    field(:currency, :string)
    field(:unit_amount, :integer)
    field(:interval, :string)
    field(:interval_count, :integer, default: 1)
    field(:credits, :integer, default: 0)
    field(:credit_expiry, :string)
    field(:region, :string)
    field(:is_active, :boolean, default: true)
    field(:note, :string)

    belongs_to(:product, BillingProduct)
    has_many(:provider_prices, BillingProviderPrice, foreign_key: :price_id)

    timestamps()
  end

  def currencies, do: @currencies
  def intervals, do: @intervals

  def changeset(price, attrs) do
    price
    |> cast(attrs, [
      :product_id,
      :version,
      :currency,
      :unit_amount,
      :interval,
      :interval_count,
      :credits,
      :credit_expiry,
      :region,
      :is_active,
      :note
    ])
    |> validate_required([:product_id, :version, :currency, :unit_amount, :credit_expiry])
    |> validate_inclusion(:currency, @currencies)
    |> validate_inclusion(:interval, @intervals)
    |> validate_number(:version, greater_than: 0)
    |> validate_number(:unit_amount, greater_than_or_equal_to: 0)
    |> validate_number(:interval_count, greater_than: 0, less_than_or_equal_to: 12)
    |> validate_number(:credits, greater_than_or_equal_to: 0, less_than_or_equal_to: 10_000_000)
    |> validate_format(:credit_expiry, ~r/^(period_end|never|days:[1-9][0-9]{0,3})$/)
    |> validate_format(:region, ~r/^[A-Z]{2}$/)
    |> validate_length(:note, max: 500)
    |> assoc_constraint(:product)
    |> unique_constraint([:product_id, :version])
  end

  @doc "Only `is_active` changes on a version that exists."
  def activation_changeset(price, active), do: change(price, is_active: active)

  def recurring?(%__MODULE__{interval: interval}), do: interval in @intervals
end
