defmodule StabileoAuth.SecretBoxTest do
  use ExUnit.Case, async: false

  alias StabileoAuth.SecretBox

  test "encrypts and decrypts with AES-256-GCM and random IVs" do
    {:ok, ct1} =
      SecretBox.encrypt("sk-or-v1-secret-1234567890", "autoresearch:openrouter_api_key")

    {:ok, ct2} =
      SecretBox.encrypt("sk-or-v1-secret-1234567890", "autoresearch:openrouter_api_key")

    assert String.starts_with?(ct1, "v1:")
    assert ct1 != ct2
    refute ct1 =~ "secret"

    assert {:ok, "sk-or-v1-secret-1234567890"} =
             SecretBox.decrypt(ct1, "autoresearch:openrouter_api_key")
  end

  test "rejects tampered ciphertext and mismatched AAD (cross-provider swap)" do
    {:ok, ct} = SecretBox.encrypt("vast-secret-value-9999", "autoresearch:vast_api_key")

    assert {:error, :decryption_failed} =
             SecretBox.decrypt(ct, "autoresearch:openrouter_api_key")

    tampered = String.slice(ct, 0, String.length(ct) - 2) <> "AA"
    assert {:error, :decryption_failed} = SecretBox.decrypt(tampered, "autoresearch:vast_api_key")
    assert {:error, :decryption_failed} = SecretBox.decrypt("not-v1", "autoresearch:vast_api_key")
  end

  test "fails closed when no valid encryption key is available" do
    orig_ep = Application.get_env(:stabileo_web, StabileoWeb.Endpoint)
    orig_custom = Application.get_env(:stabileo_auth, :autoresearch_encryption_key)

    on_exit(fn ->
      Application.put_env(:stabileo_web, StabileoWeb.Endpoint, orig_ep)

      if orig_custom,
        do: Application.put_env(:stabileo_auth, :autoresearch_encryption_key, orig_custom),
        else: Application.delete_env(:stabileo_auth, :autoresearch_encryption_key)
    end)

    Application.delete_env(:stabileo_auth, :autoresearch_encryption_key)

    Application.put_env(
      :stabileo_web,
      StabileoWeb.Endpoint,
      Keyword.put(orig_ep, :secret_key_base, "too-short")
    )

    assert {:error, :missing_encryption_key} = SecretBox.encrypt("secret", "aad")
  end

  test "hint masks keys without leaking full secret" do
    assert SecretBox.hint("sk-or-v1-abcdef1234569f2a") == "sk-o…9f2a"
    assert SecretBox.hint("1234567890") == "••••7890"
    assert SecretBox.hint("short") == "••••"
  end
end
