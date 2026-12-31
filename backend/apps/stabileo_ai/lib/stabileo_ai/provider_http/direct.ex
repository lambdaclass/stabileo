defmodule StabileoAi.ProviderHttp.Direct do
  @moduledoc "`StabileoAi.ProviderHttp` over `StabileoAi.HttpOnce`: no redirects, short waits."

  @behaviour StabileoAi.ProviderHttp

  alias StabileoAi.HttpOnce

  @waits [connect_timeout: 4_000, idle_timeout: 8_000, timeout: 8_000]
  @largest_answer 256_000
  @nothing %{status: nil, headers: %{}, body: "", whole?: true}

  @impl true
  def request(method, url, headers, body) do
    {headers, body} = message(headers, body)

    method
    |> to_string()
    |> String.upcase()
    |> HttpOnce.run(url, headers, body, @waits, @nothing, &collect/2)
    |> read()
  end

  defp message(headers, nil), do: {headers, nil}

  defp message(headers, body),
    do: {[{"content-type", "application/json"} | headers], Jason.encode!(body)}

  defp collect({:status, status, headers}, answer),
    do: %{answer | status: status, headers: headers}

  defp collect({:data, part}, %{body: body} = answer)
       when byte_size(body) + byte_size(part) > @largest_answer,
       do: {:halt, %{answer | whole?: false}}

  defp collect({:data, part}, answer), do: %{answer | body: answer.body <> part}

  defp read({:ok, answer}) do
    case decode(answer) do
      {:ok, decoded} -> {:ok, answer.status, answer.headers, decoded}
      {:error, _reason} when answer.status in 200..299 -> {:error, :invalid_answer}
      {:error, _reason} -> {:ok, answer.status, answer.headers, nil}
    end
  end

  defp read({:error, :timeout, _answer}), do: {:error, :timeout}
  defp read({:error, _reason, _answer}), do: {:error, :connection}

  defp decode(%{whole?: false}), do: {:error, :too_long}
  defp decode(%{body: body}), do: Jason.decode(body)
end
