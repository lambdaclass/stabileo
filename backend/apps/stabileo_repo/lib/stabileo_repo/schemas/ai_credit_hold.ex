defmodule StabileoRepo.Schemas.AiCreditHold do
  @moduledoc """
  Credits set aside for one operation before it runs: not spent, but no longer available to
  anything else until the operation consumes them, releases what is left, or the hold runs out.
  One per account, mode and idempotency key, so a double click or a retry finds the same hold.
  The amount, operation, tier, model and sheets come from the quote it was made from.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]
  @statuses ~w(open settled released expired failed cancelled)

  schema "ai_credit_holds" do
    field(:mode, :string)
    field(:operation, :string)
    field(:idempotency_key, :string)
    field(:reserved_micros, :integer)
    field(:consumed_micros, :integer, default: 0)
    field(:status, :string, default: "open")
    field(:expires_at, :utc_datetime_usec)
    field(:closed_at, :utc_datetime_usec)
    field(:quote_id, :binary_id)
    field(:tier, :string)
    field(:model, :string)
    field(:sheets, :integer)
    field(:steps, :integer, default: 0)

    belongs_to(:account, Account)

    timestamps()
  end

  def statuses, do: @statuses

  def changeset(hold, attrs) do
    hold
    |> cast(attrs, [
      :account_id,
      :mode,
      :operation,
      :idempotency_key,
      :reserved_micros,
      :consumed_micros,
      :status,
      :expires_at,
      :closed_at,
      :quote_id,
      :tier,
      :model,
      :sheets,
      :steps
    ])
    |> validate_required([
      :account_id,
      :mode,
      :operation,
      :idempotency_key,
      :reserved_micros,
      :expires_at
    ])
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:status, @statuses)
    |> validate_length(:idempotency_key, min: 8, max: 100)
    |> validate_number(:reserved_micros, greater_than: 0)
    |> validate_number(:consumed_micros, greater_than_or_equal_to: 0)
    |> validate_number(:steps, greater_than_or_equal_to: 0)
    |> unique_constraint([:account_id, :mode, :idempotency_key])
  end
end
