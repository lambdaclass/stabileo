defmodule StabileoRepo.Schemas.BillingProduct do
  @moduledoc "Something Stabileo sells: a plan (`free`, `pro`) or a credit pack. Its prices are versioned apart."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.BillingPrice

  @type t :: %__MODULE__{}

  @kinds ~w(plan credit_pack)
  @entitlements ~w(ai_service ai_monthly_credits priority_support team_seats)

  schema "billing_products" do
    field(:key, :string)
    field(:kind, :string)
    field(:name, :string)
    field(:description, :string)
    field(:entitlements, :map, default: %{})
    field(:position, :integer, default: 0)
    field(:is_active, :boolean, default: true)

    has_many(:prices, BillingPrice, foreign_key: :product_id)

    timestamps()
  end

  def kinds, do: @kinds
  def entitlements, do: @entitlements

  def changeset(product, attrs) do
    product
    |> cast(attrs, [:key, :kind, :name, :description, :entitlements, :position, :is_active])
    |> validate_required([:key, :kind, :name])
    |> validate_format(:key, ~r/^[a-z0-9_]{2,40}$/)
    |> validate_inclusion(:kind, @kinds)
    |> validate_length(:name, max: 80)
    |> validate_length(:description, max: 500)
    |> validate_entitlements()
    |> unique_constraint(:key)
  end

  defp validate_entitlements(changeset) do
    validate_change(changeset, :entitlements, fn :entitlements, map ->
      unknown = Map.keys(map) -- @entitlements

      if unknown == [],
        do: [],
        else: [entitlements: "has unknown keys: #{Enum.join(unknown, ", ")}"]
    end)
  end
end
