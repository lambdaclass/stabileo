defmodule StabileoRepo.Schemas.AiSpendQuote do
  @moduledoc """
  A price the server gave for one AI operation: what was asked (operation, tier, model, sheets),
  what it may cost at most and whether the person has to confirm it. A reservation names a quote,
  never an amount, so what is set aside is always the server's figure.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec, updated_at: false]

  schema "ai_spend_quotes" do
    field(:mode, :string)
    field(:operation, :string)
    field(:tier, :string)
    field(:model, :string)
    field(:sheets, :integer)
    field(:micros, :integer)
    field(:needs_confirmation, :boolean)
    field(:source, :string)
    field(:expires_at, :utc_datetime_usec)

    belongs_to(:account, Account)

    timestamps()
  end

  def changeset(quote, attrs) do
    quote
    |> cast(attrs, [
      :account_id,
      :mode,
      :operation,
      :tier,
      :model,
      :sheets,
      :micros,
      :needs_confirmation,
      :source,
      :expires_at
    ])
    |> validate_required([
      :account_id,
      :mode,
      :operation,
      :tier,
      :model,
      :micros,
      :needs_confirmation,
      :source,
      :expires_at
    ])
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_inclusion(:source, ~w(measured assumed))
    |> validate_number(:micros, greater_than: 0)
    |> validate_number(:sheets, greater_than: 0)
  end
end
