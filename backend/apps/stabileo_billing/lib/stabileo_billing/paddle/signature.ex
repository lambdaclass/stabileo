defmodule StabileoBilling.Paddle.Signature do
  @moduledoc """
  Paddle's notification signature: `Paddle-Signature: ts=<unix>;h1=<hex>`, an HMAC-SHA256 of
  `<ts>:<raw body>` with the destination's secret. More than one `h1` may come while a secret is
  rotated. The body must be the bytes as received: a re-encoded JSON never matches.
  """

  def verify(raw_body, headers, secret, tolerance_s, now_s \\ System.system_time(:second)) do
    with true <- is_binary(secret) and secret != "",
         {_name, header} <- List.keyfind(headers, "paddle-signature", 0),
         {:ok, ts, signatures} <- parse(header),
         true <- abs(now_s - ts) <= tolerance_s,
         expected = sign(secret, ts, raw_body),
         true <- Enum.any?(signatures, &Plug.Crypto.secure_compare(&1, expected)) do
      :ok
    else
      _ -> {:error, :invalid_signature}
    end
  end

  def sign(secret, ts, raw_body) do
    :hmac |> :crypto.mac(:sha256, secret, "#{ts}:#{raw_body}") |> Base.encode16(case: :lower)
  end

  def header(secret, ts, raw_body), do: "ts=#{ts};h1=#{sign(secret, ts, raw_body)}"

  defp parse(header) do
    parts =
      header
      |> String.split(";")
      |> Enum.map(&(&1 |> String.trim() |> String.split("=", parts: 2)))

    signatures = for ["h1", value] <- parts, do: value

    with [ts] <- for(["ts", value] <- parts, do: value),
         {seconds, ""} <- Integer.parse(ts),
         [_ | _] <- signatures do
      {:ok, seconds, signatures}
    else
      _ -> :error
    end
  end
end
