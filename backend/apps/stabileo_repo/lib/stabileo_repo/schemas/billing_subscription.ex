defmodule StabileoRepo.Schemas.BillingSubscription do
  @moduledoc """
  Stabileo's copy of a provider subscription. The provider is the source of truth for its state; a
  snapshot is applied only when it is newer than `provider_updated_at`, so late notifications never
  roll it back.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, BillingPrice}

  @type t :: %__MODULE__{}

  @statuses ~w(trialing active past_due paused canceled)
  @live ~w(trialing active past_due paused)

  schema "billing_subscriptions" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_id, :string)
    field(:external_price_id, :string)
    field(:status, :string)
    field(:current_period_start, :utc_datetime)
    field(:current_period_end, :utc_datetime)
    field(:cancel_at_period_end, :boolean, default: false)
    field(:scheduled_change, :map)
    field(:started_at, :utc_datetime)
    field(:canceled_at, :utc_datetime)
    field(:provider_updated_at, :utc_datetime_usec)

    belongs_to(:account, Account)
    belongs_to(:price, BillingPrice)

    timestamps()
  end

  def statuses, do: @statuses
  def live_statuses, do: @live

  def changeset(subscription, attrs) do
    subscription
    |> cast(attrs, [
      :account_id,
      :provider,
      :mode,
      :external_id,
      :price_id,
      :external_price_id,
      :status,
      :current_period_start,
      :current_period_end,
      :cancel_at_period_end,
      :scheduled_change,
      :started_at,
      :canceled_at,
      :provider_updated_at
    ])
    |> validate_required([:account_id, :provider, :mode, :external_id, :status])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:status, @statuses)
    |> assoc_constraint(:account)
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
