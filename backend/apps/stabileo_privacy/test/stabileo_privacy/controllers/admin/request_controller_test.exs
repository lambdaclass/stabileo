defmodule StabileoPrivacy.Controllers.Admin.RequestControllerTest do
  use StabileoPrivacy.ConnCase, async: false

  alias StabileoRepo.Schemas.{Account, AdminAction, PrivacyRequest}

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

  test "a mail request runs from registration to closure", %{token: token} do
    %{account: account} = Fixtures.populated()

    created =
      register(token, %{
        "received_at" => "2026-12-18T10:22:00Z",
        "contact_email" => account.email,
        "account_email" => " #{String.upcase(account.email)} "
      })
      |> json_body(201)

    data = created["data"]
    assert data["status"] == "received"
    assert data["received_at"] == "2026-12-18T10:22:00Z"
    assert data["due_at"] == "2026-12-29T02:59:59Z"
    assert data["match"] == %{"status" => "one", "account_id" => account.id}
    id = data["id"]

    impact = admin_request(:get, "/requests/#{id}/impact", %{}, token) |> json_body(200)
    assert impact["data"]["blockers"] == []
    assert Repo.get!(Account, account.id).is_active

    assert admin_request(:post, "/requests/#{id}/restrict", %{}, token)
           |> json_body(409)
           |> Map.get("error") == "not_verified"

    verified =
      admin_request(
        :post,
        "/requests/#{id}/verify",
        %{"method" => "registered_mailbox", "note" => "Replied from the account address"},
        token
      )
      |> json_body(200)

    assert verified["data"]["status"] == "verified"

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
      admin_request(:put, "/requests/#{id}", %{"status" => "closed", "reason" => "done"}, token)
      |> json_body(409)

    assert early["error"] == "tasks_pending"

    for task <- executed["data"]["tasks"] do
      admin_request(
        :put,
        "/tasks/#{task["id"]}",
        %{"status" => "done", "note" => "checked"},
        token
      )
      |> json_body(200)
    end

    closed = Repo.get!(PrivacyRequest, id)
    assert closed.status == "closed"
    assert closed.closed_at

    actions =
      Repo.all(from(a in AdminAction, where: a.target_id == ^id, select: a.action)) |> Enum.sort()

    assert "privacy.execute" in actions
    assert "privacy.register" in actions
    assert "privacy.verify" in actions

    for row <- Repo.all(from(a in AdminAction, where: a.target_type == "privacy_request")),
        do: refute(Jason.encode!(row.details) =~ "@")
  end

  test "an unknown address is registered without a match and nothing is revealed", %{token: token} do
    body =
      register(token, %{
        "account_email" => "nobody@example.invalid",
        "contact_email" => "nobody@example.invalid"
      })
      |> json_body(201)

    assert body["data"]["match"] == %{"status" => "none"}

    id = body["data"]["id"]

    assert admin_request(:get, "/requests/#{id}/impact", %{}, token)
           |> json_body(409)
           |> Map.get("error") == "no_account"
  end

  test "a second open erasure of the same account is a conflict", %{token: token} do
    account = Fixtures.google_account()
    register(token, %{"account_id" => account.id}) |> json_body(201)

    assert register(token, %{"account_id" => account.id}) |> json_body(409) |> Map.get("error") ==
             "erasure_already_open"
  end

  test "an admin cannot restrict an erasure of their own account", %{admin: admin, token: token} do
    id = register(token, %{"account_id" => admin.id}) |> json_body(201) |> get_in(["data", "id"])

    admin_request(
      :post,
      "/requests/#{id}/verify",
      %{"method" => "other", "note" => "test"},
      token
    )
    |> json_body(200)

    body = admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(422)
    assert body["error"] == "blocked"
    assert "self" in body["details"]["blockers"]
    assert "admin_account" in body["details"]["blockers"]
    assert Repo.get!(Account, admin.id).is_active
  end

  test "review needs a decision and a reason", %{token: token} do
    teacher = Fixtures.google_account()
    student = Fixtures.google_account()
    Fixtures.attempt(Fixtures.assignment(teacher), student)

    id =
      register(token, %{"account_id" => teacher.id}) |> json_body(201) |> get_in(["data", "id"])

    admin_request(
      :post,
      "/requests/#{id}/verify",
      %{"method" => "registered_mailbox", "note" => "ok"},
      token
    )
    |> json_body(200)

    admin_request(:post, "/requests/#{id}/restrict", %{}, token) |> json_body(200)
    ref = Repo.get!(PrivacyRequest, id).reference

    body =
      admin_request(:post, "/requests/#{id}/execute", %{"confirm_reference" => ref}, token)
      |> json_body(200)

    assert body["data"]["status"] == "needs_review"
    assert "third_party_attempts" in body["data"]["review_reasons"]

    assert admin_request(:post, "/requests/#{id}/review", %{"decision" => "erase"}, token)
           |> json_body(422)
           |> get_in(["details", "reason"]) == ["can't be blank"]

    assert admin_request(
             :post,
             "/requests/#{id}/review",
             %{"decision" => "keep", "reason" => "x"},
             token
           )
           |> json_body(422)
           |> get_in(["details", "decision"]) == ["is invalid"]

    done =
      admin_request(
        :post,
        "/requests/#{id}/review",
        %{"decision" => "pseudonymize", "reason" => "Grades kept by the course"},
        token
      )
      |> json_body(200)

    assert done["data"]["status"] == "executed"
    assert Enum.find(done["data"]["tasks"], &(&1["system"] == "review"))["status"] == "done"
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

  test "list filters by status and overdue, newest first", %{token: token} do
    old =
      register(token, %{
        "received_at" => "2026-01-05T10:00:00Z",
        "contact_email" => "o@example.invalid"
      })
      |> json_body(201)

    _new =
      register(token, %{"kind" => "access", "contact_email" => "n@example.invalid"})
      |> json_body(201)

    body = admin_request(:get, "/requests", %{"overdue" => "true"}, token) |> json_body(200)
    assert Enum.map(body["data"], & &1["id"]) == [old["data"]["id"]]
    assert hd(body["data"])["overdue"] == true

    body = admin_request(:get, "/requests", %{"kind" => "access"}, token) |> json_body(200)
    assert body["meta"]["total"] == 1
  end

  test "rejecting needs a reason; a closed request cannot be rejected", %{token: token} do
    id =
      register(token, %{"kind" => "access", "contact_email" => "a@example.invalid"})
      |> json_body(201)
      |> get_in(["data", "id"])

    assert admin_request(:put, "/requests/#{id}", %{"status" => "rejected"}, token)
           |> json_body(422)
           |> get_in(["details", "reason"]) == ["can't be blank"]

    admin_request(
      :put,
      "/requests/#{id}",
      %{"status" => "closed", "reason" => "Copy sent"},
      token
    )
    |> json_body(200)

    assert admin_request(
             :put,
             "/requests/#{id}",
             %{"status" => "rejected", "reason" => "x"},
             token
           )
           |> json_body(409)
           |> Map.get("error") == "invalid_transition"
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
