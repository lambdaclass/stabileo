defmodule StabileoAuth.Autoresearch.HttpClient do
  @moduledoc """
  Minimal HTTP JSON client for verifying Autoresearch provider keys against
  pinned upstream endpoints. Swapped in tests via `:stabileo_auth` config.
  """

  @type header :: {String.t(), String.t()}

  @callback get_json(url :: String.t(), headers :: [header()]) ::
              {:ok, pos_integer(), term()} | {:error, term()}

  def get_json(url, headers \\ []), do: impl().get_json(url, headers)

  defp impl do
    Application.get_env(
      :stabileo_auth,
      __MODULE__,
      StabileoAuth.Autoresearch.HttpClient.Httpc
    )
  end
end
