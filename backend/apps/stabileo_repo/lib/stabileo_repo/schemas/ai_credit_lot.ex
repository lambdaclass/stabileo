defmodule StabileoRepo.Schemas.AiCreditLot do
  @moduledoc """
  Credits from one grant, kept apart so they can expire and be spent in order. `remaining_micros`
  changes only under the account's balance lock, in step with `ai_balances`.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiLedgerEntry}

  @type t :: %__MODULE__{}

  @modes ~w(live test)
  @origins ~w(subscription purchase welcome promo admin compensation legacy)
  @timestamps_opts [type: :utc_datetime_usec]

  schema "ai_credit_lots" do
    field(:mode, :string, default: "live")
    field(:origin, :string)
    field(:granted_micros, :integer)
    field(:remaining_micros, :integer)
    field(:expires_at, :utc_datetime_usec)
    field(:source_type, :string)
    field(:source_id, :string)

    belongs_to(:account, Account)
    belongs_to(:ledger_entry, AiLedgerEntry)

    timestamps()
  end

  def modes, do: @modes
  def origins, do: @origins

  def changeset(lot, attrs) do
    lot
    |> cast(attrs, [
      :account_id,
      :mode,
      :origin,
      :granted_micros,
      :remaining_micros,
      :expires_at,
      :source_type,
      :source_id,
      :ledger_entry_id
    ])
    |> validate_required([:account_id, :mode, :origin, :granted_micros, :remaining_micros])
    |> validate_inclusion(:mode, @modes)
    |> validate_inclusion(:origin, @origins)
    |> validate_number(:granted_micros, greater_than: 0)
    |> validate_number(:remaining_micros, greater_than_or_equal_to: 0)
    |> validate_remaining()
    |> validate_length(:source_type, max: 60)
    |> validate_length(:source_id, max: 255)
    |> assoc_constraint(:account)
    |> unique_constraint([:mode, :source_type, :source_id],
      name: :ai_credit_lots_one_per_source_index
    )
  end

  defp validate_remaining(changeset) do
    granted = get_field(changeset, :granted_micros)
    remaining = get_field(changeset, :remaining_micros)

    if is_integer(granted) and is_integer(remaining) and remaining > granted,
      do: add_error(changeset, :remaining_micros, "must not exceed what was granted"),
      else: changeset
  end
end
