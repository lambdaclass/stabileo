defmodule StabileoWeb.RuntimeConfigTest do
  use ExUnit.Case, async: false

  @runtime_exs Path.expand("../../../../config/runtime.exs", __DIR__)

  defp evaluate(overrides \\ %{}) do
    env = Map.merge(default_env(), overrides)
    previous = Enum.map(Map.keys(env), &{&1, System.get_env(&1)})

    for {key, nil} <- env, do: System.delete_env(key)
    for {key, value} <- env, value != nil, do: System.put_env(key, value)

    try do
      {config, _} = Config.__eval__!(@runtime_exs, File.read!(@runtime_exs), env: :prod)
      config
    after
      for {key, value} <- previous do
        if value, do: System.put_env(key, value), else: System.delete_env(key)
      end
    end
  end

  defp default_env do
    %{
      "DATABASE_URL" => "ecto://user:pass@localhost/stabileo_prod",
      "SECRET_KEY_BASE" => String.duplicate("a", 64),
      "JWT_SECRET" => String.duplicate("b", 32),
      "PHX_HOST" => "api.stabileo.com",
      "API_URL" => "https://api.stabileo.com",
      "APP_URL" => "https://stabileo.com",
      "ADMIN_FRONTEND_URL" => "https://admin.stabileo.com"
    }
  end

  test "the product OAuth callback is served by the API, not the product host" do
    google = evaluate()[:stabileo_auth][:google_oauth]

    assert google[:app_redirect_uri] == "https://api.stabileo.com/api/v1/auth/google/callback"
    assert google[:redirect_uri] == "https://api.stabileo.com/api/v1/admin/auth/google/callback"
  end

  test "users are sent back to the product site after OAuth" do
    config = evaluate()

    assert config[:stabileo_auth][:app_frontend_url] == "https://stabileo.com"
    assert config[:stabileo_auth][:admin_frontend_url] == "https://admin.stabileo.com"
  end

  test "trailing slashes in the configured URLs are trimmed" do
    config =
      evaluate(%{
        "API_URL" => "https://api.stabileo.com/",
        "APP_URL" => "https://stabileo.com/",
        "ADMIN_FRONTEND_URL" => "https://admin.stabileo.com/"
      })

    google = config[:stabileo_auth][:google_oauth]

    assert google[:app_redirect_uri] == "https://api.stabileo.com/api/v1/auth/google/callback"
    assert google[:redirect_uri] == "https://api.stabileo.com/api/v1/admin/auth/google/callback"
    assert config[:cors_plug][:origin] == ["https://stabileo.com", "https://admin.stabileo.com"]
  end

  test "CORS allows both frontends when CORS_ALLOWED_ORIGINS is unset" do
    assert evaluate()[:cors_plug][:origin] == [
             "https://stabileo.com",
             "https://admin.stabileo.com"
           ]
  end

  test "CORS_ALLOWED_ORIGINS overrides the default" do
    config = evaluate(%{"CORS_ALLOWED_ORIGINS" => "https://foo.example, https://bar.example"})

    assert config[:cors_plug][:origin] == ["https://foo.example", "https://bar.example"]
  end

  test "APP_URL is required" do
    assert_raise RuntimeError, ~r/APP_URL/, fn -> evaluate(%{"APP_URL" => nil}) end
  end
end
