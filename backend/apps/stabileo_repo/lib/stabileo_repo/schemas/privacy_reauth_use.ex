defmodule StabileoRepo.Schemas.PrivacyReauthUse do
  @moduledoc "A spent re-authentication code, kept as a hash so the same code cannot act twice."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.PrivacyRequest

  @type t :: %__MODULE__{}

  schema "privacy_reauth_uses" do
    field(:code_hash, :string)
    field(:consumed_at, :utc_datetime)

    belongs_to(:request, PrivacyRequest)

    timestamps(updated_at: false)
  end

  def changeset(use, attrs) do
    use
    |> cast(attrs, [:code_hash, :consumed_at, :request_id])
    |> validate_required([:code_hash, :consumed_at])
    |> validate_length(:code_hash, is: 64)
    |> unique_constraint(:code_hash)
    |> assoc_constraint(:request)
  end

  def hash(code) when is_binary(code),
    do: :crypto.hash(:sha256, code) |> Base.encode16(case: :lower)
end
