defmodule StabileoWeb.Plugs.Parsers do
  @moduledoc """
  `Plug.Parsers` with a larger body limit for the AI proxy, whose requests carry
  images: 40 MB for `POST /api/v1/ai/chat/completions` with a valid product access
  token, the 8 MB default everywhere else. The token is only checked for its
  signature here, before the body is read; the router still authenticates the request.

  Under `/api/v1/ai/payments` and `/api/v1/billing/webhooks` the body as it arrived is kept in
  `conn.private.raw_body`, because a payment source signs those bytes.
  """

  @behaviour Plug

  @ai_completions ["api", "v1", "ai", "chat", "completions"]
  @payments_prefix ["api", "v1", "ai", "payments"]
  @billing_webhooks ["api", "v1", "billing", "webhooks"]
  @ai_length 40_000_000

  @impl true
  def init(_opts) do
    base = [parsers: [:urlencoded, :json], pass: ["*/*"], json_decoder: Phoenix.json_library()]

    %{
      default: Plug.Parsers.init(base),
      ai: Plug.Parsers.init([{:length, @ai_length} | base]),
      payments: Plug.Parsers.init([{:body_reader, {__MODULE__, :read_raw_body, []}} | base])
    }
  end

  def read_raw_body(conn, opts) do
    with {:ok, body, conn} <- Plug.Conn.read_body(conn, opts) do
      {:ok, body, Plug.Conn.put_private(conn, :raw_body, body)}
    end
  end

  @impl true
  def call(%Plug.Conn{path_info: path} = conn, opts) do
    cond do
      List.starts_with?(path, @payments_prefix) -> Plug.Parsers.call(conn, opts.payments)
      List.starts_with?(path, @billing_webhooks) -> Plug.Parsers.call(conn, opts.payments)
      large_ai_request?(conn) -> Plug.Parsers.call(conn, opts.ai)
      true -> Plug.Parsers.call(conn, opts.default)
    end
  end

  defp large_ai_request?(%Plug.Conn{method: "POST", path_info: @ai_completions} = conn) do
    with ["Bearer " <> token] when token != "" <- Plug.Conn.get_req_header(conn, "authorization"),
         {:ok, %{"app" => "app"}} <- StabileoAuth.Tokens.verify_access_token(token) do
      true
    else
      _ -> false
    end
  end

  defp large_ai_request?(_conn), do: false
end
