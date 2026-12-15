defmodule StabileoMarketing.HttpClient.Httpc do
  @moduledoc """
  `StabileoMarketing.HttpClient` over Erlang's `:httpc`, with TLS peer verification.

  A refusal for calling too often (HTTP 429, or one of Meta's rate limit codes) comes back as
  `{:error, {:rate_limited, minutes, message}}`, `minutes` being how long Meta says to wait, or
  `nil` when it does not say. Every other refusal is `{:error, {:http_error, status, message}}`.
  """

  @behaviour StabileoMarketing.HttpClient

  @timeout 60_000
  @rate_limit_codes [4, 17, 613, 80_000, 80_004]
  @usage_header "x-business-use-case-usage"

  @impl true
  def get_json(url, headers) do
    :get
    |> :httpc.request({to_charlist(url), charlist_headers(headers)}, http_opts(),
      body_format: :binary
    )
    |> handle_response()
  end

  @impl true
  def post_json(url, headers, body) do
    request =
      {to_charlist(url), charlist_headers(headers), ~c"application/json", Jason.encode!(body)}

    :post |> :httpc.request(request, http_opts(), body_format: :binary) |> handle_response()
  end

  @impl true
  def post_form(url, form) do
    request =
      {to_charlist(url), [], ~c"application/x-www-form-urlencoded", URI.encode_query(form)}

    :post |> :httpc.request(request, http_opts(), body_format: :binary) |> handle_response()
  end

  @doc false
  def handle_response({:ok, {{_version, status, _reason}, _headers, body}})
       when status in 200..299 do
    case Jason.decode(body) do
      {:ok, decoded} -> {:ok, decoded}
      {:error, _} -> {:error, :invalid_response}
    end
  end

  def handle_response({:ok, {{_version, status, _reason}, headers, body}}) do
    decoded = Jason.decode(body)

    if rate_limit?(status, decoded),
      do: {:error, {:rate_limited, wait_minutes(headers), error_message(decoded, body)}},
      else: {:error, {:http_error, status, error_message(decoded, body)}}
  end

  def handle_response({:error, reason}), do: {:error, {:request_failed, reason}}

  defp rate_limit?(429, _decoded), do: true
  defp rate_limit?(_status, {:ok, %{"error" => %{"code" => code}}}), do: code in @rate_limit_codes
  defp rate_limit?(_status, _decoded), do: false

  defp wait_minutes(headers) do
    with {_name, value} <- Enum.find(headers, fn {name, _} -> String.downcase(to_string(name)) == @usage_header end),
         {:ok, %{} = usage} <- Jason.decode(to_string(value)) do
      usage
      |> Map.values()
      |> List.flatten()
      |> Enum.map(&regain_minutes/1)
      |> Enum.max(fn -> 0 end)
      |> case do
        0 -> nil
        minutes -> minutes
      end
    else
      _ -> nil
    end
  end

  defp regain_minutes(%{"estimated_time_to_regain_access" => minutes}) when is_integer(minutes) and minutes > 0, do: minutes
  defp regain_minutes(_entry), do: 0

  defp error_message({:ok, %{"error" => %{"message" => message}}}, _body), do: message
  defp error_message({:ok, [%{"error" => %{"message" => message}} | _]}, _body), do: message
  defp error_message(_decoded, body), do: String.slice(body, 0, 300)

  defp charlist_headers(headers),
    do: Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

  defp http_opts do
    [
      timeout: @timeout,
      connect_timeout: 10_000,
      autoredirect: false,
      ssl: [
        verify: :verify_peer,
        cacerts: :public_key.cacerts_get(),
        depth: 3,
        customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]
      ]
    ]
  end
end
