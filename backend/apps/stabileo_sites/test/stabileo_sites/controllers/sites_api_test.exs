defmodule StabileoSites.SitesApiTest do
  use StabileoSites.ConnCase, async: true

  setup do
    boss = Factory.insert(:account, name: "Lucía Paz")
    scope = open_site(boss)
    %{boss: boss, token: log_in(boss), scope: scope, id: scope.site.id}
  end

  test "every route asks who is there, and hides the site from whoever is not in it", %{id: id} do
    stranger = log_in(Factory.insert(:account))
    x = Ecto.UUID.generate()

    for {method, path} <- [
          {:get, "/#{id}"},
          {:put, "/#{id}"},
          {:delete, "/#{id}"},
          {:get, "/#{id}/events"},
          {:get, "/#{id}/parties"},
          {:post, "/#{id}/parties"},
          {:put, "/#{id}/parties/#{x}"},
          {:delete, "/#{id}/parties/#{x}"},
          {:get, "/#{id}/members"},
          {:put, "/#{id}/members/#{x}"},
          {:delete, "/#{id}/members/#{x}"},
          {:get, "/#{id}/invitations"},
          {:post, "/#{id}/invitations"},
          {:delete, "/#{id}/invitations/#{x}"}
        ] do
      assert json_body(request(method, path), 401)["error"] == "missing_token"

      assert {path, json_body(request(method, path, %{}, stranger), 404)["error"]} ==
               {path, "not_found"}
    end

    assert json_body(request(:get, "/"), 401)["error"] == "missing_token"
    assert json_body(request(:post, "/invitations/accept"), 401)["error"] == "missing_token"
  end

  test "opening, listing, changing and closing a site", %{token: token} do
    body = %{
      "name" => "Torre Sur",
      "country" => "UY",
      "party" => %{"name" => "Estudio Paz", "role" => "designer"}
    }

    site = json_body(request(:post, "/", body, token), 201)["data"]

    assert Map.keys(site) |> Enum.sort() ==
             ~w(access address can_close can_manage can_write country id inserted_at member_id name party project_id revision updated_at)

    assert {site["access"], site["party"]["role"], site["can_manage"]} ==
             {"manager", "designer", true}

    list = json_body(request(:get, "/?search=sur", %{}, token), 200)
    assert [%{"name" => "Torre Sur"}] = list["data"]
    assert list["meta"] == %{"total" => 1, "limit" => 50, "offset" => 0, "max_sites" => 50}

    changed = request(:put, "/#{site["id"]}", %{"revision" => 1, "name" => "Torre Este"}, token)
    assert %{"name" => "Torre Este", "revision" => 2} = json_body(changed, 200)["data"]
    stale = request(:put, "/#{site["id"]}", %{"revision" => 1, "name" => "Otra"}, token)
    assert json_body(stale, 409)["error"] == "site_conflict"

    assert json_body(request(:delete, "/#{site["id"]}", %{}, token), 200)["data"]["id"] ==
             site["id"]

    assert json_body(request(:get, "/#{site["id"]}", %{}, token), 404)["error"] == "not_found"

    bad = json_body(request(:post, "/", %{body | "name" => ""}, token), 422)
    assert %{"error" => "validation_error", "details" => %{"name" => ["can't be blank"]}} = bad
  end

  test "inviting someone, who joins with the link and sees no address but their own", %{
    id: id,
    token: token,
    boss: boss
  } do
    ana = Factory.insert(:account, name: "Ana")

    party =
      json_body(
        request(:post, "/#{id}/parties", %{"name" => "Obras SA", "role" => "builder"}, token),
        201
      )["data"]

    assert party == %{"id" => party["id"], "name" => "Obras SA", "role" => "builder"}

    invited =
      json_body(
        request(
          :post,
          "/#{id}/invitations",
          %{"email" => ana.email, "party_id" => party["id"], "access" => "writer"},
          token
        ),
        201
      )["data"]

    assert Map.keys(invited) |> Enum.sort() ==
             ~w(access email_hint expires_at id inserted_at party token)

    [pending] = json_body(request(:get, "/#{id}/invitations", %{}, token), 200)["data"]
    refute Map.has_key?(pending, "token")

    hers = log_in(ana)

    joined =
      json_body(request(:post, "/invitations/accept", %{"token" => invited["token"]}, hers), 200)[
        "data"
      ]

    assert {joined["id"], joined["access"], joined["can_manage"]} == {id, "writer", false}

    seen = json_body(request(:get, "/#{id}/members", %{}, hers), 200)["data"]

    assert Enum.map(seen, &{&1["name"], &1["email"]}) |> Enum.sort() == [
             {"Ana", ana.email},
             {"Lucía Paz", nil}
           ]

    all = json_body(request(:get, "/#{id}/members", %{}, token), 200)["data"]
    assert Enum.map(all, & &1["email"]) |> Enum.sort() == Enum.sort([ana.email, boss.email])

    denied = request(:post, "/#{id}/parties", %{"name" => "X", "role" => "owner"}, hers)
    assert json_body(denied, 403)["error"] == "forbidden"

    [last | _] = json_body(request(:get, "/#{id}/events", %{}, token), 200)["data"]

    assert {last["action"], last["by"], last["party"]["name"]} ==
             {"member_joined", "Ana", "Obras SA"}
  end

  test "what goes wrong with a link has its own answer", %{id: id, token: token, scope: scope} do
    ana = Factory.insert(:account)
    body = %{"email" => ana.email, "party_id" => scope.party.id, "access" => "reader"}
    invited = json_body(request(:post, "/#{id}/invitations", body, token), 201)["data"]

    other =
      request(
        :post,
        "/invitations/accept",
        %{"token" => invited["token"]},
        log_in(Factory.insert(:account))
      )

    assert json_body(other, 403)["error"] == "invitation_for_another_address"

    StabileoRepo.Schemas.SiteInvitation
    |> Repo.get!(invited["id"])
    |> Ecto.Changeset.change(expires_at: ~U[2026-01-01 00:00:00Z])
    |> Repo.update!()

    late = request(:post, "/invitations/accept", %{"token" => invited["token"]}, log_in(ana))
    assert json_body(late, 410)["error"] == "invitation_expired"

    [member] = json_body(request(:get, "/#{id}/members", %{}, token), 200)["data"]
    gone = request(:delete, "/#{id}/members/#{member["id"]}", %{}, token)
    assert json_body(gone, 409)["error"] == "opener_stays"
  end

  test "with the service off every route says so", %{id: id, token: token} do
    {:ok, _} = StabileoRepo.Features.set_sites_enabled(false)

    for path <- ["/", "/#{id}", "/#{id}/parties", "/#{id}/members"],
        do: assert(json_body(request(:get, path, %{}, token), 403)["error"] == "sites_disabled")
  end
end
