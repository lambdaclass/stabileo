defmodule StabileoRepo.Schemas.BillingRefundRequest do
  @moduledoc """
  A refund staff asked the provider for, written before the provider is called. While one is
  `requested` or `uncertain` (sent, but its answer was lost) no other refund of the same
  transaction can be asked for; it becomes `sent`, `failed` or, once the provider's adjustment is
  seen, `confirmed`. An uncertain request is settled by that adjustment or by staff after checking
  the provider (`not_sent`).
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, BillingTransaction}

  @statuses ~w(requested sent uncertain failed confirmed not_sent)
  @open ~w(requested uncertain)

  schema "billing_refund_requests" do
    field(:provider, :string)
    field(:mode, :string)
    field(:type, :string)
    field(:amount, :integer)
    field(:reason, :string)
    field(:status, :string, default: "requested")
    field(:adjustment_external_id, :string)
    field(:error, :string)
    field(:sent_at, :utc_datetime_usec)
    field(:settled_at, :utc_datetime_usec)
    field(:settle_note, :string)

    belongs_to(:transaction, BillingTransaction)
    belongs_to(:admin, Account)
    belongs_to(:settled_by, Account)

    timestamps(type: :utc_datetime_usec)
  end

  def statuses, do: @statuses
  def open_statuses, do: @open

  def create_changeset(request, attrs) do
    request
    |> cast(attrs, [:provider, :mode, :type, :amount, :reason])
    |> put_assoc_id(:transaction_id, attrs)
    |> put_assoc_id(:admin_id, attrs)
    |> validate_required([:transaction_id, :provider, :mode, :type, :reason])
    |> validate_inclusion(:type, ~w(full partial))
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_number(:amount, greater_than: 0)
    |> validate_amount()
    |> foreign_key_constraint(:transaction_id)
    |> unique_constraint(:transaction_id,
      name: :billing_refund_requests_one_open_index,
      message: "has a refund in flight"
    )
  end

  def status_changeset(request, attrs) do
    request
    |> cast(attrs, [:status, :adjustment_external_id, :error, :sent_at, :settled_at, :settle_note])
    |> put_assoc_id(:settled_by_id, attrs)
    |> validate_required([:status])
    |> validate_inclusion(:status, @statuses)
  end

  defp put_assoc_id(changeset, key, attrs) do
    case Map.fetch(attrs, key) do
      {:ok, value} -> put_change(changeset, key, value)
      :error -> changeset
    end
  end

  defp validate_amount(changeset) do
    case {get_field(changeset, :type), get_field(changeset, :amount)} do
      {"partial", nil} ->
        add_error(changeset, :amount, "can't be blank")

      {"full", amount} when not is_nil(amount) ->
        add_error(changeset, :amount, "must be empty for a full refund")

      _ ->
        changeset
    end
  end
end
