defmodule StabileoRepo.Schemas.AiBalance do
  @moduledoc "One row per account and mode (`live`, or `test` for sandbox payments), in credit micros. Written only under a row lock, with its ledger entry."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  schema "ai_balances" do
    field(:balance_micros, :integer, default: 0)
    field(:mode, :string, default: "live")

    belongs_to(:account, Account)

    timestamps()
  end

  def changeset(balance, attrs) do
    balance
    |> cast(attrs, [:account_id, :balance_micros, :mode])
    |> validate_required([:account_id, :balance_micros, :mode])
    |> validate_inclusion(:mode, ~w(live test))
    |> assoc_constraint(:account)
    |> unique_constraint([:account_id, :mode])
    |> unique_constraint([:account_id, :mode], name: :ai_balances_account_id_index)
  end
end
