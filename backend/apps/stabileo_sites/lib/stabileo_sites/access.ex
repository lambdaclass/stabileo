defmodule StabileoSites.Access do
  @moduledoc """
  What an account may do on a site. Everything that reads or writes a site starts from `scope/2`,
  so a site one is not in answers the same as one that does not exist.
  """

  import Ecto.Query

  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.{Account, Site, SiteMember, SiteParty}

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

  def can?(%Scope{account: %{id: id}, site: %{account_id: id}}, :close), do: true
  def can?(%Scope{}, _action), do: false

  def cast_id(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
