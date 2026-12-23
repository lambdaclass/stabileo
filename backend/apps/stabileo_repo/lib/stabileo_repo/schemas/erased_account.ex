defmodule StabileoRepo.Schemas.ErasedAccount do
  @moduledoc "The SHA-256 of an erased account's id, kept only while a backup could bring the account back."

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}

  @timestamps_opts [type: :utc_datetime, updated_at: false]

  schema "erased_accounts" do
    field(:account_hash, :string)
    field(:erased_at, :utc_datetime)
    field(:expires_at, :utc_datetime)

    timestamps()
  end

  def changeset(erased, attrs) do
    erased
    |> cast(attrs, [:account_hash, :erased_at, :expires_at])
    |> validate_required([:account_hash, :erased_at, :expires_at])
    |> validate_format(:account_hash, ~r/\A[0-9a-f]{64}\z/)
    |> unique_constraint(:account_hash)
  end

  def hash(account_id), do: :crypto.hash(:sha256, account_id) |> Base.encode16(case: :lower)
end
