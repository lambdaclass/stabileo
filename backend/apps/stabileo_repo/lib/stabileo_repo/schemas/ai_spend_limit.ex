defmodule StabileoRepo.Schemas.AiSpendLimit do
  @moduledoc "An account's own limits on AI spending, per mode; nil means the policy's default."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}
  @timestamps_opts [type: :utc_datetime_usec]

  schema "ai_spend_limits" do
    field(:mode, :string)
    field(:monthly_cap_micros, :integer)
    field(:per_operation_cap_micros, :integer)
    field(:confirm_above_micros, :integer)

    belongs_to(:account, Account)

    timestamps()
  end

  def changeset(limit, attrs) do
    limit
    |> cast(attrs, [
      :account_id,
      :mode,
      :monthly_cap_micros,
      :per_operation_cap_micros,
      :confirm_above_micros
    ])
    |> validate_required([:account_id, :mode])
    |> validate_inclusion(:mode, ~w(live test))
    |> validate_number(:monthly_cap_micros, greater_than: 0)
    |> validate_number(:per_operation_cap_micros, greater_than: 0)
    |> validate_number(:confirm_above_micros, greater_than_or_equal_to: 0)
    |> unique_constraint([:account_id, :mode])
  end
end
