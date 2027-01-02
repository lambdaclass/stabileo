defmodule StabileoSites.SiteCase do
  @moduledoc "A site with its people, built through the service as the app would."

  alias StabileoRepo.Factory
  alias StabileoSites.{People, Sites}

  def open_site(account, attrs \\ %{}) do
    {:ok, scope} =
      Sites.create(
        account,
        Map.merge(
          %{
            "name" => "Edificio Norte",
            "party" => %{"name" => "Estudio Paz", "role" => "direction"}
          },
          attrs
        )
      )

    scope
  end

  @pdf "%PDF-1.7\nplano"

  @doc "Loads a file as the app would, and answers it."
  def load(scope, content \\ @pdf, name \\ "E-03.pdf") do
    path = Plug.Upload.random_file!("test")
    File.write!(path, content)

    {:ok, file} =
      StabileoSites.Files.keep(scope, name, %{
        path: path,
        bytes: byte_size(content),
        sha256: :crypto.hash(:sha256, content)
      })

    file
  end

  @doc "A document with one version and one file, as a draft."
  def draft(scope, attrs \\ %{}) do
    params =
      Map.merge(
        %{
          "kind" => "drawing",
          "title" => "Planta tipo",
          "version" => %{"label" => "A", "file_ids" => [load(scope).id]}
        },
        attrs
      )

    {:ok, {_scope, full}} = StabileoSites.Documents.create(scope.account, scope.site.id, params)
    full.document
  end

  def issued(scope, attrs \\ %{}) do
    document = draft(scope, attrs)

    {:ok, {_scope, full}} =
      StabileoSites.Documents.issue(scope.account, scope.site.id, document.id)

    full.document
  end

  @doc "Lets a new account in through a party of that role and an invitation, and answers it with its scope."
  def enter(scope, role, access, account \\ nil) do
    account = account || Factory.insert(:account)
    manager = scope.account

    {:ok, party} =
      People.add_party(manager, scope.site.id, %{"name" => "#{role} SA", "role" => role})

    {:ok, {_invitation, token}} =
      People.invite(manager, scope.site.id, %{
        "email" => account.email,
        "party_id" => party.id,
        "access" => access
      })

    {:ok, joined} = People.accept(account, token)
    joined
  end
end
