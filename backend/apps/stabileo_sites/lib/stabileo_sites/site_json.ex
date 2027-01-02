defmodule StabileoSites.SiteJSON do
  @moduledoc false

  alias StabileoSites.Access
  alias StabileoSites.Access.Scope

  def site(site) do
    Map.take(site, [
      :id,
      :name,
      :address,
      :country,
      :project_id,
      :revision,
      :inserted_at,
      :updated_at
    ])
  end

  def scope(%Scope{} = scope) do
    Map.merge(site(scope.site), %{
      party: party(scope.party),
      access: scope.member.access,
      member_id: scope.member.id,
      can_write: Access.can?(scope, :write),
      can_manage: Access.can?(scope, :manage),
      can_close: Access.can?(scope, :close)
    })
  end

  def party(party), do: Map.take(party, [:id, :name, :role])

  @doc "The address of a person is for the site's managers, and for the person."
  def member(member, with_email?) do
    base = %{
      id: member.id,
      name: member.account.name,
      access: member.access,
      party: party(member.party),
      inserted_at: member.inserted_at
    }

    if with_email?, do: Map.put(base, :email, member.account.email), else: base
  end

  def invitation(invitation) do
    invitation
    |> Map.take([:id, :access, :email_hint, :expires_at, :inserted_at])
    |> Map.put(:party, party(invitation.party))
  end

  def event(event) do
    %{
      id: event.id,
      position: event.position,
      action: event.action,
      subject_id: event.subject_id,
      details: event.details,
      by: event.account && event.account.name,
      party: event.party && party(event.party),
      inserted_at: event.inserted_at
    }
  end
end
