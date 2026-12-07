defmodule StabileoAuth.Controllers.AutoresearchWorkerControllerTest do
  use StabileoAuth.ConnCase, async: false

  import Ecto.Query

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

  test "guards in-flight budget reservation, GPU-only cap filtering, stale leases, and heartbeat caps",
       %{admin_token: admin_token} do
    Application.put_env(:stabileo_auth, :autoresearch_worker_token, @valid_worker_token)

    # Configure OpenRouter key + tight $2/day cap and 10 min GPU cap
    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-budget-test-123456"},
      admin_token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/vast_api_key",
      %{"value" => "vast-budget-test-123456"},
      admin_token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/config",
      %{
        "enabled" => true,
        "max_usd_per_run" => 2.0,
        "max_usd_per_day" => 2.0,
        "max_gpu_minutes_per_day" => 10
      },
      admin_token
    )
    |> json_body(200)

    # Enqueue clamps oversized request overrides to saved config caps
    q1 =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{
          "preset" => "openrouter-qwen-coder",
          "problem" => "OP-07",
          "max_usd_per_run" => 99.0,
          "max_usd_per_day" => 99.0,
          "max_gpu_minutes_per_day" => 500,
          "forward_hf_token" => true
        },
        admin_token
      )
      |> json_body(201)

    assert q1["data"]["max_usd_per_run"] == 2.0
    assert q1["data"]["max_usd_per_day"] == 2.0
    assert q1["data"]["max_gpu_minutes_per_day"] == 10
    assert q1["data"]["forward_hf_token"] == false

    # Explicit null fields return 422 validation error, never 500
    bad_null =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-04", "rounds" => nil},
        admin_token
      )
      |> json_body(422)

    assert bad_null["error"] == "validation_error"

    # Enqueue second live run, then claim first -> reserves $2.00 so second worker cannot claim it
    q2 =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-04"},
        admin_token
      )
      |> json_body(201)

    claim1 =
      worker_request(:post, "/claim", %{"worker_id" => "w1"}, @valid_worker_token)
      |> json_body(200)

    assert claim1["data"]["run"]["id"] == q1["data"]["id"]
    lease1 = claim1["data"]["lease_token"]

    # Second concurrent worker sees nil because $2.00 of $2.00 daily cap is reserved in-flight
    assert worker_request(:post, "/claim", %{"worker_id" => "w2"}, @valid_worker_token)
           |> json_body(200) == %{"data" => nil}

    # Heartbeat reaching max_usd_per_run returns should_stop=true
    hb =
      worker_request(
        :post,
        "/runs/#{q1["data"]["id"]}/heartbeat",
        %{"lease_token" => lease1, "usd_spent" => 2.0},
        @valid_worker_token
      )
      |> json_body(200)

    assert hb["data"]["should_stop"] == true

    # Null metric in heartbeat returns 422 instead of 500
    assert worker_request(
             :post,
             "/runs/#{q1["data"]["id"]}/heartbeat",
             %{"lease_token" => lease1, "usd_spent" => nil},
             @valid_worker_token
           )
           |> json_body(422)

    # Mark run 1 stale (>10m old) with $0 spent and 15 gpu_minutes -> next claim reaps it and lets OpenRouter run 2 proceed despite GPU cap!
    stale_ts = DateTime.add(DateTime.utc_now() |> DateTime.truncate(:second), -900, :second)

    Repo.update_all(
      from(r in AutoresearchRun, where: r.id == ^q1["data"]["id"]),
      set: [
        usd_spent: Decimal.new("0"),
        gpu_minutes: 15.0,
        last_heartbeat_at: stale_ts,
        updated_at: stale_ts
      ]
    )

    claim2 =
      worker_request(:post, "/claim", %{"worker_id" => "w2"}, @valid_worker_token)
      |> json_body(200)

    assert claim2["data"]["run"]["id"] == q2["data"]["id"]
    reaped = Repo.get!(AutoresearchRun, q1["data"]["id"])
    assert reaped.status == "failed"
    assert reaped.stop_reason == "lease_expired"
  end

  test "claims by priority and provider capability, records worker fleet, auto-requeues retries, and stores proof code",
       %{admin_token: admin_token} do
    StabileoAuth.Autoresearch.Workers.reset()
    Application.put_env(:stabileo_auth, :autoresearch_worker_token, @valid_worker_token)

    admin_request(
      :put,
      "/autoresearch/keys/openrouter_api_key",
      %{"value" => "sk-or-v1-cap-test-123456"},
      admin_token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/keys/vast_api_key",
      %{"value" => "vast-cap-test-123456"},
      admin_token
    )
    |> json_body(200)

    admin_request(
      :put,
      "/autoresearch/config",
      %{"enabled" => true, "max_usd_per_run" => 5.0, "max_usd_per_day" => 50.0},
      admin_token
    )
    |> json_body(200)

    low_or =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{"preset" => "openrouter-qwen-coder", "problem" => "OP-01", "priority" => 1},
        admin_token
      )
      |> json_body(201)

    high_vast =
      admin_request(
        :post,
        "/autoresearch/runs",
        %{
          "preset" => "vast-goedel-v3-fp8",
          "problem" => "OP-09",
          "priority" => 20,
          "max_retries" => 1,
          "workers" => 4
        },
        admin_token
      )
      |> json_body(201)

    # Unknown or malformed provider filter refuses to silently match all providers
    assert worker_request(
             :post,
             "/claim",
             %{"worker_id" => "bad-cap", "providers" => ["nonexistent"]},
             @valid_worker_token
           )
           |> json_body(200) == %{"data" => nil}

    assert worker_request(
             :post,
             "/claim",
             %{"worker_id" => "bad-str-cap", "providers" => "openrouter"},
             @valid_worker_token
           )
           |> json_body(200) == %{"data" => nil}

    # Worker with max_workers=2 skips the workers=4 Vast job even when advertising vast provider
    assert worker_request(
             :post,
             "/claim",
             %{"worker_id" => "small-vast", "providers" => ["vast"], "max_workers" => 2},
             @valid_worker_token
           )
           |> json_body(200) == %{"data" => nil}

    # OpenRouter-only worker skips the higher-priority Vast job and claims the OpenRouter job
    or_claim =
      worker_request(
        :post,
        "/claim",
        %{"worker_id" => "api-box", "providers" => ["openrouter"], "max_workers" => 2},
        @valid_worker_token
      )
      |> json_body(200)

    assert or_claim["data"]["run"]["id"] == low_or["data"]["id"]

    # Vast GPU worker claims the Vast job and uploads verified proof code + axioms
    vast_claim =
      worker_request(
        :post,
        "/claim",
        %{
          "worker_id" => "vast-6000ada",
          "providers" => ["vast", "openai_compat"],
          "gpu" => "RTX 6000Ada",
          "max_workers" => 4
        },
        @valid_worker_token
      )
      |> json_body(200)

    assert vast_claim["data"]["run"]["id"] == high_vast["data"]["id"]
    vast_lease = vast_claim["data"]["lease_token"]

    # Worker fleet shows both online workers in overview
    ov = admin_request(:get, "/autoresearch", %{}, admin_token) |> json_body(200)
    worker_ids = Enum.map(ov["data"]["workers"], & &1["worker_id"])
    assert "vast-6000ada" in worker_ids
    assert "api-box" in worker_ids

    # Simulate stale lease with prior $0.45 spend on high_vast (max_retries=1) ->
    # expired attempt keeps its spend in the ledger and spawns a fresh retry_count=1 clone!
    stale_ts = DateTime.add(DateTime.utc_now() |> DateTime.truncate(:second), -900, :second)

    Repo.update_all(
      from(r in AutoresearchRun, where: r.id == ^high_vast["data"]["id"]),
      set: [usd_spent: Decimal.new("0.45"), last_heartbeat_at: stale_ts, updated_at: stale_ts]
    )

    reclaimed =
      worker_request(
        :post,
        "/claim",
        %{"worker_id" => "vast-6000ada-2", "providers" => ["vast"]},
        @valid_worker_token
      )
      |> json_body(200)

    retry_id = reclaimed["data"]["run"]["id"]
    assert retry_id != high_vast["data"]["id"]
    assert reclaimed["data"]["run"]["problem"] == "OP-09"
    assert reclaimed["data"]["run"]["retry_count"] == 1
    assert reclaimed["data"]["lease_token"] != vast_lease

    expired_orig = Repo.get!(AutoresearchRun, high_vast["data"]["id"])
    assert expired_orig.status == "failed"
    assert expired_orig.stop_reason == "lease_requeued"
    assert Decimal.to_float(expired_orig.usd_spent) == 0.45

    # Complete retry clone with proof_code and axioms -> inspectable via GET /proof
    done =
      worker_request(
        :post,
        "/runs/#{retry_id}/complete",
        %{
          "lease_token" => reclaimed["data"]["lease_token"],
          "status" => "completed",
          "usd_spent" => 0.18,
          "gpu_minutes" => 7.1,
          "prompt_tokens" => 9750,
          "completion_tokens" => 9459,
          "attempts" => 4,
          "proved" => true,
          "stop_reason" => "proved",
          "output_file" => "AutoresearchOut/OP_09.lean",
          "proof_code" => "import Mathlib\ntheorem op09 : True := trivial\n",
          "axioms" => ["propext", "Classical.choice", "Quot.sound"]
        },
        @valid_worker_token
      )
      |> json_body(200)

    assert done["data"]["has_proof"] == true
    assert done["data"]["axioms"] == ["propext", "Classical.choice", "Quot.sound"]

    proof =
      admin_request(:get, "/autoresearch/runs/#{retry_id}/proof", %{}, admin_token)
      |> json_body(200)

    assert proof["data"]["proof_code"] =~ "theorem op09"
    assert proof["data"]["axioms"] == ["propext", "Classical.choice", "Quot.sound"]

    # Idle claim by the original worker clears its stale active_run_id after lease expiry
    assert worker_request(
             :post,
             "/claim",
             %{"worker_id" => "vast-6000ada", "providers" => ["vast"], "max_workers" => 4},
             @valid_worker_token
           )
           |> json_body(200) == %{"data" => nil}

    ov_after = admin_request(:get, "/autoresearch", %{}, admin_token) |> json_body(200)
    w_orig = Enum.find(ov_after["data"]["workers"], &(&1["worker_id"] == "vast-6000ada"))
    assert w_orig["active_run_id"] == nil

    # Requeueing a failed run is atomic/idempotent: second requeue of the same row returns 409
    admin_request(:post, "/autoresearch/runs/#{expired_orig.id}/requeue", %{}, admin_token)
    |> json_body(201)

    admin_request(:post, "/autoresearch/runs/#{expired_orig.id}/requeue", %{}, admin_token)
    |> json_body(409)

    # Workers ETS table stays strictly bounded under bursty unique worker IDs
    StabileoAuth.Autoresearch.Workers.reset()
    for i <- 1..250, do: StabileoAuth.Autoresearch.Workers.touch("ephemeral-#{i}", %{})
    assert length(StabileoAuth.Autoresearch.Workers.list_recent()) <= 200
  end
end
