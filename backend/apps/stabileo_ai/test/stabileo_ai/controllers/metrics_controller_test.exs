defmodule StabileoAi.Controllers.MetricsControllerTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.{Monitor, ProviderWorld}
  alias StabileoAi.Monitor.Card

  @token "a-read-only-token-of-forty-characters-0"

  setup do
    ProviderWorld.put_key("sk-or-secret-staging")
    ProviderWorld.start(metrics_token: @token)

    on_exit(fn ->
      ProviderWorld.reset_config()
    end)
  end

  defp staging(fun), do: ProviderWorld.in_environment("staging", fun)

  test "answers the figures production knows how to read, and nothing else" do
    staging(fn ->
      ProviderWorld.set(key: ProviderWorld.key(50, 10))
      ProviderWorld.ai_request(status: "failed", failure: "timeout")
      :ok = Monitor.refresh()
      conn = request(:get, "/provider/metrics", %{}, @token)
      data = json_body(conn, 200)["data"]

      assert data["environment"] == "staging"
      assert data["limit"]["remaining_micros"] == 10_000_000
      assert data["inference"]["failures_day"] == %{"timeout" => 1}

      assert [%{"kind" => _, "level" => _, "opened_at" => _, "severity" => _} = alert] =
               data["alerts"]

      assert map_size(alert) == 4
      assert {:ok, %{environment: "staging"}} = Card.parse(data, "staging")

      for secret <- [
            "sk-or",
            "billing-secret",
            @token,
            "@example.com",
            ProviderWorld.fingerprint()
          ],
          do: refute(conn.resp_body =~ secret)
    end)
  end

  test "opens only with its own credential" do
    staging(fn ->
      :ok = Monitor.refresh()
      admin = admin_log_in(Factory.insert(:admin))

      for token <- [nil, "", "other", @token <> "x", admin] do
        assert json_body(request(:get, "/provider/metrics", %{}, token), 401)["error"] ==
                 "unauthorized"
      end
    end)
  end

  test "that credential opens nothing of the admin site" do
    staging(fn ->
      for conn <- [
            admin_request(:get, "/provider", %{}, @token),
            admin_request(:put, "/provider/settings", %{}, @token),
            request(:get, "/account", %{}, @token)
          ],
          do: assert(json_body(conn, 401)["error"] == "invalid_token")
    end)
  end

  test "does not exist in production, nor where no credential was set, nor before a first reading" do
    ProviderWorld.in_environment("prod", fn ->
      :ok = Monitor.refresh()

      assert json_body(request(:get, "/provider/metrics", %{}, @token), 404)["error"] ==
               "not_found"
    end)

    staging(fn ->
      assert json_body(request(:get, "/provider/metrics", %{}, @token), 404)["error"] ==
               "not_found"

      :ok = Monitor.refresh()

      for token <- [nil, "too-short-to-be-random"] do
        ProviderWorld.put_config(metrics_token: token)

        assert json_body(request(:get, "/provider/metrics", %{}, token || @token), 404)["error"] ==
                 "not_found"
      end
    end)
  end
end
