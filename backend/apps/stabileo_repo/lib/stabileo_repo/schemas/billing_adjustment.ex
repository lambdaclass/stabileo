defmodule StabileoRepo.Schemas.BillingAdjustment do
  @moduledoc "A refund, chargeback or credit note on a transaction, as the provider reports it."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, BillingTransaction}

  @type t :: %__MODULE__{}

  @actions ~w(refund credit chargeback chargeback_reverse chargeback_warning chargeback_warning_reverse credit_reverse)
  @statuses ~w(pending_approval approved rejected reversed)

  schema "billing_adjustments" do
    field(:provider, :string)
    field(:mode, :string)
    field(:external_id, :string)
    field(:action, :string)
    field(:type, :string)
    field(:status, :string)
    field(:currency, :string)
    field(:amount, :integer, default: 0)
    field(:tax, :integer, default: 0)
    field(:reason, :string)
    field(:credits_reversed_micros, :integer, default: 0)
    field(:applied_at, :utc_datetime)
    field(:provider_updated_at, :utc_datetime_usec)
    field(:credits_unrecovered_micros, :integer, default: 0)
    field(:credits_restored_micros, :integer, default: 0)
    field(:restored_at, :utc_datetime_usec)
    belongs_to(:restored_by, StabileoRepo.Schemas.Account)
    field(:restored_source_id, :string)
    belongs_to(:reverses_adjustment, __MODULE__)
    field(:taken_origin, :string)
    field(:taken_starts_at, :utc_datetime_usec)
    field(:taken_expires_at, :utc_datetime_usec)
    field(:taken_lot_id, :binary_id)
    field(:taken_grant_id, :binary_id)

    belongs_to(:transaction, BillingTransaction)
    belongs_to(:account, Account)
    belongs_to(:requested_by, Account)

    timestamps()
  end

  def actions, do: @actions
  def statuses, do: @statuses

  def changeset(adjustment, attrs) do
    adjustment
    |> cast(attrs, [
      :transaction_id,
      :account_id,
      :provider,
      :mode,
      :external_id,
      :action,
      :type,
      :status,
      :currency,
      :amount,
      :tax,
      :reason,
      :credits_reversed_micros,
      :applied_at,
      :requested_by_id,
      :provider_updated_at,
      :credits_unrecovered_micros
    ])
    |> validate_required([
      :transaction_id,
      :provider,
      :mode,
      :external_id,
      :action,
      :type,
      :status
    ])
    |> validate_inclusion(:action, @actions)
    |> validate_inclusion(:type, ~w(full partial))
    |> validate_inclusion(:status, @statuses)
    |> validate_number(:amount, greater_than_or_equal_to: 0)
    |> validate_length(:reason, max: 1000)
    |> assoc_constraint(:transaction)
    |> unique_constraint([:provider, :mode, :external_id])
  end
end
