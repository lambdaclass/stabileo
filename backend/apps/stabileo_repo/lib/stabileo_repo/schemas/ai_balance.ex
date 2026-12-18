defmodule StabileoRepo.Schemas.AiBalance do
  @moduledoc "One row per account, in micro-dollars. Written only under a row lock, with its ledger entry."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  schema "ai_balances" do
    field(:balance_micros, :integer, default: 0)

    belongs_to(:account, Account)

    timestamps()
  end

  def changeset(balance, attrs) do
    balance
    |> cast(attrs, [:account_id, :balance_micros])
    |> validate_required([:account_id, :balance_micros])
    |> assoc_constraint(:account)
    |> unique_constraint(:account_id)
  end
end
