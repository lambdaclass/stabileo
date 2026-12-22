defmodule StabileoPrivacy.Controllers.ErasureControllerTest do
  use StabileoPrivacy.ConnCase, async: false

  alias StabileoAuth.UserOAuth
  alias StabileoRepo.Schemas.{Account, PrivacyRequest, Project}

  @verifier "erasure-test-verifier-0123456789abcdef-x"

  defp reauth_code(account, opts \\ []) do
    user = %{
      "sub" => Keyword.get(opts, :sub, account.google_subject),
      "email" => account.email,
      "email_verified" => true
    }

    {:ok, code} =
      UserOAuth.reauth(
        user,
        UserOAuth.challenge(Keyword.get(opts, :verifier, @verifier)),
        "erasure"
      )

    code
  end

  setup do
    %{account: account} = Fixtures.populated()
    %{account: account, token: log_in(account)}
  end

  test "GET /erasure/impact answers the counts and writes nothing", %{
    account: account,
    token: token
  } do
    body = request(:get, "/erasure/impact", %{}, token) |> json_body(200)
    keys = Map.new(body["data"]["categories"], &{&1["key"], &1["count"]})
    assert keys["projects_active"] == 1
    assert body["data"]["blockers"] == []
    assert Repo.get(Account, account.id).is_active
  end

  test "401 without a session" do
    assert request(:get, "/erasure/impact") |> json_body(401) |> Map.get("error") ==
             "missing_token"

    assert request(:post, "/erasure", %{"confirm" => true}) |> json_body(401) |> Map.get("error") ==
             "missing_token"
  end

  test "POST /erasure with a fresh re-authentication erases and answers the receipt", %{
    account: account,
    token: token
  } do
    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => reauth_code(account), "verifier" => @verifier, "confirm" => true},
        token
      )
      |> json_body(200)

    data = body["data"]
    assert data["status"] == "executed"
    assert data["kind"] == "erasure"
    assert data["reference"] =~ ~r/\A[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\z/
    assert data["results"]["profile"]["action"] == "deleted"
    assert Enum.sort(data["pending"]) == ["backups", "mailbox", "server_logs"]
    refute Map.has_key?(data, "contact_email")
    assert Repo.get(Account, account.id) == nil
    assert Repo.aggregate(from(p in Project, where: p.account_id == ^account.id), :count) == 0

    stored = Repo.get_by!(PrivacyRequest, reference: data["reference"])
    assert stored.channel == "profile"
    assert stored.verification_method == "google_reauth"
  end

  test "403 for a code of another account, another sub, a wrong verifier or none", %{
    account: account,
    token: token
  } do
    other = Fixtures.google_account()

    cases = [
      %{"reauth_code" => reauth_code(other), "verifier" => @verifier},
      %{
        "reauth_code" =>
          reauth_code(account, verifier: "another-browser-verifier-0123456789abcd"),
        "verifier" => @verifier
      },
      %{"reauth_code" => "not-a-code", "verifier" => @verifier},
      %{"verifier" => @verifier}
    ]

    for params <- cases do
      body = request(:post, "/erasure", Map.put(params, "confirm", true), token) |> json_body(403)
      assert body["error"] == "reauth_required"
    end

    assert Repo.get!(Account, account.id).is_active
    assert Repo.aggregate(PrivacyRequest, :count) == 0
  end

  test "a sign-in code cannot stand in for a re-authentication", %{account: account, token: token} do
    {:ok, _} = StabileoRepo.Features.set_user_login_enabled(true)

    user = %{
      "sub" => account.google_subject,
      "email" => account.email,
      "email_verified" => true,
      "name" => "x"
    }

    {:ok, sign_in_code} = UserOAuth.sign_in(user, UserOAuth.challenge(@verifier))

    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => sign_in_code, "verifier" => @verifier, "confirm" => true},
        token
      )
      |> json_body(403)

    assert body["error"] == "reauth_required"
  end

  test "422 without an explicit confirmation", %{account: account, token: token} do
    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => reauth_code(account), "verifier" => @verifier, "confirm" => "yes"},
        token
      )
      |> json_body(422)

    assert body["error"] == "validation_error"
    assert body["details"]["confirm"] == ["must be confirmed"]
    assert Repo.get!(Account, account.id).is_active
  end

  test "an admin account is refused with the blockers and stays as it was" do
    admin =
      StabileoRepo.Factory.insert(:admin)
      |> Ecto.Changeset.change(google_subject: "sub-admin")
      |> Repo.update!()

    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => reauth_code(admin), "verifier" => @verifier, "confirm" => true},
        log_in(admin)
      )
      |> json_body(422)

    assert body["error"] == "blocked"
    assert "admin_account" in body["details"]["blockers"]
    assert Repo.get!(Account, admin.id).is_active
  end

  test "an account without new terms accepted can still ask", %{account: account, token: token} do
    Repo.delete_all(
      from(c in StabileoRepo.Schemas.Consent,
        where: c.account_id == ^account.id and c.kind == "terms"
      )
    )

    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => reauth_code(account), "verifier" => @verifier, "confirm" => true},
        token
      )
      |> json_body(200)

    assert body["data"]["status"] == "executed"
  end

  test "a mail request already registered for the account is verified by the re-authentication and carried out",
       %{account: account, token: token} do
    {:ok, registered} =
      StabileoPrivacy.Requests.register(%{
        "kind" => "erasure",
        "account_id" => account.id,
        "contact_email" => account.email
      })

    assert registered.status == "received"

    body =
      request(
        :post,
        "/erasure",
        %{"reauth_code" => reauth_code(account), "verifier" => @verifier, "confirm" => true},
        token
      )
      |> json_body(200)

    assert body["data"]["reference"] == registered.reference
    assert body["data"]["status"] == "executed"
    assert Repo.get!(PrivacyRequest, registered.id).verification_method == "google_reauth"
  end
end
