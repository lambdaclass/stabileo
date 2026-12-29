defmodule StabileoWeb.CommunityControllerTest do
  use StabileoWeb.ConnCase, async: false

  alias StabileoRepo.Factory
  alias StabileoRepo.Repo

  setup do
    Application.put_env(:stabileo_auth, :geo, StabileoAuth.GeoStub)
    on_exit(fn -> Application.delete_env(:stabileo_auth, :geo) end)
    :ok
  end

  test "GET /api/v1/community answers without a session, with aggregates only", %{conn: conn} do
    for email <- ~w(web-a@example.com web-b@example.com web-c@example.com) do
      Factory.insert(:account, email: email)
      |> Ecto.Changeset.change(signup_ip: "203.0.113.7")
      |> Repo.update!()
    end

    Factory.insert(:account, email: "web-d@example.com")
    |> Ecto.Changeset.change(signup_ip: "198.51.100.4")
    |> Repo.update!()

    conn = get(conn, "/api/v1/community")
    body = json_response(conn, 200)

    assert get_resp_header(conn, "cache-control") == ["public, max-age=300"]

    assert Map.keys(body["data"]) |> Enum.sort() ==
             ~w(accounts cities countries geo growth located updated_at)

    assert body["data"]["accounts"] == 4
    assert body["data"]["located"] == 4
    assert body["data"]["geo"] == "ready"
    assert List.last(body["data"]["growth"])["total"] == 4

    assert body["data"]["countries"] == [
             %{"country" => "AR", "count" => 3},
             %{"country" => "US", "count" => 1}
           ]

    assert body["data"]["cities"] == [
             %{
               "country" => "AR",
               "city" => "La Plata",
               "lat" => -34.91,
               "lon" => -57.95,
               "count" => 3
             }
           ]

    refute inspect(body) =~ "203.0.113.7"
    refute inspect(body) =~ "@example.com"
  end
end
