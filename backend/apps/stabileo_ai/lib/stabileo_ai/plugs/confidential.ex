defmodule StabileoAi.Plugs.Confidential do
  @moduledoc "Flags the request's process for `StabileoAi.ConfidentialLogs`."

  @behaviour Plug

  @impl true
  def init(opts), do: opts

  @impl true
  def call(conn, _opts) do
    StabileoAi.ConfidentialLogs.mark()
    conn
  end
end
