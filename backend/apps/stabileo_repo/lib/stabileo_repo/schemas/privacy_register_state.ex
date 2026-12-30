defmodule StabileoRepo.Schemas.PrivacyRegisterState do
  @moduledoc """
  What this database knows of the head of the register outside the machine, in one row.
  `token` is the one last seen there and `next_token` one issued and not seen yet. A head with any
  other token was written by a later state of the database, so this one is a restored copy. `beats`
  only grows, whatever the clock does.
  """

  use Ecto.Schema

  @type t :: %__MODULE__{}

  @primary_key {:id, :integer, autogenerate: false}
  @timestamps_opts [type: :utc_datetime]

  schema "privacy_register_state" do
    field(:token, :string)
    field(:next_token, :string)
    field(:beats, :integer, default: 0)
    field(:beat_at, :utc_datetime)
    field(:problem, :string)

    timestamps()
  end
end
