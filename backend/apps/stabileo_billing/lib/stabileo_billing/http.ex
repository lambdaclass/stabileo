defmodule StabileoBilling.Http do
  @moduledoc """
  A JSON request to a provider's API. Swapped in tests through `config :stabileo_billing,
  StabileoBilling.Http`.
  """

  @callback request(
              method :: :get | :post | :patch,
              url :: String.t(),
              headers :: [{String.t(), String.t()}],
              body :: map() | nil
            ) :: {:ok, pos_integer(), term()} | {:error, term()}

  def request(method, url, headers, body \\ nil), do: impl().request(method, url, headers, body)

  defp impl, do: Application.get_env(:stabileo_billing, __MODULE__, StabileoBilling.Http.Httpc)
end
