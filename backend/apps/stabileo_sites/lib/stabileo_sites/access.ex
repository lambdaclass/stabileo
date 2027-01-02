defmodule StabileoSites.Access do
  @moduledoc """
  What an account may do on a site. Everything that reads or writes a site starts from `scope/2`,
  so a site one is not in answers the same as one that does not exist.
  """

  import Ecto.Query

  alias StabileoRepo.{Features, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    Site,
    SiteDocument,
    SiteDocumentShare,
    SiteMember,
    SiteParty
  }

  @sees_addressed ~w(direction designer)

  defmodule Scope do
    @moduledoc "An account inside a site: the party it acts for and its level."
    @enforce_keys [:account, :site, :member, :party]
    defstruct [:account, :site, :member, :party]
  end

  def enabled do
    if Features.sites_enabled?(), do: :ok, else: {:error, :sites_disabled}
  end

  def scope(%Account{} = account, site_id) do
    with :ok <- enabled(),
         {:ok, id} <- cast_id(site_id),
         {site, member, party} <- Repo.one(membership(account.id, id)) do
      {:ok, %Scope{account: account, site: site, member: member, party: party}}
    else
      {:error, _reason} = error -> error
      nil -> {:error, :not_found}
    end
  end

  defp membership(account_id, site_id) do
    from(s in Site,
      join: m in SiteMember,
      on: m.site_id == s.id and m.account_id == ^account_id and m.is_active,
      join: p in SiteParty,
      on: p.id == m.party_id,
      where: s.id == ^site_id and s.is_active,
      select: {s, m, p}
    )
  end

  @doc "`:ok`, or `{:error, :forbidden}`: inside a site, what a level does not allow is a 403."
  def authorize(%Scope{} = scope, action) do
    if can?(scope, action), do: :ok, else: {:error, :forbidden}
  end

  def can?(%Scope{}, :view), do: true
  def can?(%Scope{member: %{access: "manager"}}, :manage), do: true
  def can?(%Scope{member: %{access: access}}, :write) when access in ~w(manager writer), do: true

  def can?(%Scope{account: %{id: id}, site: %{account_id: id}}, :close), do: true
  def can?(%Scope{}, _action), do: false

  @doc """
  The documents a scope sees, and the only query that reads them. A draft is for the party that
  loaded it. Issued, one with no addressee is for everyone; one with an addressee, for both ends,
  for whoever it was shared with, and for the direction and the designer. `seen_by?/2` is the same
  rule over one document.
  """
  def documents(%Scope{site: site, party: party}) do
    shared = from(s in SiteDocumentShare, where: s.party_id == ^party.id, select: s.document_id)

    from(d in SiteDocument,
      where: d.site_id == ^site.id,
      where:
        d.party_id == ^party.id or
          (d.state != "draft" and
             (^(party.role in @sees_addressed) or is_nil(d.to_party_id) or
                d.to_party_id == ^party.id or d.from_party_id == ^party.id or
                d.id in subquery(shared)))
    )
  end

  @doc "Needs the document's `shares`."
  def seen_by?(%SiteDocument{} = document, %SiteParty{id: id, role: role}) do
    document.party_id == id or
      (document.state != "draft" and
         (role in @sees_addressed or document.to_party_id in [nil, id] or
            document.from_party_id == id or Enum.any?(document.shares, &(&1.party_id == id))))
  end

  def cast_id(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
