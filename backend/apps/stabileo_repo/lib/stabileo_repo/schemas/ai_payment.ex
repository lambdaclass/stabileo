defmodule StabileoRepo.Schemas.AiPayment do
  @moduledoc "One checkout started to buy AI balance. `external_id` is the payment source's id for it."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  @sources ~w(stripe)
  @statuses ~w(pending paid failed expired refunded disputed)

  schema "ai_payments" do
    field(:source, :string)
    field(:external_id, :string)
    field(:external_payment_id, :string)
    field(:amount_cents, :integer)
    field(:currency, :string, default: "usd")
    field(:status, :string, default: "pending")
    field(:refunded_cents, :integer, default: 0)
    field(:paid_at, :utc_datetime)

    belongs_to(:account, Account)

    timestamps()
  end

  def sources, do: @sources
  def statuses, do: @statuses

  def start_changeset(payment, attrs) do
    payment
    |> cast(attrs, [:account_id, :source, :amount_cents, :currency])
    |> validate_required([:account_id, :source, :amount_cents, :currency])
    |> validate_inclusion(:source, @sources)
    |> validate_inclusion(:currency, ["usd"])
    |> validate_number(:amount_cents, greater_than: 0)
    |> assoc_constraint(:account)
  end

  def update_changeset(payment, attrs) do
    payment
    |> cast(attrs, [:external_id, :external_payment_id, :status, :refunded_cents, :paid_at])
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
    |> validate_number(:refunded_cents, greater_than_or_equal_to: 0)
    |> validate_length(:external_id, max: 255)
    |> validate_length(:external_payment_id, max: 255)
    |> unique_constraint(:external_id, name: :ai_payments_source_external_id_index)
  end
end
