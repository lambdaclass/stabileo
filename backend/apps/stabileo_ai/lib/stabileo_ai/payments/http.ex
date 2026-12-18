defmodule StabileoAi.Payments.Http do
  @moduledoc """
  The HTTP call to a payment source: a form-encoded request answered in JSON.

  Swapped in tests through `config :stabileo_ai, StabileoAi.Payments.Http`.
  """

  @type header :: {String.t(), String.t()}
  @type form :: [{String.t(), String.t()}]

  @callback request(method :: :get | :post, url :: String.t(), headers :: [header()], form()) ::
              {:ok, status :: pos_integer(), body :: term()} | {:error, term()}

  def request(method, url, headers, form \\ []), do: impl().request(method, url, headers, form)

  defp impl, do: Application.get_env(:stabileo_ai, __MODULE__, StabileoAi.Payments.Http.Httpc)
end
