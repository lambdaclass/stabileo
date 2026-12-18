defmodule StabileoRepo.Schemas.AiLedgerEntry do
  @moduledoc "Append-only: every change to an account's AI balance is one row, never updated or deleted."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiRequest}

  @type t :: %__MODULE__{}

  @kinds ~w(signup_grant admin_grant usage refund purchase subscription_grant promo_grant compensation expiry chargeback chargeback_reversal)
  @timestamps_opts [type: :utc_datetime_usec]

  schema "ai_ledger_entries" do
    field(:kind, :string)
    field(:amount_micros, :integer)
    field(:balance_after_micros, :integer)
    field(:note, :string)
    field(:source, :string)
    field(:external_id, :string)
    field(:mode, :string, default: "live")

    belongs_to(:account, Account)
    belongs_to(:ai_request, AiRequest)
    belongs_to(:admin, Account)

    timestamps(updated_at: false)
  end

  def kinds, do: @kinds

  def changeset(entry, attrs) do
    entry
    |> cast(attrs, [
      :account_id,
      :kind,
      :amount_micros,
      :balance_after_micros,
      :ai_request_id,
      :admin_id,
      :note,
      :source,
      :external_id,
      :mode
    ])
    |> validate_required([:account_id, :kind, :amount_micros, :balance_after_micros, :mode])
    |> validate_inclusion(:kind, @kinds)
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_number(:amount_micros, not_equal_to: 0)
    |> validate_length(:note, max: 500)
    |> assoc_constraint(:account)
    |> unique_constraint(:account_id, name: :ai_ledger_entries_one_signup_grant_index)
    |> unique_constraint(:ai_request_id, name: :ai_ledger_entries_one_usage_per_request_index)
    |> unique_constraint(:external_id, name: :ai_ledger_entries_source_external_id_index)
  end
end
