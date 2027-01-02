defmodule StabileoAi.Upstream do
  @moduledoc """
  The call to a provider. `fun` is folded over `{:status, status, headers}`
  once, the headers a map by lower-case name, and then `{:data, binary}` for each
  part of the body as it arrives. It
  answers the new accumulator, or `{:halt, acc}` to drop the call there: the
  provider is not read further and `{:ok, acc}` is answered. `:stop` comes when the calling process
  was asked to stop (`StabileoAi.InFlight`); asked before the call was sent, it is not sent, and the
  answer is `{:error, :stopped, acc}`.

  A call is made once: what a dropped one had already generated is paid for.

  Swapped in tests through `config :stabileo_ai, StabileoAi.Upstream`.
  """

  @type event :: {:status, pos_integer(), %{String.t() => String.t()}} | {:data, binary()} | :stop

  @callback post(
              url :: String.t(),
              headers :: [{String.t(), String.t()}],
              body :: binary(),
              acc,
              fun :: (event(), acc -> acc | {:halt, acc})
            ) :: {:ok, acc} | {:error, term(), acc}
            when acc: term()

  def post(url, headers, body, acc, fun), do: impl().post(url, headers, body, acc, fun)

  defp impl, do: Application.get_env(:stabileo_ai, __MODULE__, StabileoAi.Upstream.Direct)
end
