defmodule StabileoRepo.Schemas.SiteInvitation do
  @moduledoc """
  A link that lets one person in, once. Only the hashes of the link and of the address are kept, and
  a hint of the address for whoever invited.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, Site, SiteMember, SiteParty}

  @type t :: %__MODULE__{}

  schema "site_invitations" do
    field(:access, :string)
    field(:email_hash, :binary, redact: true)
    field(:email_hint, :string)
    field(:token_hash, :binary, redact: true)
    field(:expires_at, :utc_datetime)
    field(:accepted_at, :utc_datetime)
    field(:is_active, :boolean, default: true)

    belongs_to(:site, Site)
    belongs_to(:party, SiteParty)
    belongs_to(:invited_by, Account)

    timestamps()
  end

  @required [
    :site_id,
    :party_id,
    :invited_by_id,
    :access,
    :email_hash,
    :email_hint,
    :token_hash,
    :expires_at
  ]

  def create_changeset(invitation, attrs) do
    invitation
    |> cast(attrs, @required)
    |> validate_required(@required)
    |> validate_inclusion(:access, SiteMember.levels())
    |> unique_constraint(:email,
      name: :site_invitations_pending_index,
      message: "was already invited"
    )
    |> unique_constraint(:token_hash)
    |> foreign_key_constraint(:party_id)
    |> assoc_constraint(:site)
  end

  def accept_changeset(invitation, at), do: change(invitation, accepted_at: at)
  def revoke_changeset(invitation), do: change(invitation, is_active: false)
end
