defmodule StabileoAuth.Controllers.AutoresearchWorkerControllerTest do
  use StabileoAuth.ConnCase, async: false

  alias StabileoRepo.Schemas.AutoresearchRun

  @worker_opts StabileoAuth.AutoresearchWorkerRouter.init([])
  @valid_worker_token "worker-secret-token-at-least-32-bytes-long-0123456789"

  setup do
    orig = Application.get_env(:stabileo_auth, :autoresearch_worker_token)

    on_exit(fn ->
      if orig,
        do: Application.put_env(:stabileo_auth, :autoresearch_worker_token, orig),
        else: Application.delete_env(:stabileo_auth, :autoresearch_worker_token)
    end)

    admin = Factory.insert(:admin)
    admin_token = admin_log_in(admin).access_token
    %{admin: admin, admin_token: admin_token}
  end

  defp worker_request(method, path, params \\ %{}, token \\ nil) do
    conn =
      method
      |> Plug.Test.conn(path, params)
      |> Plug.Conn.put_req_header("accept", "application/json")

    conn =
      if token, do: Plug.Conn.put_req_header(conn, "authorization", "Bearer #{token}"), else: conn

    StabileoAuth.AutoresearchWorkerRouter.call(conn, @worker_opts)
  end

  test "fails closed with 404 when AUTORESEARCH_WORKER_TOKEN is unset or too short" do
    Application.delete_env(:stabileo_auth, :autoresearch_worker_token)
    body = worker_request(:post, "/claim", %{}, @valid_worker_token) |> json_body(404)
    assert body["error"] == "not_found"

    Application.put_env(:stabileo_auth, :autoresearch_worker_token, "too-short")
    short = worker_request(:post, "/claim", %{}, "too-short") |> json_body(404)
    assert short["error"] == "not_found"
  end

  test "returns 401 when worker token is missing or wrong" do
    Application.put_env(:stabileo_auth, :autoresearch_worker_token, @valid_worker_token)

    no_hdr = worker_request(:post, "/claim") |> json_body(401)
    assert no_hdr["error"] == "unauthorized"

    wrong = worker_request(:post, "/claim", %{}, "wrong-token") |> json_body(401)
    assert wrong["error"] == "unauthorized"
  end

  test "DB-generated worker token authenticates worker and revocation never falls back to older env token",
       %{admin_token: admin_token} do
    Application.put_env(:stabileo_auth, :autoresearch_worker_token, @valid_worker_token)

    mint_conn = admin_request(:post, "/autoresearch/worker-token", %{}, admin_token)
    assert Plug.Conn.get_resp_header(mint_conn, "cache-control") == ["no-store"]
    token = json_body(mint_conn, 201)["data"]["token"]

    assert worker_request(:post, "/claim", %{"worker_id" => "box-1"}, token) |> json_body(200) ==
             %{
               "data" => nil
             }

    assert worker_request(:post, "/claim", %{}, "wrong-token") |> json_body(401)

    admin_request(:delete, "/autoresearch/worker-token", %{}, admin_token) |> json_body(200)
    # Neither the revoked DB token nor the older env token works after explicit revocation
    assert worker_request(:post, "/claim", %{}, token) |> json_body(404)
    assert worker_request(:post, "/claim", %{}, @valid_worker_token) |> json_body(404)
  end

  test "claim returns strictly scoped credentials + lease token, enforces lease on heartbeat/complete, and handles missing keys cleanly",
       %{admin_token: admin_token} do
    Application.put_env(:stabileo_auth, :autoresearch_worker_token, @valid_worker_token)

    admin_request(:put, "/autoresearch/config", %{"enabled" => true}, admin_token)
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-scoped-openrouter-key"},
      admin_token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/vast_api_key",
      %{"value" => "vast-must-not-leak-to-openrouter"},
      admin_token
    )
    |> json_body(200)

    queued =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-07"},
        admin_token
      )
      |> json_body(201)

    run_id = queued["data"]["id"]

    # Completing an unclaimed queued run returns 409
    assert worker_request(
             :post,
             "/runs/#{run_id}/complete",
             %{"lease_token" => "none", "status" => "completed"},
             @valid_worker_token
           )
           |> json_body(409)

    claim_conn =
      worker_request(:post, "/claim", %{"worker_id" => "lean-box-1"}, @valid_worker_token)

    assert Plug.Conn.get_resp_header(claim_conn, "cache-control") == ["no-store"]
    claimed = json_body(claim_conn, 200)

    lease_token = claimed["data"]["lease_token"]
    assert is_binary(lease_token) and byte_size(lease_token) >= 24
    assert claimed["data"]["run"]["id"] == run_id
    assert claimed["data"]["run"]["status"] == "running"
    assert claimed["data"]["run"]["worker_id"] == "lean-box-1"
    refute Map.has_key?(claimed["data"]["run"], "lease_token")

    assert claimed["data"]["credentials"] == %{
             "OPENROUTER_API_KEY" => "sk-or-v1-scoped-openrouter-key"
           }

    # Second claim sees nothing (single-claim exclusivity)
    second =
      worker_request(:post, "/claim", %{"worker_id" => "lean-box-2"}, @valid_worker_token)
      |> json_body(200)

    assert second["data"] == nil

    # Wrong lease token rejected with 403
    assert worker_request(
             :post,
             "/runs/#{run_id}/heartbeat",
             %{"lease_token" => "wrong-lease", "usd_spent" => 99.0},
             @valid_worker_token
           )
           |> json_body(403)

    assert worker_request(
             :post,
             "/runs/#{run_id}/complete",
             %{"lease_token" => "wrong-lease", "status" => "completed"},
             @valid_worker_token
           )
           |> json_body(403)

    # Valid heartbeat updates progress
    hb1 =
      worker_request(
        :post,
        "/runs/#{run_id}/heartbeat",
        %{
          "lease_token" => lease_token,
          "usd_spent" => 0.12,
          "attempts" => 2,
          "prompt_tokens" => 1500,
          "completion_tokens" => 400
        },
        @valid_worker_token
      )
      |> json_body(200)

    assert hb1["data"]["should_stop"] == false
    assert hb1["data"]["run"]["attempts"] == 2

    # Admin flips kill switch OFF -> next heartbeat signals should_stop=true
    admin_request(:put, "/autoresearch/config", %{"enabled" => false}, admin_token)
    |> json_body(200)

    hb2 =
      worker_request(
        :post,
        "/runs/#{run_id}/heartbeat",
        %{"lease_token" => lease_token, "usd_spent" => 0.25},
        @valid_worker_token
      )
      |> json_body(200)

    assert hb2["data"]["should_stop"] == true

    complete_payload = %{
      "lease_token" => lease_token,
      "status" => "completed",
      "usd_spent" => 0.35,
      "gpu_minutes" => 0.0,
      "prompt_tokens" => 4200,
      "completion_tokens" => 1100,
      "attempts" => 4,
      "proved" => true,
      "stop_reason" => "proved",
      "output_file" => "AutoresearchOut/OP-07_proof.lean"
    }

    done =
      worker_request(:post, "/runs/#{run_id}/complete", complete_payload, @valid_worker_token)
      |> json_body(200)

    assert done["data"]["status"] == "completed"
    assert done["data"]["proved"] == true
    assert done["data"]["usd_spent"] == 0.35

    # Idempotent retry of terminal completion succeeds cleanly
    retry =
      worker_request(:post, "/runs/#{run_id}/complete", complete_payload, @valid_worker_token)
      |> json_body(200)

    assert retry["data"]["status"] == "completed"
    assert retry["data"]["usd_spent"] == 0.35

    saved = Repo.get!(AutoresearchRun, run_id)
    assert saved.proved == true
    assert saved.attempts == 4

    # Removing a key after enqueue fails that run cleanly instead of wedging the queue
    admin_request(:put, "/autoresearch/config", %{"enabled" => true}, admin_token)
    |> json_body(200)

    queued2 =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-04"},
        admin_token
      )
      |> json_body(201)

    admin_request(:delete, "/autoresearch/keys/openrouter_api_key", %{}, admin_token)
    |> json_body(200)

    assert worker_request(:post, "/claim", %{"worker_id" => "lean-box-1"}, @valid_worker_token)
           |> json_body(200) == %{"data" => nil}

    failed_run = Repo.get!(AutoresearchRun, queued2["data"]["id"])
    assert failed_run.status == "failed"
    assert failed_run.stop_reason == "missing_credentials"
  end
end
