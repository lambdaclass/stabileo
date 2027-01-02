defmodule StabileoAi.Upstream.Direct do
  @moduledoc "`StabileoAi.Upstream` over `StabileoAi.HttpOnce`."

  @behaviour StabileoAi.Upstream

  alias StabileoAi.{HttpOnce, InFlight}

  @impl true
  def post(url, headers, body, acc, fun) do
    HttpOnce.run(
      "POST",
      url,
      [{"content-type", "application/json"} | headers],
      body,
      [
        connect_timeout: :timer.seconds(10),
        idle_timeout: :timer.minutes(5),
        timeout: :timer.minutes(15),
        stop: InFlight.stop_message()
      ],
      acc,
      fun
    )
  end
end
