defmodule StabileoSites.Events do
  @moduledoc false

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.SiteEvent
  alias StabileoSites.Access
  alias StabileoSites.Access.Scope

  @doc "Call it inside the transaction of what it tells, so neither is ever there without the other."
  def add!(%Scope{} = scope, action, subject_id, details \\ %{}) do
    %SiteEvent{}
    |> SiteEvent.create_changeset(%{
      site_id: scope.site.id,
      account_id: scope.account.id,
      party_id: scope.party.id,
      action: action,
      subject_id: subject_id,
      details: details
    })
    |> Repo.insert!()
  end

  def list(account, site_id, params) do
    with {:ok, scope} <- Access.scope(account, site_id),
         :ok <- Access.authorize(scope, :manage) do
      documents = scope |> Access.documents() |> select([d], d.id)

      query =
        from(e in SiteEvent,
          where: e.site_id == ^scope.site.id,
          where:
            e.action not in ^SiteEvent.document_actions() or e.subject_id in subquery(documents),
          preload: [
            :party,
            account: ^from(a in StabileoRepo.Schemas.Account, select: [:id, :name])
          ]
        )

      {:ok, Listing.paginate(query, params, [:position], :position, default_dir: :desc)}
    end
  end
end
