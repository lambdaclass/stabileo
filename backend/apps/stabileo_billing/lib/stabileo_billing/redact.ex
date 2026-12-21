defmodule StabileoBilling.Redact do
  @moduledoc """
  What billing writes about an error to its logs, its stored errors and the admin: the shape and
  the provider's error code, never a response body. A provider's body may carry a checkout,
  portal or invoice link that works for whoever holds it, and payloads carry buyers' data.
  Anything that still looks like a link or a token is masked, and the text is cut to `max`.
  """

  @url ~r{https?://[^\s"'<>]+}
  @token ~r/\b(pdl_[a-z]+_[A-Za-z0-9_]{6,}|_ptxn=[A-Za-z0-9_]+|token=[A-Za-z0-9._-]+)/

  def reason(reason, max \\ 300),
    do: reason |> shape() |> inspect() |> mask() |> String.slice(0, max)

  def text(text, max \\ 300) when is_binary(text), do: text |> mask() |> String.slice(0, max)

  defp shape({:http_error, status, body}), do: {:http_error, status, code(body)}
  defp shape({:error, inner}), do: {:error, shape(inner)}
  defp shape({:incomplete, fields}), do: {:incomplete, fields}
  defp shape(%Ecto.Changeset{} = changeset), do: {:invalid, Keyword.keys(changeset.errors)}
  defp shape(%{__exception__: true} = exception), do: {:exception, exception.__struct__}

  defp shape(tuple) when is_tuple(tuple),
    do: tuple |> Tuple.to_list() |> Enum.map(&shape/1) |> List.to_tuple()

  defp shape(map) when is_map(map), do: :map
  defp shape(other), do: other

  defp code(%{"error" => %{"code" => code}}) when is_binary(code), do: code
  defp code(_body), do: nil

  defp mask(text), do: text |> String.replace(@url, "[link]") |> String.replace(@token, "[token]")
end
