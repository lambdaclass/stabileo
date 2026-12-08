defmodule StabileoAuth.Controllers.AutoresearchPublicControllerTest do
  use StabileoAuth.ConnCase, async: false

  alias StabileoAuth.Autoresearch.{PublicSummary, Workers}
  alias StabileoRepo.Schemas.{AdminAction, AutoresearchRun, AutoresearchSubmission}

  @public_router_opts StabileoAuth.AutoresearchPublicRouter.init([])

  setup do
    Workers.reset()
    PublicSummary.invalidate()

    on_exit(fn ->
      Workers.reset()
      PublicSummary.invalidate()
    end)

    admin = Factory.insert(:admin, email: "secret-admin@example.com")
    token = admin_log_in(admin).access_token
    %{admin: admin, token: token}
  end

  defp public_request(method, path, params \\ %{}) do
    method
    |> Plug.Test.conn(path, params)
    |> Plug.Conn.put_req_header("accept", "application/json")
    |> Plug.Conn.put_req_header("user-agent", "public-test")
    |> StabileoAuth.AutoresearchPublicRouter.call(@public_router_opts)
  end

  describe "GET / (public live status)" do
    test "returns sanitized live queue, worker GPUs, recent proved runs, and pending submissions without secrets",
         %{admin: admin} do
      now = DateTime.utc_now() |> DateTime.truncate(:second)

      Workers.touch("gpu-box-internal-01.lan", %{
        providers: ["vast"],
        gpu: "RTX 6000 Ada",
        max_workers: 4
      })

      # Active non-dry-run run
      Repo.insert!(%AutoresearchRun{
        status: "running",
        preset: "vast-goedel-v3-fp8",
        provider: "vast",
        problem: "OP-04",
        dry_run: false,
        attempts: 5,
        usd_spent: Decimal.new("1.2345"),
        notes: "PRIVATE_ADMIN_NOTE_SHOULD_NOT_LEAK",
        error_message: "INTERNAL_STACK_TRACE_SHOULD_NOT_LEAK",
        worker_id: "gpu-box-internal-01.lan",
        requested_by_id: admin.id,
        started_at: now
      })

      # Queued non-dry-run run
      Repo.insert!(%AutoresearchRun{
        status: "queued",
        preset: "vast-goedel-v3-fp8",
        provider: "vast",
        problem: "OP-07",
        priority: 25,
        dry_run: false,
        notes: "PRIVATE_QUEUED_NOTE",
        requested_by_id: admin.id
      })

      # Completed proved run
      Repo.insert!(%AutoresearchRun{
        status: "completed",
        preset: "vast-goedel-v3-fp8",
        provider: "vast",
        problem: "OP-09",
        dry_run: false,
        proved: true,
        attempts: 4,
        axioms: ["propext", "Classical.choice", "Quot.sound"],
        output_file: "lean/FrictionalDuality/PolyhedralDiscontinuity3D.lean",
        finished_at: now,
        requested_by_id: admin.id
      })

      # Dry-run should be excluded from public aggregates
      Repo.insert!(%AutoresearchRun{
        status: "queued",
        preset: "local-openai",
        provider: "openai_compat",
        problem: "OP-01",
        dry_run: true,
        requested_by_id: admin.id
      })

      # Pending community submission
      Repo.insert!(%AutoresearchSubmission{
        category: "code_clause",
        target: "NBR 6118:2023 §17.4.2",
        inputs: "bw = 300 mm",
        contact_email: "private-engineer@firm.example.com",
        client_ip_hash: "deadbeef12345678",
        status: "pending"
      })

      conn = public_request(:get, "/")
      body = json_body(conn, 200)
      data = body["data"]

      assert [cache_hdr] = Plug.Conn.get_resp_header(conn, "cache-control")
      assert cache_hdr == "no-store"

      assert data["workers_online"] == 1
      assert data["workers_gpus"] == ["RTX 6000 Ada"]

      assert data["queue"] == %{
               "queued_count" => 1,
               "running_count" => 1,
               "completed_count" => 1,
               "proved_count" => 1,
               "attempts_total" => 9,
               "pending_submissions" => 1
             }

      assert [active] = data["active_runs"]
      assert active["problem"] == "OP-04"
      assert active["attempts"] == 5

      assert [queued] = data["queued_runs"]
      assert queued["problem"] == "OP-07"
      assert queued["priority"] == 25

      assert [proved] = data["recent_proved"]
      assert proved["problem"] == "OP-09"
      assert proved["output_file"] == "lean/FrictionalDuality/PolyhedralDiscontinuity3D.lean"
      assert proved["axioms"] == ["propext", "Classical.choice", "Quot.sound"]

      # Strict zero-leak privacy assertions
      raw = Jason.encode!(body)
      refute raw =~ "secret-admin@example.com"
      refute raw =~ "private-engineer@firm.example.com"
      refute raw =~ "gpu-box-internal-01.lan"
      refute raw =~ "PRIVATE_ADMIN_NOTE"
      refute raw =~ "PRIVATE_QUEUED_NOTE"
      refute raw =~ "INTERNAL_STACK_TRACE"
      refute raw =~ "1.2345"
      refute raw =~ "deadbeef12345678"
    end
  end

  describe "POST /submissions (public engineer report intake)" do
    test "stores valid submission with hashed IP and returns minimal receipt" do
      conn =
        public_request(:post, "/submissions", %{
          "category" => "code_clause",
          "target" => "NBR 6118:2023 §17.4.2",
          "inputs" => "bw = 300 mm, d = 600 mm, fck = 30 MPa",
          "expected_vs_actual" => "Jump across fck threshold",
          "contact_email" => "eng@studio.com.br",
          "locale" => "pt"
        })

      body = json_body(conn, 201)
      receipt = body["data"]
      assert is_binary(receipt["id"])
      assert receipt["status"] == "pending"
      assert receipt["category"] == "code_clause"
      assert receipt["target"] == "NBR 6118:2023 §17.4.2"
      refute Map.has_key?(receipt, "contact_email")
      refute Map.has_key?(receipt, "client_ip_hash")

      saved = Repo.get!(AutoresearchSubmission, receipt["id"])
      assert saved.contact_email == "eng@studio.com.br"
      assert saved.locale == "pt"
      assert byte_size(saved.client_ip_hash) == 64
      refute saved.client_ip_hash =~ "127.0.0.1"
    end

    test "accepts explicit empty strings for optional fields without Postgres NOT NULL errors" do
      conn =
        public_request(:post, "/submissions", %{
          "category" => "code_clause",
          "target" => "ACI 318-25 §22.6.5.2",
          "inputs" => "d = 450 mm, f'c = 35 MPa",
          "expected_vs_actual" => "",
          "contact_email" => "",
          "locale" => "en",
          "ar_company_fax_check" => ""
        })

      body = json_body(conn, 201)
      saved = Repo.get!(AutoresearchSubmission, body["data"]["id"])
      assert saved.expected_vs_actual == ""
      assert saved.contact_email == ""
    end

    test "silently drops bots that fill the honeypot field without writing to Postgres or crashing on non-string target" do
      conn =
        public_request(:post, "/submissions", %{
          "category" => "code_clause",
          "target" => %{"nested" => "bot-object"},
          "inputs" => "spam",
          "ar_company_fax_check" => "bot-filled"
        })

      body = json_body(conn, 201)
      assert body["data"]["status"] == "pending"
      assert body["data"]["target"] == ""
      assert Repo.aggregate(AutoresearchSubmission, :count, :id) == 0
    end

    test "returns 422 on missing details or malformed email" do
      conn =
        public_request(:post, "/submissions", %{
          "target" => "ACI 318-25",
          "contact_email" => "bad-email"
        })

      body = json_body(conn, 422)
      assert body["error"] == "validation_error"
    end
  end

  describe "Admin submissions inbox, triage, and promotion" do
    test "rejects unauthenticated and non-admin callers" do
      admin_request(:get, "/autoresearch/submissions") |> json_body(401)
      user_token = log_in(Factory.insert(:account)).access_token
      admin_request(:get, "/autoresearch/submissions", %{}, user_token) |> json_body(401)
    end

    test "lists, triages, and promotes a community submission to a queued prover run", %{
      token: token
    } do
      # Submit publicly
      created =
        public_request(:post, "/submissions", %{
          "category" => "open_problem",
          "target" => "OP-04 blast P-I curve lower bound for bilinear resistance",
          "inputs" => "Td = 0.05 s, R_m = 40 kN",
          "expected_vs_actual" =>
            "Biggs asymptotic envelope holds without waveform shape assumptions",
          "contact_email" => "researcher@uni.edu",
          "locale" => "en"
        })
        |> json_body(201)

      sub_id = created["data"]["id"]

      # Admin overview summary includes pending count
      overview = admin_request(:get, "/autoresearch", %{}, token) |> json_body(200)
      assert overview["data"]["summary"]["pending_submissions_count"] == 1

      # Admin lists submissions and sees contact email
      list =
        admin_request(:get, "/autoresearch/submissions?status=pending", %{}, token)
        |> json_body(200)

      assert list["meta"]["total"] == 1
      [row] = list["data"]
      assert row["id"] == sub_id
      assert row["contact_email"] == "researcher@uni.edu"

      # Manual triage cannot set queued without a linked run, and empty admin_notes persists cleanly
      admin_request(
        :patch,
        "/autoresearch/submissions/#{sub_id}",
        %{"status" => "queued", "admin_notes" => ""},
        token
      )
      |> json_body(422)

      triaged =
        admin_request(
          :patch,
          "/autoresearch/submissions/#{sub_id}",
          %{"status" => "triaged", "admin_notes" => ""},
          token
        )
        |> json_body(200)

      assert triaged["data"]["status"] == "triaged"
      assert triaged["data"]["admin_notes"] == ""

      triaged =
        admin_request(
          :patch,
          "/autoresearch/submissions/#{sub_id}",
          %{"status" => "triaged", "admin_notes" => "Matches OP-04 scope"},
          token
        )
        |> json_body(200)

      assert triaged["data"]["status"] == "triaged"
      assert triaged["data"]["admin_notes"] == "Matches OP-04 scope"
      assert triaged["data"]["reviewed_by"]["email"] == "secret-admin@example.com"

      # Promoting live run fails closed while kill switch is OFF
      denied =
        admin_request(
          :post,
          "/autoresearch/submissions/#{sub_id}/promote",
          %{"problem" => "OP-04", "preset" => "local-openai", "dry_run" => false},
          token
        )
        |> json_body(403)

      assert denied["error"] == "autoresearch_disabled"

      # Turn kill switch ON and promote to queued prover run
      admin_request(:put, "/autoresearch/config", %{"enabled" => true}, token) |> json_body(200)

      promoted =
        admin_request(
          :post,
          "/autoresearch/submissions/#{sub_id}/promote",
          %{"problem" => "OP-04", "preset" => "local-openai", "priority" => 20},
          token
        )
        |> json_body(201)

      assert promoted["data"]["submission"]["status"] == "queued"
      assert promoted["data"]["submission"]["linked_run_id"] == promoted["data"]["run"]["id"]
      assert promoted["data"]["run"]["problem"] == "OP-04"
      assert promoted["data"]["run"]["priority"] == 20
      assert promoted["data"]["run"]["notes"] =~ "[Community #"

      # Re-promoting an already linked submission returns 409 conflict
      conflict =
        admin_request(
          :post,
          "/autoresearch/submissions/#{sub_id}/promote",
          %{"problem" => "OP-04", "preset" => "local-openai"},
          token
        )
        |> json_body(409)

      assert conflict["error"] == "conflict"

      # Audit trail recorded both triage and promote
      actions = Repo.all(AdminAction) |> Enum.map(& &1.action)
      assert "autoresearch.submission_triage" in actions
      assert "autoresearch.submission_promote" in actions

      # Public summary now shows 0 pending submissions and 1 queued OP-04 run
      pub = public_request(:get, "/") |> json_body(200)
      assert pub["data"]["queue"]["pending_submissions"] == 0
      assert pub["data"]["queue"]["queued_count"] == 1
      assert hd(pub["data"]["queued_runs"])["problem"] == "OP-04"

      # Dismissed submission cannot be promoted
      dismissed_sub =
        Repo.insert!(%AutoresearchSubmission{
          category: "code_clause",
          target: "Duplicate report",
          inputs: "dup",
          status: "dismissed"
        })

      admin_request(
        :post,
        "/autoresearch/submissions/#{dismissed_sub.id}/promote",
        %{"problem" => "OP-07", "preset" => "local-openai"},
        token
      )
      |> json_body(409)
    end
  end
end
