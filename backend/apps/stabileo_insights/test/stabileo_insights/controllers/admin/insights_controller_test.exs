defmodule StabileoInsights.Controllers.Admin.InsightsControllerTest do
  use StabileoInsights.ConnCase, async: false

  alias StabileoInsights.FeedbackInbox
  alias StabileoRepo.Schemas.Feedback

  setup do
    admin = Factory.insert(:admin)
    %{token: admin_log_in(admin)}
  end

  test "GET /summary answers the metrics for the window", %{token: token} do
    body = admin_request(:get, "/summary", %{"days" => "7"}, token) |> json_body(200)
    assert body["data"]["days"] == 7

    assert Enum.sort(Map.keys(body["data"])) ==
             ~w(accounts days feedback gate institution institutions projects segment since tutorials until usage visitors)

    assert body["data"]["accounts"]["total"] >= 1
    assert body["data"]["visitors"]["visits"] == 0
    assert body["data"]["gate"] == %{"asked" => 0, "passed" => 0}
  end

  test "422 for a window out of range or a bad institution", %{token: token} do
    for params <- [
          %{"days" => "5000"},
          %{"days" => "0"},
          %{"from" => "2026-11-10", "to" => "2026-11-01"},
          %{"from" => "2026-11-01", "to" => "soon"},
          %{
            "from" => Date.to_iso8601(Date.add(Date.utc_today(), 2)),
            "to" => Date.to_iso8601(Date.add(Date.utc_today(), 3))
          }
        ] do
      body = admin_request(:get, "/summary", params, token) |> json_body(422)

      assert body["details"]["period"] == [
               "must be days from 1 to 3650, from and to dates, or all"
             ]
    end

    body = admin_request(:get, "/summary", %{"institution" => "uba"}, token) |> json_body(422)
    assert body["details"]["institution"] == ["is not an institution id"]
  end

  test "a range of dates and all time", %{token: token} do
    range =
      admin_request(:get, "/summary", %{"from" => "2026-11-01", "to" => "2026-11-30"}, token)
      |> json_body(200)

    assert range["data"]["since"] == "2026-11-01T03:00:00Z"
    assert range["data"]["until"] == "2026-12-01T03:00:00Z"
    assert range["data"]["days"] == 30

    all = admin_request(:get, "/summary", %{"period" => "all"}, token) |> json_body(200)
    assert all["data"]["since"] == nil
  end

  test "without an admin token" do
    body = admin_request(:get, "/summary", %{}) |> json_body(401)
    assert body["error"] == "missing_token"
  end

  test "GET /feedback lists with the sender and PUT changes the status", %{token: token} do
    sender = Factory.insert(:account, name: "Sender")
    {:ok, fb} = FeedbackInbox.create(%{"kind" => "bug", "message" => "x"}, sender, %{})

    body = admin_request(:get, "/feedback", %{}, token) |> json_body(200)
    assert [row] = body["data"]

    assert Enum.sort(Map.keys(row)) ==
             ~w(account app_version contact_email id inserted_at kind message model_link page status updated_at user_agent)

    assert row["account"]["email"] == sender.email

    body =
      admin_request(:put, "/feedback/#{fb.id}", %{"status" => "read"}, token) |> json_body(200)

    assert body["data"]["status"] == "read"
    assert Repo.get!(Feedback, fb.id).status == "read"
  end

  test "GET /feedback ignores filters that are not strings instead of failing", %{token: token} do
    sender = Factory.insert(:account, name: "Sender")
    {:ok, fb} = FeedbackInbox.create(%{"kind" => "bug", "message" => "x"}, sender, %{})

    body =
      admin_request(:get, "/feedback?search[]=x&status[]=new&kind[a]=b", %{}, token)
      |> json_body(200)

    assert [%{"id" => id}] = body["data"]
    assert id == fb.id
  end

  test "PUT /feedback 404 and 422", %{token: token} do
    {:ok, fb} = FeedbackInbox.create(%{"kind" => "bug", "message" => "x"}, nil, %{})

    assert admin_request(:put, "/feedback/#{Ecto.UUID.generate()}", %{"status" => "read"}, token)
           |> json_body(404)
           |> Map.get("error") == "not_found"

    body =
      admin_request(:put, "/feedback/#{fb.id}", %{"status" => "lost"}, token) |> json_body(422)

    assert body["details"]["status"] == ["is invalid"]
  end

  test "401 without an admin token, and for a product token" do
    assert admin_request(:get, "/summary") |> json_body(401)
    user = Factory.insert(:account)
    assert admin_request(:get, "/feedback", %{}, log_in(user)) |> json_body(401)
  end
end
