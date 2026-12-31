defmodule StabileoAi.ProviderHttp do
  @moduledoc """
  A short JSON call about Stabileo's own OpenRouter account: its key, its limits, its credit. The
  destination is always one this server was configured with, never one a caller names.

  Swapped in tests through `config :stabileo_ai, StabileoAi.ProviderHttp`.
  """

  @type header :: {String.t(), String.t()}
  @type reason :: :timeout | :connection | :invalid_answer

  @callback request(
              method :: :get | :patch | :post,
              url :: String.t(),
              headers :: [header()],
              body :: map() | nil
            ) ::
              {:ok, status :: pos_integer(), headers :: %{String.t() => String.t()},
               body :: term()}
              | {:error, reason()}

  def request(method, url, headers, body \\ nil), do: impl().request(method, url, headers, body)

  defp impl, do: Application.get_env(:stabileo_ai, __MODULE__, StabileoAi.ProviderHttp.Direct)
end
