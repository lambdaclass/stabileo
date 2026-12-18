defmodule StabileoRepo.Schemas.AiCreditHoldEvent do
  @moduledoc """
  One thing that happened to a hold: reserved, a step started or was charged or failed, the
  operation finished, what was left was released, the hold ran out or was cancelled. A step key is
  charged once: a second `consumed` row for it is refused by a partial unique index.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AiCreditHold}

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec, updated_at: false]
  @kinds ~w(reserved executing consumed step_failed finalized released expired failed cancelled)

  schema "ai_credit_hold_events" do
    field(:seq, :integer, read_after_writes: true)
    field(:mode, :string)
    field(:kind, :string)
    field(:step_key, :string)
    field(:request_digest, :string)
    field(:micros, :integer, default: 0)
    field(:detail, :map, default: %{})

    belongs_to(:hold, AiCreditHold)
    belongs_to(:account, Account)

    timestamps()
  end

  def kinds, do: @kinds

  def changeset(event, attrs) do
    event
    |> cast(attrs, [
      :hold_id,
      :account_id,
      :mode,
      :kind,
      :step_key,
      :request_digest,
      :micros,
      :detail,
      :inserted_at
    ])
    |> validate_required([:hold_id, :account_id, :mode, :kind])
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:kind, @kinds)
    |> validate_number(:micros, greater_than_or_equal_to: 0)
    |> unique_constraint([:hold_id, :step_key], name: :ai_credit_hold_events_consumed_step_index)
  end
end
