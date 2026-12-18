defmodule StabileoRepo.Schemas.BillingTransaction do
  @moduledoc """
  Money the provider reports: one row per provider transaction, amounts in the minor unit of
  `currency`. `fee` and `earnings` are what the provider reports, never computed here; `payout_*`
  are the same in the currency the provider pays out in.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{
    Account,
    AiCreditLot,
    BillingOrder,
    BillingPrice,
    BillingSubscription
  }

  @type t :: %__MODULE__{}

  @kinds ~w(subscription_first subscription_renewal subscription_change credit_pack payment_method other)
  @statuses ~w(draft ready billed paid completed canceled past_due failed)
  @money [
    :subtotal,
    :discount,
    :tax,
    :total,
    :fee,
    :earnings,
    :payout_total,
    :payout_fee,
    :payout_earnings
  ]

  schema "billing_transactions" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_id, :string)
    field(:kind, :string)
    field(:status, :string)
    field(:origin, :string)
    field(:currency, :string)
    field(:subtotal, :integer, default: 0)
    field(:discount, :integer, default: 0)
    field(:tax, :integer, default: 0)
    field(:total, :integer, default: 0)
    field(:fee, :integer)
    field(:earnings, :integer)
    field(:payout_currency, :string)
    field(:payout_total, :integer)
    field(:payout_fee, :integer)
    field(:payout_earnings, :integer)
    field(:refunded_amount, :integer, default: 0)
    field(:country, :string)
    field(:invoice_number, :string)
    field(:period_start, :utc_datetime)
    field(:period_end, :utc_datetime)
    field(:billed_at, :utc_datetime)
    field(:credits_granted_micros, :integer, default: 0)
    field(:credits_reversed_micros, :integer, default: 0)
    field(:provider_updated_at, :utc_datetime_usec)
    field(:external_subscription_id, :string)
    field(:item_id, :string)

    belongs_to(:account, Account)
    belongs_to(:order, BillingOrder)
    belongs_to(:subscription, BillingSubscription)
    belongs_to(:price, BillingPrice)
    belongs_to(:lot, AiCreditLot)

    timestamps()
  end

  def kinds, do: @kinds
  def statuses, do: @statuses

  def changeset(transaction, attrs) do
    transaction
    |> cast(
      attrs,
      [
        :account_id,
        :provider,
        :mode,
        :external_id,
        :order_id,
        :subscription_id,
        :price_id,
        :kind,
        :status,
        :origin,
        :currency,
        :payout_currency,
        :refunded_amount,
        :country,
        :invoice_number,
        :period_start,
        :period_end,
        :billed_at,
        :credits_granted_micros,
        :credits_reversed_micros,
        :lot_id,
        :provider_updated_at,
        :external_subscription_id,
        :item_id
      ] ++ @money
    )
    |> validate_required([:provider, :mode, :external_id, :kind, :status])
    |> validate_inclusion(:provider, ~w(paddle simulated))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:status, @statuses)
    |> validate_number(:refunded_amount, greater_than_or_equal_to: 0)
    |> validate_number(:credits_granted_micros, greater_than_or_equal_to: 0)
    |> validate_number(:credits_reversed_micros, greater_than_or_equal_to: 0)
    |> validate_format(:country, ~r/^[A-Z]{2}$/)
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
