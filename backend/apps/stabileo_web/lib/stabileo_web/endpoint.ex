defmodule StabileoWeb.Endpoint do
  use Phoenix.Endpoint, otp_app: :stabileo_web

  if code_reloading? do
    plug(Phoenix.CodeReloader)
  end

  plug(:unmark_confidential)
  plug(Plug.RequestId)
  plug(Plug.Telemetry, event_prefix: [:phoenix, :endpoint])

  plug(StabileoWeb.Plugs.Parsers)

  plug(Plug.MethodOverride)

  plug(Plug.Session,
    store: :cookie,
    key: "_stabileo_oauth",
    signing_salt: "admin_oauth",
    same_site: "Lax"
  )

  plug(Plug.Head)
  plug(CORSPlug)
  plug(StabileoWeb.Plugs.Hold)
  plug(StabileoWeb.Router)

  defp unmark_confidential(conn, _opts) do
    StabileoAi.ConfidentialLogs.unmark()
    conn
  end
end
