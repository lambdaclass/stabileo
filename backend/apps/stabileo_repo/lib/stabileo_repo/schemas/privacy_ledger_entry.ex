defmodule StabileoRepo.Schemas.PrivacyLedgerEntry do
  @moduledoc """
  One signed line of the erasure ledger, exactly as it is written in the register outside the
  machine. `published_at` is when the register was seen to hold it; nil while only this database does.
  """

  use Ecto.Schema

  @type t :: %__MODULE__{}

  @primary_key {:seq, :integer, autogenerate: false}
  @timestamps_opts [type: :utc_datetime, updated_at: false]

  schema "privacy_ledger_entries" do
    field(:line, :string)
    field(:published_at, :utc_datetime)

    timestamps()
  end
end
