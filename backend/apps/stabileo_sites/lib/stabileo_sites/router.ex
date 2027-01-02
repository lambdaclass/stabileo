defmodule StabileoSites.Router do
  @moduledoc "Mounted at /api/v1/sites by `StabileoWeb.Router`."

  use Phoenix.Router, helpers: false

  import Phoenix.Controller

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
    plug(StabileoAuth.Plugs.Authenticate)

    plug(StabileoUtils.Plugs.RateLimit,
      bucket: :sites,
      limit: 300,
      period_ms: 60_000,
      key: :account
    )
  end

  scope "/", StabileoSites.Controllers do
    pipe_through(:api)

    post("/invitations/accept", PeopleController, :accept)

    get("/", SiteController, :index)
    post("/", SiteController, :create)
    get("/:id", SiteController, :show)
    put("/:id", SiteController, :update)
    delete("/:id", SiteController, :delete)
    get("/:id/events", SiteController, :events)

    get("/:id/parties", PeopleController, :parties)
    post("/:id/parties", PeopleController, :add_party)
    put("/:id/parties/:party_id", PeopleController, :update_party)
    delete("/:id/parties/:party_id", PeopleController, :remove_party)

    get("/:id/members", PeopleController, :members)
    put("/:id/members/:member_id", PeopleController, :update_member)
    delete("/:id/members/:member_id", PeopleController, :remove_member)

    get("/:id/documents", DocumentController, :index)
    post("/:id/documents", DocumentController, :create)
    get("/:id/documents/:document_id", DocumentController, :show)
    put("/:id/documents/:document_id", DocumentController, :update)
    post("/:id/documents/:document_id/versions", DocumentController, :add_version)
    post("/:id/documents/:document_id/issue", DocumentController, :issue)
    post("/:id/documents/:document_id/close", DocumentController, :close)
    post("/:id/documents/:document_id/void", DocumentController, :void)

    post("/:id/files", FileController, :create)
    get("/:id/files/:file_id/content", FileController, :content)
    delete("/:id/files/:file_id", FileController, :delete)

    get("/:id/invitations", PeopleController, :invitations)
    post("/:id/invitations", PeopleController, :invite)
    delete("/:id/invitations/:invitation_id", PeopleController, :revoke)
  end
end
