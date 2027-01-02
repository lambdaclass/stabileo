defmodule StabileoRepo.Schemas.SiteMember do
  @moduledoc """
  An account acting for one party of a site. `manager` also runs the site's people, `writer` loads
  and sends what its party may, `reader` only looks.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Site, SiteParty}

  @type t :: %__MODULE__{}

  @levels ~w(manager writer reader)

  schema "site_members" do
    field(:access, :string)
    field(:is_active, :boolean, default: true)

    belongs_to(:site, Site)
    belongs_to(:party, SiteParty)
    belongs_to(:account, Account)

    timestamps()
  end

  def levels, do: @levels

  def create_changeset(member, attrs) do
    member
    |> cast(attrs, [:site_id, :party_id, :account_id, :access])
    |> validate_required([:site_id, :party_id, :account_id, :access])
    |> validate_inclusion(:access, @levels)
    |> unique_constraint(:account_id, name: :site_members_site_id_account_id_index)
    |> foreign_key_constraint(:party_id)
    |> assoc_constraint(:site)
    |> assoc_constraint(:account)
  end

  def update_changeset(member, attrs) do
    member
    |> cast(attrs, [:party_id, :access])
    |> validate_required([:party_id, :access])
    |> validate_inclusion(:access, @levels)
    |> foreign_key_constraint(:party_id)
  end

  def remove_changeset(member), do: change(member, is_active: false)
end
