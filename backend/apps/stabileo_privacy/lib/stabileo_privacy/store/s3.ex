defmodule StabileoPrivacy.Store.S3 do
  @moduledoc """
  `StabileoPrivacy.Store` over the S3 API, path style, signed with AWS Signature Version 4.
  Configured in `config :stabileo_privacy, :register`: `endpoint`, `bucket`, `region`,
  `access_key_id` and `secret_access_key`.
  """

  @behaviour StabileoPrivacy.Store

  @connect_timeout 5_000
  @timeout 10_000

  # A 403 or a 404 with one of these is a mistake in the settings, not an answer about the object.
  @misconfigured ~w(
    SignatureDoesNotMatch InvalidAccessKeyId RequestTimeTooSkewed NoSuchBucket ExpiredToken
    AuthorizationHeaderMalformed InvalidToken Unauthorized
  )

  @impl true
  def put(key, body, opts \\ []) do
    condition =
      case opts[:if] do
        nil -> []
        :absent -> [{"if-none-match", "*"}]
        {:tag, tag} -> [{"if-match", tag}]
      end

    with {:ok, _headers, _body} <- request(:put, key, [], condition, body), do: :ok
  end

  @impl true
  def get(key) do
    with {:ok, headers, body} <- request(:get, key), do: {:ok, body, headers["etag"] || ""}
  end

  @impl true
  def delete(key) do
    with {:ok, _headers, _body} <- request(:delete, key), do: :ok
  end

  @impl true
  def list(prefix), do: list(prefix, nil, [])

  defp list(prefix, token, acc) do
    query =
      [{"list-type", "2"}, {"prefix", prefix}] ++
        if(token, do: [{"continuation-token", token}], else: [])

    with {:ok, _headers, body} <- request(:get, "", query),
         {:ok, objects} <- objects(body) do
      acc = acc ++ objects

      case {tag(body, "IsTruncated"), tag(body, "NextContinuationToken")} do
        {"true", next} when is_binary(next) -> list(prefix, next, acc)
        {"true", nil} -> {:error, {:unreachable, :incomplete_listing}}
        _ -> {:ok, acc}
      end
    end
  end

  defp objects(body) do
    if body =~ "<ListBucketResult" and body =~ "</ListBucketResult>" do
      {:ok,
       for [_, contents] <- Regex.scan(~r{<Contents>(.*?)</Contents>}s, body) do
         %{key: tag(contents, "Key"), md5: contents |> tag("ETag") |> md5()}
       end}
    else
      {:error, {:unreachable, :not_a_listing}}
    end
  end

  defp tag(xml, name) do
    case Regex.run(~r{<#{name}>(.*?)</#{name}>}s, xml) do
      [_, value] -> unescape(value)
      nil -> nil
    end
  end

  defp unescape(value) do
    value
    |> String.replace("&quot;", "\"")
    |> String.replace("&#34;", "\"")
    |> String.replace("&lt;", "<")
    |> String.replace("&gt;", ">")
    |> String.replace("&amp;", "&")
  end

  # Anything longer than an MD5 is a multipart upload's tag, which says nothing of the content.
  defp md5(nil), do: nil

  defp md5(etag) do
    case Regex.run(~r/\A"?([0-9a-f]{32})"?\z/, etag) do
      [_, md5] -> md5
      nil -> nil
    end
  end

  # -- one request

  defp request(method, key, query \\ [], headers \\ [], body \\ "") do
    config = StabileoPrivacy.Ledger.config()
    uri = URI.parse(config[:endpoint])
    path = "/" <> Enum.map_join([config[:bucket] | String.split(key, "/")], "/", &encode/1)
    path = String.trim_trailing(path, "/")
    hash = sha256(body)

    signed =
      [
        {"host", host(uri)},
        {"x-amz-content-sha256", hash},
        {"x-amz-date", amz_date(DateTime.utc_now())}
      ] ++ headers

    authorization = authorization(method, path, query, signed, hash, config)

    url =
      "#{uri.scheme}://#{host(uri)}#{path}#{if query != [], do: "?" <> canonical_query(query)}"

    send_request(method, url, [{"authorization", authorization} | signed], body, uri.scheme)
  end

  defp send_request(method, url, headers, body, scheme) do
    # An operator task runs without the applications of the node.
    {:ok, _} = Application.ensure_all_started([:inets, :ssl])
    headers = Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

    request =
      if method == :put,
        do: {to_charlist(url), headers, ~c"text/plain", body},
        else: {to_charlist(url), headers}

    case :httpc.request(method, request, http_opts(scheme), body_format: :binary) do
      {:ok, {{_version, status, _reason}, headers, body}} ->
        answer(status, Map.new(headers, fn {k, v} -> {to_string(k), to_string(v)} end), body)

      {:error, reason} ->
        {:error, {:unreachable, summary(reason)}}
    end
  end

  defp answer(status, headers, body) when status in 200..299, do: {:ok, headers, body}

  defp answer(status, _headers, body) do
    {:error, refusal(status, tag(body, "Code") || "HTTP #{status}")}
  end

  defp refusal(_status, code) when code in @misconfigured, do: {:unreachable, code}
  defp refusal(412, _code), do: :exists
  defp refusal(403, _code), do: :refused
  defp refusal(404, _code), do: :not_found
  defp refusal(409, code), do: if(code =~ "Lock", do: :refused, else: {:unreachable, code})
  defp refusal(_status, code), do: {:unreachable, code}

  # The full reason repeats the address and the options of the connection.
  defp summary({:failed_connect, details}) do
    case List.last(details) do
      {_family, _options, reason} -> "failed_connect: #{inspect(reason)}"
      _ -> "failed_connect"
    end
  end

  defp summary(reason) when is_atom(reason), do: to_string(reason)
  defp summary(_reason), do: "request_failed"

  defp http_opts("https") do
    [
      ssl: [
        verify: :verify_peer,
        cacerts: :public_key.cacerts_get(),
        depth: 3,
        customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]
      ]
    ] ++ http_opts("http")
  end

  defp http_opts(_scheme) do
    timeouts = StabileoPrivacy.Ledger.config()[:timeouts] || {@connect_timeout, @timeout}
    [connect_timeout: elem(timeouts, 0), timeout: elem(timeouts, 1), autoredirect: false]
  end

  # -- AWS Signature Version 4

  @doc false
  def authorization(method, path, query, headers, payload_hash, config) do
    headers = Enum.sort(headers)
    names = Enum.map_join(headers, ";", &elem(&1, 0))

    {"x-amz-date", <<day::binary-size(8), _rest::binary>> = date} =
      List.keyfind(headers, "x-amz-date", 0)

    scope = "#{day}/#{config[:region]}/s3/aws4_request"

    canonical =
      Enum.join(
        [
          method |> to_string() |> String.upcase(),
          path,
          canonical_query(query),
          Enum.map_join(headers, fn {k, v} -> "#{k}:#{String.trim(v)}\n" end),
          names,
          payload_hash
        ],
        "\n"
      )

    to_sign = Enum.join(["AWS4-HMAC-SHA256", date, scope, sha256(canonical)], "\n")

    signature =
      ("AWS4" <> config[:secret_access_key])
      |> hmac(day)
      |> hmac(config[:region])
      |> hmac("s3")
      |> hmac("aws4_request")
      |> hmac(to_sign)
      |> Base.encode16(case: :lower)

    "AWS4-HMAC-SHA256 Credential=#{config[:access_key_id]}/#{scope}, " <>
      "SignedHeaders=#{names}, Signature=#{signature}"
  end

  defp canonical_query(query),
    do: query |> Enum.sort() |> Enum.map_join("&", fn {k, v} -> encode(k) <> "=" <> encode(v) end)

  defp encode(text), do: URI.encode(text, &URI.char_unreserved?/1)

  defp host(%URI{host: host, port: port, scheme: scheme}),
    do: if(port in [nil, URI.default_port(scheme)], do: host, else: "#{host}:#{port}")

  defp amz_date(at), do: Calendar.strftime(at, "%Y%m%dT%H%M%SZ")
  defp hmac(key, data), do: :crypto.mac(:hmac, :sha256, key, data)
  defp sha256(data), do: :crypto.hash(:sha256, data) |> Base.encode16(case: :lower)
end
