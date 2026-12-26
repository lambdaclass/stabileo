defmodule StabileoRepo.Schemas.AiScheduledGrant do
  @moduledoc """
  Credits paid for but not yet in force: a subscription period that starts after its payment was
  received. They are not in the balance and cannot be spent until `starts_at`; then the ledger posts
  them as a lot (`activated`). A cancellation, a refund before they start, or an end that falls
  before their start closes them without posting (`closed`).
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiLedgerEntry}

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]
  @statuses ~w(scheduled activated closed)

  schema "ai_scheduled_grants" do
    field(:mode, :string)
    field(:kind, :string)
    field(:amount_micros, :integer)
    field(:starts_at, :utc_datetime_usec)
    field(:status, :string, default: "scheduled")
    field(:lot_origin, :string)
    field(:lot_expires_at, :utc_datetime_usec)
    field(:lot_source_type, :string)
    field(:lot_source_id, :string)
    field(:source, :string)
    field(:external_id, :string)
    field(:note, :string)
    field(:closed_at, :utc_datetime_usec)
    field(:close_reason, :string)

    belongs_to(:account, Account)
    belongs_to(:ledger_entry, AiLedgerEntry)

    timestamps()
  end

  def statuses, do: @statuses

  def changeset(grant, attrs) do
    grant
    |> cast(attrs, [
      :account_id,
      :mode,
      :kind,
      :amount_micros,
      :starts_at,
      :status,
      :lot_origin,
      :lot_expires_at,
      :lot_source_type,
      :lot_source_id,
      :source,
      :external_id,
      :note,
      :ledger_entry_id,
      :closed_at,
      :close_reason
    ])
    |> validate_required([
      :account_id,
      :mode,
      :kind,
      :amount_micros,
      :starts_at,
      :lot_origin,
      :lot_source_type,
      :lot_source_id
    ])
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:status, @statuses)
    |> validate_number(:amount_micros, greater_than: 0)
    |> unique_constraint([:mode, :lot_source_type, :lot_source_id])
  end
end
