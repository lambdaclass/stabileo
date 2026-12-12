defmodule StabileoAuth.SecretBox do
  @moduledoc """
  Authenticated AES-256-GCM encryption for admin-configured secrets stored in
  PostgreSQL (`system_settings`).

  Keys are derived with domain separation from `:autoresearch_encryption_key`
  (optional `AUTORESEARCH_ENCRYPTION_KEY` env var) or, when unset, from Phoenix's
  `secret_key_base`. Every ciphertext binds an explicit AAD (e.g. provider name)
  so encrypted values cannot be transplanted between keys.
  """

  @prefix "v1:"
  @iv_bytes 12
  @tag_bytes 16
  @min_master_bytes 32
  @kdf_domain "stabileo:autoresearch:secret_box:v1:"

  @spec encrypt(String.t(), String.t()) :: {:ok, String.t()} | {:error, atom()}
  def encrypt(plaintext, aad) when is_binary(plaintext) and is_binary(aad) do
    with {:ok, key} <- derive_key() do
      iv = :crypto.strong_rand_bytes(@iv_bytes)

      {ciphertext, tag} =
        :crypto.crypto_one_time_aead(:aes_256_gcm, key, iv, plaintext, aad, @tag_bytes, true)

      {:ok, @prefix <> Base.url_encode64(iv <> tag <> ciphertext, padding: false)}
    end
  end

  @spec decrypt(String.t(), String.t()) :: {:ok, String.t()} | {:error, atom()}
  def decrypt(@prefix <> encoded, aad) when is_binary(aad) do
    with {:ok, key} <- derive_key(),
         {:ok, <<iv::binary-size(@iv_bytes), tag::binary-size(@tag_bytes), ciphertext::binary>>} <-
           Base.url_decode64(encoded, padding: false),
         plaintext when is_binary(plaintext) <-
           :crypto.crypto_one_time_aead(:aes_256_gcm, key, iv, ciphertext, aad, tag, false) do
      {:ok, plaintext}
    else
      {:error, :missing_encryption_key} -> {:error, :missing_encryption_key}
      _ -> {:error, :decryption_failed}
    end
  end

  def decrypt(_invalid, _aad), do: {:error, :decryption_failed}

  @doc """
  Non-secret display mask for an API key. Never reveals more than 4 trailing
  characters, and hides short tokens completely.
  """
  @spec hint(String.t()) :: String.t()
  def hint(secret) when is_binary(secret) do
    trimmed = String.trim(secret)
    len = String.length(trimmed)

    cond do
      len >= 14 -> String.slice(trimmed, 0, 4) <> "…" <> String.slice(trimmed, -4, 4)
      len >= 8 -> "••••" <> String.slice(trimmed, -4, 4)
      true -> "••••"
    end
  end

  defp derive_key do
    case master_secret() do
      secret when is_binary(secret) and byte_size(secret) >= @min_master_bytes ->
        {:ok, :crypto.hash(:sha256, @kdf_domain <> secret)}

      _ ->
        {:error, :missing_encryption_key}
    end
  end

  defp master_secret do
    custom =
      case Application.get_env(:stabileo_auth, :autoresearch_encryption_key) do
        val when is_binary(val) ->
          trimmed = String.trim(val)
          if trimmed == "", do: nil, else: trimmed

        _ ->
          nil
      end

    custom || endpoint_secret_key_base()
  end

  defp endpoint_secret_key_base do
    case Application.get_env(:stabileo_web, StabileoWeb.Endpoint) do
      cfg when is_list(cfg) -> Keyword.get(cfg, :secret_key_base)
      _ -> nil
    end
  end
end
