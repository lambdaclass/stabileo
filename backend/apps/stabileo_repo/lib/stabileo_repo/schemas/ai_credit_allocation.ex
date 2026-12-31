defmodule StabileoRepo.Schemas.AiCreditAllocation do
  @moduledoc "Append-only: how much of one ledger entry landed on, or came out of, one lot."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiCreditLot, AiLedgerEntry}

  @type t :: %__MODULE__{}

  @timestamps_opts [type: :utc_datetime_usec]

  schema "ai_credit_allocations" do
    field(:amount_micros, :integer)

    belongs_to(:account, Account)
    belongs_to(:ledger_entry, AiLedgerEntry)
    belongs_to(:lot, AiCreditLot)

    timestamps(updated_at: false)
  end

  def changeset(allocation, attrs) do
    allocation
    |> cast(attrs, [:account_id, :ledger_entry_id, :lot_id, :amount_micros])
    |> validate_required([:account_id, :ledger_entry_id, :lot_id, :amount_micros])
    |> validate_number(:amount_micros, not_equal_to: 0)
    |> assoc_constraint(:ledger_entry)
    |> assoc_constraint(:lot)
  end
end
