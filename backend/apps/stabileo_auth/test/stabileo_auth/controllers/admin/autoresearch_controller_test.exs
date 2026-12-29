defmodule StabileoAuth.Controllers.Admin.AutoresearchControllerTest do
  use StabileoAuth.ConnCase, async: false

  alias StabileoAuth.AutoresearchHttpStub
  alias StabileoRepo.Schemas.{AdminAction, AutoresearchRun, SystemSetting}

  setup do
    AutoresearchHttpStub.clear()
    orig_env = Application.get_env(:stabileo_auth, :autoresearch_env_keys)

    on_exit(fn ->
      AutoresearchHttpStub.clear()

      if orig_env,
        do: Application.put_env(:stabileo_auth, :autoresearch_env_keys, orig_env),
        else: Application.delete_env(:stabileo_auth, :autoresearch_env_keys)
    end)

    Application.delete_env(:stabileo_auth, :autoresearch_env_keys)

    admin = Factory.insert(:admin)
    token = admin_log_in(admin).access_token
    %{admin: admin, token: token}
  end

  test "unauthenticated and non-admin tokens are rejected", %{} do
    body = admin_request(:get, "/autoresearch") |> json_body(401)
    assert body["error"] == "missing_token"

    user_token = log_in(Factory.insert(:account)).access_token
    denied = admin_request(:get, "/autoresearch", %{}, user_token) |> json_body(401)
    assert is_binary(denied["error"])
  end

  test "POST and DELETE /autoresearch/worker-token mint a one-time token stored only as SHA-256 hash",
       %{token: token} do
    minted = admin_request(:post, "/autoresearch/worker-token", %{}, token) |> json_body(201)
    raw = minted["data"]["token"]
    assert String.starts_with?(raw, "stbl_ar_")
    assert minted["data"]["status"]["configured"] == true
    assert minted["data"]["status"]["source"] == "db"

    row = Repo.get_by!(SystemSetting, key: "autoresearch_worker")
    refute Jason.encode!(row.value) =~ raw
    assert byte_size(row.value["token_hash"]) == 64

    # Overview never exposes raw token again
    overview = admin_request(:get, "/autoresearch", %{}, token) |> json_body(200)
    assert overview["data"]["worker_configured"] == true
    refute Jason.encode!(overview) =~ raw

    # Revoke explicitly marks token revoked (fail-closed, never reactivates an older env token)
    revoked = admin_request(:delete, "/autoresearch/worker-token", %{}, token) |> json_body(200)
    assert revoked["data"]["configured"] == false
    revoked_row = Repo.get_by!(SystemSetting, key: "autoresearch_worker")
    assert revoked_row.value["revoked"] == true
  end

  test "GET /autoresearch returns safe defaults, key statuses, presets, problems and zero spend",
       %{token: token} do
    body = admin_request(:get, "/autoresearch", %{}, token) |> json_body(200)
    data = body["data"]

    assert data["config"]["enabled"] == false
    assert data["config"]["default_preset"] == "openrouter-qwen-coder"
    assert data["config"]["default_problem"] == "OP-07"
    assert data["config"]["max_usd_per_run"] == 2.0
    assert data["config"]["max_usd_per_day"] == 5.0
    assert length(data["keys"]) == 4
    assert Enum.all?(data["keys"], &(&1["configured"] == false and &1["source"] == "none"))
    assert length(data["presets"]) == 6
    assert "ALL" in data["problems"]
    assert data["summary"]["usd_today"] == 0.0
    assert data["summary"]["queued_count"] == 0
  end

  test "PUT /autoresearch/config persists valid changes, audits, and cancels queued runs when turned OFF",
       %{
         token: token
       } do
    # Turn ON and adjust budgets
    body =
      admin_request(
        :put,
        "/autoresearch/config",
        %{
          "enabled" => true,
          "default_preset" => "vast-goedel-v3-fp8",
          "default_problem" => "op-04",
          "max_usd_per_run" => 3.5,
          "max_usd_per_day" => 15.0,
          "max_gpu_minutes_per_day" => 180,
          "rounds" => 4
        },
        token
      )
      |> json_body(200)

    cfg = body["data"]["config"]
    assert cfg["enabled"] == true
    assert cfg["default_preset"] == "vast-goedel-v3-fp8"
    assert cfg["default_problem"] == "OP-04"
    assert cfg["max_usd_per_run"] == 3.5
    assert cfg["max_usd_per_day"] == 15.0
    assert cfg["max_gpu_minutes_per_day"] == 180
    assert cfg["rounds"] == 4

    # Queue a dry run, then flip OFF — queued run must be cancelled atomically
    run =
      admin_request(:post, "/autoresearch/runs", %{"dry_run" => true}, token)
      |> json_body(201)
      |> Map.fetch!("data")

    assert run["status"] == "queued"

    off_body =
      admin_request(:put, "/autoresearch/config", %{"enabled" => false}, token)
      |> json_body(200)

    assert off_body["data"]["config"]["enabled"] == false

    reloaded = Repo.get!(AutoresearchRun, run["id"])
    assert reloaded.status == "cancelled"
    assert reloaded.stop_reason == "kill_switch_off"
  end

  test "PUT /autoresearch/config returns 422 with detailed errors on invalid input", %{
    token: token
  } do
    empty =
      admin_request(:put, "/autoresearch/config", %{"unknown" => 1}, token) |> json_body(422)

    assert empty["error"] == "validation_error"
    assert empty["details"]["config"]

    bad =
      admin_request(
        :put,
        "/autoresearch/config",
        %{
          "enabled" => "yes",
          "default_preset" => "bogus",
          "base_url_override" => "ftp://bad",
          "max_usd_per_run" => 20.0,
          "max_usd_per_day" => 5.0
        },
        token
      )
      |> json_body(422)

    assert bad["error"] == "validation_error"
    assert bad["details"]["enabled"] == ["must be true or false"]
    assert bad["details"]["default_preset"] == ["is not a valid preset"]

    assert bad["details"]["base_url_override"] == [
             "must be an https URL or http://127.0.0.1 / http://localhost"
           ]

    cap =
      admin_request(
        :put,
        "/autoresearch/config",
        %{"max_usd_per_run" => 12.0, "max_usd_per_day" => 5.0},
        token
      )
      |> json_body(422)

    assert cap["details"]["max_usd_per_run"] == ["must not exceed max_usd_per_day"]
  end

  test "PUT and DELETE /autoresearch/keys/:provider encrypt at rest, scrub audit logs, and support env fallback",
       %{token: token} do
    secret = "sk-or-v1-supersecretkeyvalue9f2a"

    resp =
      admin_request(:put, "/autoresearch/keys/openrouter_api_key", %{"value" => secret}, token)
      |> json_body(200)

    assert resp["data"]["configured"] == true
    assert resp["data"]["source"] == "db"
    assert resp["data"]["hint"] == "sk-o…9f2a"
    refute Jason.encode!(resp) =~ secret

    # Verify DB stores ciphertext, never plaintext
    row = Repo.get_by!(SystemSetting, key: "autoresearch_secrets")
    stored_ct = row.value["openrouter_api_key"]["ciphertext"]
    assert String.starts_with?(stored_ct, "v1:")
    refute stored_ct =~ secret

    # Verify audit log contains only provider + hint, NEVER the plaintext secret
    [audit] = Repo.all(AdminAction)
    assert audit.action == "autoresearch.key_set"
    assert audit.details == %{"provider" => "openrouter_api_key", "hint" => "sk-o…9f2a"}
    refute Jason.encode!(audit.details) =~ secret

    # Validation errors & 404
    bad =
      admin_request(
        :put,
        "/autoresearch/keys/openrouter_api_key",
        %{"value" => "has space"},
        token
      )
      |> json_body(422)

    assert bad["details"]["value"] == ["must not contain spaces or newlines"]

    missing =
      admin_request(:put, "/autoresearch/keys/not_a_key", %{"value" => "abc"}, token)
      |> json_body(404)

    assert missing["error"] == "not_found"

    # Set env fallback, then clear DB key -> falls back cleanly to "env"
    Application.put_env(:stabileo_auth, :autoresearch_env_keys, %{
      openrouter_api_key: "sk-or-env-fallback-11112222"
    })

    cleared =
      admin_request(:delete, "/autoresearch/keys/openrouter_api_key", %{}, token)
      |> json_body(200)

    assert cleared["data"]["configured"] == true
    assert cleared["data"]["source"] == "env"
    assert cleared["data"]["hint"] == "sk-o…2222"
  end

  test "POST /autoresearch/keys/:provider/verify tests OpenRouter, Vast, and rejects SSRF on custom key",
       %{token: token} do
    # Unconfigured returns 400
    err =
      admin_request(:post, "/autoresearch/keys/openrouter_api_key/verify", %{}, token)
      |> json_body(400)

    assert err["error"] == "bad_request"

    # Configure OpenRouter + Vast keys
    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-testtoken123456"},
      token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/vast_api_key",
      %{"value" => "vast-test-token-abcdef12"},
      token
    )
    |> json_body(200)

    AutoresearchHttpStub.stub(fn
      "https://openrouter.ai/api/v1/auth/key",
      [{"Authorization", "Bearer sk-or-v1-testtoken123456"} | _] ->
        {:ok, 200, %{"data" => %{"label" => "stabileo-prod", "limit_remaining" => 18.5}}}

      "https://console.vast.ai/api/v0/users/current/",
      [{"Authorization", "Bearer vast-test-token-abcdef12"} | _] ->
        {:ok, 200, %{"email" => "ops@stabileo.com", "credit" => 42.75}}
    end)

    or_res =
      admin_request(:post, "/autoresearch/keys/openrouter_api_key/verify", %{}, token)
      |> json_body(200)

    assert or_res["data"]["ok"] == true
    assert or_res["data"]["balance_usd"] == 18.5
    assert or_res["data"]["detail"] =~ "stabileo-prod"
    refute Jason.encode!(or_res) =~ "sk-or-v1-testtoken123456"

    vast_res =
      admin_request(:post, "/autoresearch/keys/vast_api_key/verify", %{}, token)
      |> json_body(200)

    assert vast_res["data"]["ok"] == true
    assert vast_res["data"]["balance_usd"] == 42.75
    assert vast_res["data"]["detail"] =~ "$42.75"

    # Custom OpenAI-compatible key refuses server-side verify (no SSRF)
    compat_err =
      admin_request(:post, "/autoresearch/keys/openai_compat_api_key/verify", %{}, token)
      |> json_body(400)

    assert compat_err["error"] == "bad_request"
  end

  test "POST /autoresearch/runs enforces kill switch and key guards, lists runs, and cancels", %{
    token: token
  } do
    # Live run rejected while kill switch is OFF
    off =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-07"},
        token
      )
      |> json_body(403)

    assert off["error"] == "autoresearch_disabled"

    # Turn ON without configuring OPENROUTER_API_KEY -> 422 naming missing key
    admin_request(:put, "/autoresearch/config", %{"enabled" => true}, token) |> json_body(200)

    no_key =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-07"},
        token
      )
      |> json_body(422)

    assert no_key["details"]["preset"] == ["requires OPENROUTER_API_KEY to be configured first"]

    # Configure key -> queueing succeeds
    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-livekey99999999"},
      token
    )
    |> json_body(200)

    created =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-07", "max_usd_per_run" => 1.25},
        token
      )
      |> json_body(201)

    run_id = created["data"]["id"]
    assert created["data"]["status"] == "queued"
    assert created["data"]["max_usd_per_run"] == 1.25

    listed = admin_request(:get, "/autoresearch/runs?status=queued", %{}, token) |> json_body(200)
    assert listed["meta"]["total"] == 1
    assert hd(listed["data"])["id"] == run_id

    cancelled =
      admin_request(:post, "/autoresearch/runs/#{run_id}/cancel", %{}, token) |> json_body(200)

    assert cancelled["data"]["status"] == "cancelled"
    assert cancelled["data"]["stop_reason"] == "admin_cancelled"

    # Second cancel returns 409 conflict
    conflict =
      admin_request(:post, "/autoresearch/runs/#{run_id}/cancel", %{}, token) |> json_body(409)

    assert conflict["error"] == "conflict"

    # Invalid UUID returns 404
    not_found =
      admin_request(:post, "/autoresearch/runs/not-a-uuid/cancel", %{}, token) |> json_body(404)

    assert not_found["error"] == "not_found"
  end

  test "supports batch enqueue, priority ordering/updates, requeue, proof inspector, and analytics",
       %{token: token} do
    StabileoAuth.Autoresearch.Workers.reset()

    admin_request(:put, "/autoresearch/config", %{"enabled" => true}, token) |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-batchtest123456"},
      token
    )
    |> json_body(200)

    # Batch enqueue 3 problems with descending priority
    batch =
      admin_request(
        :post,
        "/autoresearch/runs/batch",
        %{
          "preset" => "openrouter-qwen-coder",
          "problems" => ["OP-09", "OP-04", "OP-08"],
          "priority" => 10,
          "workers" => 4,
          "max_retries" => 2,
          "notes" => "Overnight batch"
        },
        token
      )
      |> json_body(201)

    assert length(batch["data"]["enqueued"]) == 3
    assert batch["data"]["skipped"] == []
    [r1, r2, r3] = batch["data"]["enqueued"]
    assert r1["problem"] == "OP-09"
    assert r1["priority"] == 10
    assert r1["workers"] == 4
    assert r1["max_retries"] == 2
    assert r1["notes"] == "Overnight batch"
    assert r2["priority"] == 9
    assert r3["priority"] == 8

    # Second batch skips already-queued problems
    batch2 =
      admin_request(
        :post,
        "/autoresearch/runs/batch",
        %{"preset" => "openrouter-qwen-coder", "problems" => ["OP-09", "OP-01"]},
        token
      )
      |> json_body(201)

    assert Enum.map(batch2["data"]["enqueued"], & &1["problem"]) == ["OP-01"]
    assert batch2["data"]["skipped"] == ["OP-09"]

    # Bump r3 (OP-08) to top priority 50
    bumped =
      admin_request(:patch, "/autoresearch/runs/#{r3["id"]}/priority", %{"priority" => 50}, token)
      |> json_body(200)

    assert bumped["data"]["priority"] == 50

    # Queued list defaults to priority desc order -> OP-08 is #1
    queued =
      admin_request(:get, "/autoresearch/runs?status=queued", %{}, token) |> json_body(200)

    assert hd(queued["data"])["id"] == r3["id"]

    # Cancel r2 and requeue it cleanly
    admin_request(:post, "/autoresearch/runs/#{r2["id"]}/cancel", %{}, token) |> json_body(200)

    requeued =
      admin_request(:post, "/autoresearch/runs/#{r2["id"]}/requeue", %{}, token)
      |> json_body(201)

    assert requeued["data"]["id"] != r2["id"]
    assert requeued["data"]["status"] == "queued"
    assert requeued["data"]["problem"] == "OP-04"
    assert requeued["data"]["workers"] == 4

    # Cannot requeue a queued run
    admin_request(:post, "/autoresearch/runs/#{r1["id"]}/requeue", %{}, token) |> json_body(409)

    # Proof endpoint returns full proof metadata (initially nil)
    proof =
      admin_request(:get, "/autoresearch/runs/#{r1["id"]}/proof", %{}, token) |> json_body(200)

    assert proof["data"]["id"] == r1["id"]
    assert proof["data"]["proof_code"] == nil
    assert proof["data"]["axioms"] == []

    # Overview includes 14-day daily_series, model_breakdown, and workers list
    ov = admin_request(:get, "/autoresearch", %{}, token) |> json_body(200)
    assert length(ov["data"]["daily_series"]) == 14
    assert is_list(ov["data"]["model_breakdown"])
    assert is_list(ov["data"]["workers"])
  end
end
