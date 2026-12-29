defmodule StabileoAi.Generations.Httpc do
  @moduledoc "`StabileoAi.Generations.Http` over the same `:httpc` client the payments use."

  @behaviour StabileoAi.Generations.Http

  @impl true
  def get(url, headers), do: StabileoAi.Payments.Http.Httpc.request(:get, url, headers, [])
end
