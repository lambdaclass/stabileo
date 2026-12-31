defmodule StabileoRepo.Schemas.BillingOrder do
  @moduledoc """
  A checkout Stabileo opened for an account, written before the person leaves for the provider's
  page. It names what was offered; what was paid comes only from the provider.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, BillingPrice, BillingSubscription}

  @type t :: %__MODULE__{}

  @kinds ~w(subscription credit_pack payment_method)
  @statuses ~w(open completed failed expired canceled)

  schema "billing_orders" do
    field(:provider, :string)
    field(:mode, :string)
    field(:kind, :string)
    field(:status, :string, default: "open")
    field(:external_id, :string)
    field(:checkout_url, :string)
    field(:completed_at, :utc_datetime)
    field(:expires_at, :utc_datetime)

    belongs_to(:account, Account)
    belongs_to(:price, BillingPrice)
    belongs_to(:subscription, BillingSubscription)

    timestamps()
  end

  def statuses, do: @statuses

  def create_changeset(order, attrs) do
    order
    |> cast(attrs, [
      :account_id,
      :provider,
      :mode,
      :kind,
      :price_id,
      :subscription_id,
      :expires_at
    ])
    |> validate_required([:account_id, :provider, :mode, :kind])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:kind, @kinds)
    |> assoc_constraint(:account)
  end

  def update_changeset(order, attrs) do
    order
    |> cast(attrs, [:status, :external_id, :checkout_url, :completed_at])
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
    |> validate_length(:external_id, max: 255)
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
