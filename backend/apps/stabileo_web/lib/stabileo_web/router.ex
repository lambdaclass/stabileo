defmodule StabileoWeb.Router do
  use StabileoWeb, :router

  pipeline :api do
    plug(:accepts, ["json"])
    plug(StabileoUtils.Plugs.VersionHeader)
    plug(StabileoRepo.Plugs.RequestMetadata)
  end

  scope "/api/v1", StabileoWeb do
    pipe_through(:api)

    get("/health", HealthController, :index)
    get("/community", CommunityController, :show)
  end

  forward("/api/v1/auth", StabileoAuth.Router)
  forward("/api/v1/autoresearch/public", StabileoAuth.AutoresearchPublicRouter)
  forward("/api/v1/autoresearch/worker", StabileoAuth.AutoresearchWorkerRouter)
  forward("/api/v1/projects", StabileoProjects.Router)
  forward("/api/v1/insights", StabileoInsights.Router)
  forward("/api/v1/marketing", StabileoMarketing.Router)
  forward("/api/v1/assignments", StabileoAssignments.Router)
  forward("/api/v1/exams", StabileoAssignments.ExamRouter)
  forward("/api/v1/ai", StabileoAi.Router)
  forward("/api/v1/privacy", StabileoPrivacy.Router)
  forward("/api/v1/billing", StabileoBilling.Router)
  forward("/api/v1/admin/projects", StabileoProjects.AdminRouter)
  forward("/api/v1/admin/insights", StabileoInsights.AdminRouter)
  forward("/api/v1/admin/marketing", StabileoMarketing.AdminRouter)
  forward("/api/v1/admin/ai", StabileoAi.AdminRouter)
  forward("/api/v1/admin/privacy", StabileoPrivacy.AdminRouter)
  forward("/api/v1/admin/billing", StabileoBilling.AdminRouter)
  forward("/api/v1/admin", StabileoAuth.AdminRouter)
end
