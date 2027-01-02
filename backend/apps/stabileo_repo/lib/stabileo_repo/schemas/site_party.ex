defmodule StabileoRepo.Schemas.SiteParty do
  @moduledoc """
  A side of a construction site: the firm or the person a paper comes from or goes to. It may have
  no account behind it, as a builder who only sends paper.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Site, SiteMember}

  @type t :: %__MODULE__{}

  @roles ~w(direction designer builder subcontractor laboratory inspection owner)

  schema "site_parties" do
    field(:name, :string)
    field(:role, :string)
    field(:is_active, :boolean, default: true)

    belongs_to(:site, Site)
    has_many(:members, SiteMember, foreign_key: :party_id)

    timestamps()
  end

  def roles, do: @roles

  def create_changeset(party, attrs) do
    party
    |> cast(attrs, [:site_id, :name, :role])
    |> validate_required([:site_id, :name, :role])
    |> validate_common()
    |> assoc_constraint(:site)
  end

  def update_changeset(party, attrs) do
    party
    |> cast(attrs, [:name, :role])
    |> validate_required([:name, :role])
    |> validate_common()
  end

  def remove_changeset(party), do: change(party, is_active: false)

  defp validate_common(changeset) do
    changeset
    |> update_change(:name, &trim/1)
    |> validate_length(:name, min: 1, max: 200)
    |> validate_inclusion(:role, @roles)
  end

  defp trim(value) when is_binary(value), do: String.trim(value)
  defp trim(value), do: value
end
