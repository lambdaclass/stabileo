defmodule StabileoPrivacy.Controllers.PublicRequestControllerTest do
  use StabileoPrivacy.ConnCase, async: false

  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  test "a cancellation is stored and acknowledged with a reference, without revealing an account" do
    account = Fixtures.google_account()

    known =
      request(:post, "/requests", %{"kind" => "cancellation", "email" => account.email})
      |> json_body(201)

    unknown =
      request(:post, "/requests", %{"kind" => "cancellation", "email" => "nobody@example.invalid"})
      |> json_body(201)

    assert Map.keys(known["data"]) == Map.keys(unknown["data"])
    assert Enum.sort(Map.keys(known["data"])) == ["kind", "received_at", "reference"]

    stored = Repo.get_by!(PrivacyRequest, reference: known["data"]["reference"])
    assert stored.channel == "form"
    assert stored.status == "received"
    assert stored.account_id == nil
    assert stored.contact_email == account.email
    assert DateTime.diff(stored.due_at, stored.received_at) == 72 * 3600
    assert Repo.get!(Account, account.id).is_active
  end

  test "a withdrawal keeps the note, name and contract the person wrote" do
    body =
      request(:post, "/requests", %{
        "kind" => "withdrawal",
        "email" => "w@example.invalid",
        "name" => "Ada",
        "contract" => "Stabileo+",
        "details" => "Contratado ayer"
      })
      |> json_body(201)

    stored = Repo.get_by!(PrivacyRequest, reference: body["data"]["reference"])
    assert stored.kind == "withdrawal"
    assert stored.notes =~ "name: Ada"
    assert stored.notes =~ "contract: Stabileo+"
  end

  test "422 for an unknown kind or a missing address" do
    body =
      request(:post, "/requests", %{"kind" => "delete_everything", "email" => "x@example.invalid"})
      |> json_body(422)

    assert body["details"]["kind"] == ["is invalid"]

    body =
      request(:post, "/requests", %{"kind" => "cancellation", "email" => "not an address"})
      |> json_body(422)

    assert body["details"]["contact_email"] == ["must be an email address"]

    body = request(:post, "/requests", %{"kind" => "cancellation"}) |> json_body(422)
    assert body["details"]["email"] == ["can't be blank"]
    assert Repo.aggregate(PrivacyRequest, :count) == 0
  end

  test "429 after five requests a minute from one address; another address is unaffected" do
    Application.put_env(:stabileo_utils, :rate_limit, true)
    on_exit(fn -> Application.put_env(:stabileo_utils, :rate_limit, false) end)

    for _ <- 1..5,
        do:
          request(:post, "/requests", %{"kind" => "cancellation", "email" => "r@example.invalid"})
          |> json_body(201)

    assert request(:post, "/requests", %{"kind" => "cancellation", "email" => "r@example.invalid"})
           |> json_body(429)

    assert request(
             :post,
             "/requests",
             %{"kind" => "cancellation", "email" => "r@example.invalid"},
             nil,
             {10, 0, 0, 9}
           )
           |> json_body(201)
  end
end
