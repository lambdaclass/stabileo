defmodule StabileoPrivacy.Controllers.Admin.RequestControllerTest do
  use StabileoPrivacy.ConnCase, async: false

  alias StabileoRepo.Schemas.{
    Account,
    AdminAction,
    AssignmentAttempt,
    PrivacyRequest,
    PrivacyRequestTask
  }

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin)}
  end

  defp register(token, attrs) do
    admin_request(
      :post,
      "/requests",
      Map.merge(%{"kind" => "erasure", "channel" => "email"}, attrs),
      token
    )
  end

  defp verify(token, id) do
    admin_request(
      :post,
      "/requests/#{id}/verify",
      %{"method" => "registered_mailbox", "note" => "Replied from the account address"},
      token
    )
    |> json_body(200)
  end

  defp close_tasks(token, tasks) do
    for task <- tasks, task["action"] != "decide" do
      admin_request(
        :put,
        "/tasks/#{task["id"]}",
        %{
          "status" => "not_applicable",
          "evidence_kind" => "system_not_used",
          "note" => "No data of this person there"
        },
        token
      )
      |> json_body(200)
    end
  end

  defp answer(token, id) do
    admin_request(
      :post,
      "/requests/#{id}/deliveries",
      %{
        "kind" => "answer",
        "at" => DateTime.to_iso8601(DateTime.utc_now()),
        "channel" => "email"
      },
      token
    )
    |> json_body(200)
  end

  defp audit_actions(id),
    do:
      Repo.all(from(a in AdminAction, where: a.target_id == ^id, select: a.action)) |> Enum.sort()

  test "a mail request runs from registration to a closure that needs evidence and an answer", %{
    token: token
  } do
    %{account: account} = Fixtures.populated()

    data =
      register(token, %{
        "received_at" => "2026-05-21T14:05:00Z",
        "contact_email" => "representative@example.invalid",
        "account_email" => " #{String.upcase(account.email)} "
      })
      |> json_body(201)
      |> Map.fetch!("data")

    assert data["status"] == "received"
    assert data["received_at"] == "2026-05-21T14:05:00Z"
    assert data["due_at"] == "2026-05-30T02:59:59Z"
    assert data["ack_due_at"] == nil
    assert data["match"] == %{"status" => "one", "account_id" => account.id}
    assert data["contact_email"] == "representative@example.invalid"
    assert data["subject_email"] == account.email
    id = data["id"]

    impact = admin_request(:get, "/requests/#{id}/impact", %{}, token) |> json_body(200)
    assert impact["data"]["blockers"] == []
    assert Repo.get!(Account, account.id).is_active

    assert admin_request(:post, "/requests/#{id}/restrict", %{}, token)
           |> json_body(409)
           |> Map.get("error") == "not_verified"

    assert verify(token, id)["data"]["status"] == "verified"

    restricted = admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)
    assert restricted["data"]["status"] == "restricted"
    refute Repo.get!(Account, account.id).is_active

    wrong =
      admin_request(
        :post,
        "/requests/#{id}/execute",
        %{"confirm_reference" => "AAAA-BBBB-CCCC"},
        token
      )
      |> json_body(422)

    assert wrong["details"]["confirm_reference"] == ["does not match"]
    assert Repo.get(Account, account.id)

    executed =
      admin_request(
        :post,
        "/requests/#{id}/execute",
        %{"confirm_reference" => String.downcase(data["reference"])},
        token
      )
      |> json_body(200)

    assert executed["data"]["status"] == "executed"
    assert Repo.get(Account, account.id) == nil
    assert executed["data"]["match"] == %{"status" => "none"}

    early =
      admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token) |> json_body(409)

    assert early["error"] == "tasks_pending"

    [first | _] = executed["data"]["tasks"]

    no_evidence =
      admin_request(:put, "/tasks/#{first["id"]}", %{"status" => "done", "note" => ""}, token)
      |> json_body(422)

    assert no_evidence["details"]["evidence_kind"] == ["can't be blank"]
    assert no_evidence["details"]["note"] == ["can't be blank"]

    short =
      admin_request(
        :put,
        "/tasks/#{first["id"]}",
        %{
          "status" => "not_applicable",
          "evidence_kind" => "provider_confirmation",
          "note" => "ok"
        },
        token
      )
      |> json_body(422)

    assert short["details"]["evidence_kind"] == ["is invalid"]
    assert short["details"]["note"] == ["should be at least 10 character(s)"]

    stale =
      admin_request(
        :put,
        "/tasks/#{first["id"]}",
        %{
          "action" => if(first["action"] == "notify", do: "verify", else: "notify"),
          "status" => "not_applicable",
          "evidence_kind" => "system_not_used",
          "note" => "No data of this person there"
        },
        token
      )
      |> json_body(409)

    assert stale["error"] == "task_changed"
    assert Repo.get!(PrivacyRequestTask, first["id"]).status == "pending"

    close_tasks(token, executed["data"]["tasks"])
    still_open = Repo.get!(PrivacyRequest, id)
    assert still_open.status == "executed"

    unanswered =
      admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token) |> json_body(409)

    assert unanswered["error"] == "answer_missing"

    answered = answer(token, id)
    assert {:ok, at, 0} = DateTime.from_iso8601(answered["data"]["answered_at"])
    assert DateTime.diff(DateTime.utc_now(), at) in 0..60
    assert answered["data"]["answer_channel"] == "email"

    closed =
      admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token) |> json_body(200)

    assert closed["data"]["status"] == "closed"
    assert closed["data"]["closing_code"] == "done"

    late_task =
      admin_request(
        :put,
        "/tasks/#{first["id"]}",
        %{"status" => "failed", "note" => "Changed my mind later"},
        token
      )
      |> json_body(409)

    assert late_task["error"] == "request_closed"

    actions = audit_actions(id)

    for action <-
          ~w(privacy.register privacy.verify privacy.restrict privacy.execute privacy.delivery privacy.close),
        do: assert(action in actions, "missing audit #{action}")

    refute "privacy.close" in (actions -- ["privacy.close"])
    assert Enum.count(actions, &(&1 == "privacy.close")) == 1

    for row <- Repo.all(from(a in AdminAction, where: a.target_type == "privacy_request")),
        do: refute(Jason.encode!(row.details) =~ "@")
  end

  test "a failed action leaves no audit row", %{token: token} do
    id =
      register(token, %{"contact_email" => "a@example.invalid"})
      |> json_body(201)
      |> get_in(["data", "id"])

    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(409)
    refute "privacy.restrict" in audit_actions(id)
  end

  test "an account id and an address that name different accounts are refused", %{token: token} do
    one = Fixtures.google_account()
    other = Fixtures.google_account()

    body =
      register(token, %{"account_id" => one.id, "account_email" => other.email}) |> json_body(409)

    assert body["error"] == "identity_conflict"
    assert Repo.aggregate(PrivacyRequest, :count) == 0
  end

  test "an unknown address is registered without a match, linked later, and must match the named address",
       %{token: token} do
    body =
      register(token, %{
        "account_email" => "later@example.invalid",
        "contact_email" => "later@example.invalid"
      })
      |> json_body(201)

    assert body["data"]["match"] == %{"status" => "none"}
    id = body["data"]["id"]

    assert admin_request(:get, "/requests/#{id}/impact", %{}, token)
           |> json_body(409)
           |> Map.get("error") == "no_account"

    stranger = Fixtures.google_account()

    assert admin_request(:post, "/requests/#{id}/link", %{"account_id" => stranger.id}, token)
           |> json_body(409)
           |> Map.get("error") == "identity_conflict"

    account = Fixtures.google_account(email: "later@example.invalid")

    linked =
      admin_request(:post, "/requests/#{id}/link", %{"account_id" => account.id}, token)
      |> json_body(200)

    assert linked["data"]["match"] == %{"status" => "one", "account_id" => account.id}

    assert admin_request(:post, "/requests/#{id}/link", %{"account_id" => account.id}, token)
           |> json_body(409)
           |> Map.get("error") == "account_already_linked"
  end

  test "a verified erasure with no account is investigated system by system and closed as no_account",
       %{token: token} do
    id =
      register(token, %{
        "contact_email" => "nobody@example.invalid",
        "account_email" => "nobody@example.invalid"
      })
      |> json_body(201)
      |> get_in(["data", "id"])

    assert admin_request(:post, "/requests/#{id}/no-account", %{}, token)
           |> json_body(409)
           |> Map.get("error") ==
             "invalid_transition"

    verify(token, id)
    body = admin_request(:post, "/requests/#{id}/no-account", %{}, token) |> json_body(200)
    assert body["data"]["status"] == "executed"

    systems = body["data"]["tasks"] |> Enum.map(& &1["system"]) |> Enum.sort()

    assert systems ==
             Enum.sort(~w(meta tiktok x google_ads ai_provider mailbox backups server_logs))

    assert admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token)
           |> json_body(409)
           |> Map.get("error") ==
             "invalid_transition"

    close_tasks(token, body["data"]["tasks"])
    answer(token, id)

    closed =
      admin_request(:post, "/requests/#{id}/close", %{"code" => "no_account"}, token)
      |> json_body(200)

    assert closed["data"]["status"] == "closed"
    assert closed["data"]["closing_code"] == "no_account"
  end

  test "a second open erasure of the same account is a conflict", %{token: token} do
    account = Fixtures.google_account()
    register(token, %{"account_id" => account.id}) |> json_body(201)

    assert register(token, %{"account_id" => account.id}) |> json_body(409) |> Map.get("error") ==
             "erasure_already_open"
  end

  test "an admin cannot restrict an erasure of their own account", %{admin: admin, token: token} do
    id = register(token, %{"account_id" => admin.id}) |> json_body(201) |> get_in(["data", "id"])
    verify(token, id)

    body = admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(422)
    assert body["error"] == "blocked"
    assert "self" in body["details"]["blockers"]
    assert "admin_account" in body["details"]["blockers"]
    assert Repo.get!(Account, admin.id).is_active
  end

  test "review: typed basis, the request's code, an allowed decision; exams can only be pseudonymized",
       %{token: token} do
    teacher = Fixtures.google_account()
    students = [Fixtures.google_account(), Fixtures.google_account()]
    shared = Fixtures.assignment(teacher)
    attempts = for s <- students, do: Fixtures.attempt(shared, s)

    id =
      register(token, %{"account_id" => teacher.id}) |> json_body(201) |> get_in(["data", "id"])

    verify(token, id)
    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)
    ref = Repo.get!(PrivacyRequest, id).reference

    body =
      admin_request(:post, "/requests/#{id}/execute", %{"confirm_reference" => ref}, token)
      |> json_body(200)

    assert body["data"]["status"] == "needs_review"
    assert body["data"]["review_options"] == %{"third_party_attempts" => ["pseudonymize"]}

    base = %{
      "code" => "third_party_attempts",
      "confirm_reference" => ref,
      "basis" => "academic_record"
    }

    assert admin_request(
             :post,
             "/requests/#{id}/review",
             Map.delete(base, "confirm_reference") |> Map.put("decision", "pseudonymize"),
             token
           )
           |> json_body(422)
           |> get_in(["details", "confirm_reference"]) == ["can't be blank"]

    assert admin_request(
             :post,
             "/requests/#{id}/review",
             Map.merge(base, %{"basis" => "because", "decision" => "pseudonymize"}),
             token
           )
           |> json_body(422)
           |> get_in(["details", "basis"]) == ["is invalid"]

    refused =
      admin_request(:post, "/requests/#{id}/review", Map.put(base, "decision", "erase"), token)
      |> json_body(422)

    assert refused["error"] == "decision_not_allowed"
    assert refused["details"]["allowed"] == ["pseudonymize"]
    for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))

    done =
      admin_request(
        :post,
        "/requests/#{id}/review",
        Map.put(base, "decision", "pseudonymize"),
        token
      )
      |> json_body(200)

    assert done["data"]["status"] == "executed"

    assert Enum.find(done["data"]["tasks"], &(&1["system"] == "third_party_attempts"))["status"] ==
             "done"

    assert done["data"]["results"]["review"]["third_party_attempts"]["basis"] == "academic_record"
    for a <- attempts, do: assert(Repo.get(AssignmentAttempt, a.id))

    decide_task = Enum.find(done["data"]["tasks"], &(&1["action"] == "decide"))

    assert admin_request(:put, "/tasks/#{decide_task["id"]}", %{"status" => "pending"}, token)
           |> json_body(409)
           |> Map.get("error") == "invalid_transition"
  end

  test "verification needs a known method and a note", %{token: token} do
    id =
      register(token, %{"contact_email" => "a@example.invalid"})
      |> json_body(201)
      |> get_in(["data", "id"])

    assert admin_request(
             :post,
             "/requests/#{id}/verify",
             %{"method" => "passport", "note" => "x"},
             token
           )
           |> json_body(422)
           |> get_in(["details", "method"]) == ["is invalid"]

    assert admin_request(:post, "/requests/#{id}/verify", %{"method" => "other"}, token)
           |> json_body(422)
           |> get_in(["details", "note"]) == ["can't be blank"]
  end

  test "overdue names the late milestone, and an executed request with open tasks still counts",
       %{token: token} do
    old =
      register(token, %{
        "received_at" => "2026-01-05T10:00:00Z",
        "contact_email" => "o@example.invalid"
      })
      |> json_body(201)

    _new =
      register(token, %{"kind" => "access", "contact_email" => "n@example.invalid"})
      |> json_body(201)

    cancellation =
      register(token, %{
        "kind" => "cancellation",
        "received_at" => "2026-01-05T10:00:00Z",
        "contact_email" => "c@example.invalid"
      })
      |> json_body(201)

    body = admin_request(:get, "/requests", %{"overdue" => "true"}, token) |> json_body(200)
    late = Map.new(body["data"], &{&1["id"], &1["late"]})
    assert late[old["data"]["id"]] == ["answer"]
    assert late[cancellation["data"]["id"]] == ["acknowledgement", "answer"]
    assert cancellation["data"]["ack_due_at"] == "2026-01-06T10:00:00Z"

    %{account: account} = Fixtures.populated()

    id =
      register(token, %{"account_id" => account.id, "received_at" => "2026-01-05T10:00:00Z"})
      |> json_body(201)
      |> get_in(["data", "id"])

    verify(token, id)
    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)
    ref = Repo.get!(PrivacyRequest, id).reference

    executed =
      admin_request(:post, "/requests/#{id}/execute", %{"confirm_reference" => ref}, token)
      |> json_body(200)

    assert executed["data"]["overdue"]
    assert "tasks" in executed["data"]["late"]

    body = admin_request(:get, "/requests", %{"overdue" => "true"}, token) |> json_body(200)
    assert id in Enum.map(body["data"], & &1["id"])

    body = admin_request(:get, "/requests", %{"kind" => "access"}, token) |> json_body(200)
    assert body["meta"]["total"] == 1
  end

  test "dates that cannot be are refused: ahead of now, unreadable, due or answered before the reception",
       %{token: token} do
    ahead = DateTime.utc_now() |> DateTime.add(3600) |> DateTime.to_iso8601()

    for {attrs, field} <- [
          {%{"received_at" => ahead}, "received_at"},
          {%{"received_at" => "yesterday"}, "received_at"},
          {%{"received_at" => "2026-05-21T14:05:00Z", "due_at" => "2026-05-20T00:00:00Z"},
           "due_at"}
        ] do
      body =
        register(token, Map.put(attrs, "contact_email", "d@example.invalid")) |> json_body(422)

      assert Map.keys(body["details"]) == [field]
    end

    assert Repo.aggregate(PrivacyRequest, :count) == 0

    id =
      register(token, %{
        "kind" => "access",
        "contact_email" => "d@example.invalid",
        "received_at" => "2026-05-21T14:05:40Z"
      })
      |> json_body(201)
      |> get_in(["data", "id"])

    deliver = fn kind, at ->
      admin_request(
        :post,
        "/requests/#{id}/deliveries",
        %{"kind" => kind, "at" => at, "channel" => "email"},
        token
      )
    end

    for {kind, field} <- [{"receipt", "receipt_sent_at"}, {"answer", "answered_at"}],
        at <- [ahead, "2026-05-21T14:04:00Z"] do
      assert [^field] =
               deliver.(kind, at) |> json_body(422) |> Map.fetch!("details") |> Map.keys()
    end

    saved = Repo.get!(PrivacyRequest, id)
    assert {saved.receipt_sent_at, saved.answered_at} == {nil, nil}
    deliver.("answer", "2026-05-21T14:05:00Z") |> json_body(200)
    assert Repo.get!(PrivacyRequest, id).answered_at == ~U[2026-05-21 14:05:00Z]
  end

  test "an answer sent before the erasure does not answer for it", %{token: token} do
    account = Fixtures.google_account()

    id =
      register(token, %{"account_id" => account.id, "received_at" => "2026-05-21T14:05:00Z"})
      |> json_body(201)
      |> get_in(["data", "id"])

    verify(token, id)
    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)

    admin_request(
      :post,
      "/requests/#{id}/deliveries",
      %{"kind" => "answer", "at" => "2026-05-22T10:00:00Z", "channel" => "email"},
      token
    )
    |> json_body(200)

    ref = Repo.get!(PrivacyRequest, id).reference

    executed =
      admin_request(:post, "/requests/#{id}/execute", %{"confirm_reference" => ref}, token)
      |> json_body(200)

    assert "answer" in executed["data"]["late"]
    close_tasks(token, executed["data"]["tasks"])
    close = fn -> admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token) end
    assert %{"error" => "answer_before_action"} = close.() |> json_body(409)

    overdue = admin_request(:get, "/requests", %{"overdue" => "true"}, token) |> json_body(200)
    assert [%{"id" => ^id, "late" => ["answer"]}] = overdue["data"]

    answer(token, id)
    assert %{"data" => %{"status" => "closed", "late" => []}} = close.() |> json_body(200)
  end

  describe "a cancellation or a withdrawal" do
    setup %{token: token} do
      received = DateTime.add(DateTime.utc_now(), -4 * 86_400) |> DateTime.truncate(:second)

      %{"id" => id, "reference" => code} =
        register(token, %{
          "kind" => "withdrawal",
          "contact_email" => "buyer@example.invalid",
          "received_at" => DateTime.to_iso8601(received)
        })
        |> json_body(201)
        |> Map.fetch!("data")

      send = fn kind, extra ->
        body = %{
          "kind" => kind,
          "at" => DateTime.to_iso8601(DateTime.utc_now()),
          "channel" => "email"
        }

        admin_request(:post, "/requests/#{id}/deliveries", Map.merge(body, extra), token)
      end

      close = fn -> admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token) end
      %{id: id, code: code, send: send, close: close}
    end

    test "is not closed by a late answer while its code was never acknowledged", ctx do
      answered = ctx.send.("answer", %{}) |> json_body(200)
      assert answered["data"]["late"] == ["acknowledgement"]
      assert answered["data"]["delays"] == ["answer"]
      assert %{"error" => "receipt_missing"} = ctx.close.() |> json_body(409)

      overdue =
        admin_request(:get, "/requests", %{"overdue" => "true"}, ctx.token) |> json_body(200)

      assert [%{"late" => ["acknowledgement"]}] = overdue["data"]
    end

    test "needs the code its acknowledgement carried", %{id: id, send: send} do
      for extra <- [%{}, %{"code" => "AAAA-AAAA-AAAA"}], kind <- ~w(receipt both) do
        assert %{"details" => %{"code" => [_]}} = send.(kind, extra) |> json_body(422)
      end

      assert %{receipt_sent_at: nil, answered_at: nil} = Repo.get!(PrivacyRequest, id)
    end

    test "is put in order late by one message that was both, and the delay stays after closure",
         ctx do
      sent = ctx.send.("both", %{"code" => " #{String.downcase(ctx.code)} "}) |> json_body(200)
      assert sent["data"]["late"] == []
      assert sent["data"]["delays"] == ["acknowledgement", "answer"]
      assert %{"data" => %{"status" => "closed"} = closed} = ctx.close.() |> json_body(200)
      assert closed["delays"] == ["acknowledgement", "answer"]

      saved = Repo.get!(PrivacyRequest, ctx.id)
      assert saved.receipt_sent_at == saved.answered_at
      assert {saved.receipt_channel, saved.answer_channel} == {"email", "email"}

      assert [%{"code" => code}] =
               Repo.all(
                 from(a in AdminAction, where: a.action == "privacy.delivery", select: a.details)
               )

      assert code == ctx.code
    end
  end

  test "the account's open request is found by its id, and nothing by a malformed one", %{
    token: token
  } do
    account = Fixtures.google_account()
    register(token, %{"account_id" => Fixtures.google_account().id}) |> json_body(201)

    id =
      register(token, %{"account_id" => account.id}) |> json_body(201) |> get_in(["data", "id"])

    find = fn account_id ->
      admin_request(
        :get,
        "/requests",
        %{"status" => "open", "kind" => "erasure", "account_id" => account_id},
        token
      )
      |> json_body(200)
      |> Map.fetch!("data")
      |> Enum.map(& &1["id"])
    end

    assert find.(account.id) == [id]
    assert find.("not-an-id") == []
  end

  test "a decision by address shows its elements and needs them chosen", %{token: token} do
    %{account: account} = Fixtures.populated()

    comment =
      Repo.insert!(%StabileoRepo.Schemas.Feedback{
        kind: "bug",
        message: "Sent signed out",
        contact_email: account.email
      })

    id =
      register(token, %{"account_id" => account.id}) |> json_body(201) |> get_in(["data", "id"])

    verify(token, id)
    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)
    ref = Repo.get!(PrivacyRequest, id).reference

    admin_request(:post, "/requests/#{id}/execute", %{"confirm_reference" => ref}, token)
    |> json_body(200)

    detail = admin_request(:get, "/requests/#{id}", %{}, token) |> json_body(200)

    assert [%{"id" => item, "kind" => "bug", "excerpt" => "Sent signed out"}] =
             detail["data"]["review_items"]["feedback_same_email"]

    assert item == comment.id

    decide = fn items ->
      admin_request(
        :post,
        "/requests/#{id}/review",
        %{
          "code" => "feedback_same_email",
          "decision" => "erase",
          "basis" => "same_person_confirmed",
          "confirm_reference" => ref,
          "items" => items
        },
        token
      )
    end

    assert %{"details" => %{"items" => _}} = decide.([]) |> json_body(422)
    assert %{"error" => "items_changed"} = decide.([Ecto.UUID.generate()]) |> json_body(409)
    assert Repo.get(StabileoRepo.Schemas.Feedback, comment.id)
    assert %{"data" => %{"status" => "executed"}} = decide.([item]) |> json_body(200)
    assert Repo.get(StabileoRepo.Schemas.Feedback, comment.id) == nil
  end

  test "more than a hundred requests are reached page by page", %{token: token} do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    rows =
      for n <- 1..130 do
        %{
          id: Ecto.UUID.generate(),
          reference: "PAGE-#{String.pad_leading(Integer.to_string(n), 4, "0")}-AAAA",
          kind: "access",
          channel: "email",
          status: "received",
          received_at: DateTime.add(now, -n * 60),
          review_reasons: [],
          results: %{},
          verification: %{},
          inserted_at: now,
          updated_at: now
        }
      end

    Repo.insert_all(PrivacyRequest, rows)

    first =
      admin_request(:get, "/requests", %{"limit" => "100", "offset" => "0"}, token)
      |> json_body(200)

    second =
      admin_request(:get, "/requests", %{"limit" => "100", "offset" => "100"}, token)
      |> json_body(200)

    assert first["meta"]["total"] == 130
    assert length(first["data"]) == 100
    assert length(second["data"]) == 30
    ids = Enum.map(first["data"] ++ second["data"], & &1["reference"])
    assert length(Enum.uniq(ids)) == 130
    assert List.last(ids) == "PAGE-0130-AAAA"
  end

  test "closing: a typed code, never a rejection of a restricted erasure, nothing after", %{
    token: token
  } do
    id =
      register(token, %{"kind" => "access", "contact_email" => "a@example.invalid"})
      |> json_body(201)
      |> get_in(["data", "id"])

    assert admin_request(:post, "/requests/#{id}/close", %{"code" => "whatever"}, token)
           |> json_body(422)
           |> get_in(["details", "code"]) == ["is invalid"]

    answer(token, id)

    closed =
      admin_request(
        :post,
        "/requests/#{id}/close",
        %{"code" => "unverified", "reason" => "No reply"},
        token
      )
      |> json_body(200)

    assert closed["data"]["status"] == "rejected"

    assert admin_request(:post, "/requests/#{id}/close", %{"code" => "done"}, token)
           |> json_body(409)
           |> Map.get("error") ==
             "request_closed"

    account = Fixtures.google_account()

    erasure =
      register(token, %{"account_id" => account.id}) |> json_body(201) |> get_in(["data", "id"])

    verify(token, erasure)
    admin_request(:post, "/requests/#{erasure}/restrict", %{}, token) |> json_body(200)
    answer(token, erasure)

    assert admin_request(:post, "/requests/#{erasure}/close", %{"code" => "unverified"}, token)
           |> json_body(409)
           |> Map.get("error") ==
             "invalid_transition"
  end

  test "404 for an unknown request or task, 401 without an admin token, product tokens refused",
       %{token: token} do
    assert admin_request(:get, "/requests/#{Ecto.UUID.generate()}", %{}, token)
           |> json_body(404)
           |> Map.get("error") == "not_found"

    assert admin_request(:get, "/requests/not-a-uuid", %{}, token) |> json_body(404)

    assert admin_request(:put, "/tasks/#{Ecto.UUID.generate()}", %{"status" => "done"}, token)
           |> json_body(404)

    assert admin_request(:get, "/requests") |> json_body(401) |> Map.get("error") ==
             "missing_token"

    user = Fixtures.google_account()

    assert admin_request(:get, "/requests", %{}, log_in(user))
           |> json_body(401)
           |> Map.get("error") == "invalid_token"
  end
end
