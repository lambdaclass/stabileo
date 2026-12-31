defmodule StabileoAuth.Controllers.Admin.UserControllerTest do
  use StabileoAuth.ConnCase, async: false

  alias StabileoRepo.Schemas.{Account, Session}

  import Ecto.Query

  @keys ~w(active_sessions annotation category company consents country email email_verified_at family_name given_name id inserted_at institution is_active is_admin job_title last_active_at last_ip last_place last_sign_in_at locale milestones name picture_url project_count sign_in_method signup_ip signup_place signup_source)

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin).access_token}
  end

  defp active(email, days_ago, ip \\ nil, signup_ip \\ nil) do
    at =
      days_ago &&
        DateTime.utc_now() |> DateTime.add(-days_ago * 86_400) |> DateTime.truncate(:second)

    Factory.insert(:account, email: email)
    |> Ecto.Changeset.change(last_active_at: at, last_ip: ip, signup_ip: signup_ip)
    |> Repo.update!()
  end

  defp emails(body), do: Enum.map(body["data"], & &1["email"])

  describe "GET /users activity" do
    setup do
      %{
        recent: active("act-recent@example.com", 1),
        month: active("act-month@example.com", 20),
        never: active("act-never@example.com", nil)
      }
    end

    test "active_within keeps the accounts active in the last N days", %{token: token} do
      week =
        admin_request(:get, "/users", %{"search" => "act-", "active_within" => "7"}, token)
        |> json_body(200)

      assert emails(week) == ["act-recent@example.com"]
      assert week["meta"]["total"] == 1

      month =
        admin_request(
          :get,
          "/users",
          %{
            "search" => "act-",
            "active_within" => "30",
            "sort_by" => "email",
            "sort_dir" => "asc"
          },
          token
        )
        |> json_body(200)

      assert emails(month) == ["act-month@example.com", "act-recent@example.com"]
    end

    test "inactive_for keeps the ones not seen in N days, never-seen included", %{token: token} do
      body =
        admin_request(
          :get,
          "/users",
          %{"search" => "act-", "inactive_for" => "7", "sort_by" => "email", "sort_dir" => "asc"},
          token
        )
        |> json_body(200)

      assert emails(body) == ["act-month@example.com", "act-never@example.com"]
    end

    test "a window that is not a positive number filters nothing", %{token: token} do
      for value <- ["0", "-3", "abc", "7days"] do
        body =
          admin_request(:get, "/users", %{"search" => "act-", "active_within" => value}, token)
          |> json_body(200)

        assert body["meta"]["total"] == 3, "active_within=#{value}"
      end
    end

    test "sorts by last activity, the never-seen last either way", %{token: token} do
      desc =
        admin_request(:get, "/users", %{"search" => "act-", "sort_by" => "last_active_at"}, token)
        |> json_body(200)

      assert emails(desc) == [
               "act-recent@example.com",
               "act-month@example.com",
               "act-never@example.com"
             ]

      asc =
        admin_request(
          :get,
          "/users",
          %{"search" => "act-", "sort_by" => "last_active_at", "sort_dir" => "asc"},
          token
        )
        |> json_body(200)

      assert emails(asc) == [
               "act-month@example.com",
               "act-recent@example.com",
               "act-never@example.com"
             ]
    end
  end

  describe "addresses and places" do
    setup :use_geo_stub

    test "each row carries its sign-up and last address with their places", %{token: token} do
      active("ip-row@example.com", 1, "198.51.100.4", "203.0.113.7")

      [row] =
        admin_request(:get, "/users", %{"search" => "ip-row"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert row["signup_ip"] == "203.0.113.7"

      assert row["signup_place"] == %{
               "country" => "AR",
               "region" => "Buenos Aires",
               "city" => "La Plata",
               "lat" => -34.92,
               "lon" => -57.95
             }

      assert row["last_ip"] == "198.51.100.4"
      assert row["last_place"]["country"] == "US"
    end

    test "an address the database does not place has no place", %{token: token} do
      active("ip-none@example.com", 1, "192.0.2.1", nil)

      [row] =
        admin_request(:get, "/users", %{"search" => "ip-none"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert row["last_ip"] == "192.0.2.1"
      assert row["last_place"] == nil
      assert row["signup_place"] == nil
    end
  end

  describe "GET /users/map" do
    setup :use_geo_stub

    setup do
      active("map-a@example.com", 1, "203.0.113.7", "198.51.100.4")
      active("map-b@example.com", 2, "203.0.113.8", "203.0.113.7")
      active("map-c@example.com", 40, "198.51.100.4", "198.51.100.4")
      active("map-d@example.com", 3, "192.0.2.1", nil)
      active("map-e@example.com", nil, nil, "203.0.113.7")
      :ok
    end

    test "counts the selected accounts by country and city from their last address", %{
      token: token
    } do
      data =
        admin_request(:get, "/users/map", %{"search" => "map-"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["basis"] == "last"
      assert data["geo"] == "ready"
      assert data["total"] == 5
      assert data["located"] == 4

      assert data["countries"] == [
               %{"country" => "AR", "count" => 3},
               %{"country" => "US", "count" => 1}
             ]

      assert data["cities"] == [
               %{
                 "country" => "AR",
                 "region" => "Buenos Aires",
                 "city" => "La Plata",
                 "lat" => -34.91,
                 "lon" => -57.95,
                 "count" => 3
               }
             ]
    end

    test "the sign-up basis places each account where it signed up", %{token: token} do
      data =
        admin_request(:get, "/users/map", %{"search" => "map-", "basis" => "signup"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["basis"] == "signup"
      assert data["located"] == 4

      assert Enum.sort_by(data["countries"], & &1["country"]) == [
               %{"country" => "AR", "count" => 2},
               %{"country" => "US", "count" => 2}
             ]
    end

    test "takes the list's filters: only the accounts active in the window", %{token: token} do
      data =
        admin_request(:get, "/users/map", %{"search" => "map-", "active_within" => "7"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["total"] == 3
      assert data["located"] == 2
      assert data["countries"] == [%{"country" => "AR", "count" => 2}]
    end

    test "without an admin token", %{} do
      body = admin_request(:get, "/users/map") |> json_body(401)
      assert body["error"] == "missing_token"
    end

    test "with a product token" do
      user = Factory.insert(:account, email: "map-product@example.com")
      body = admin_request(:get, "/users/map", %{}, log_in(user).access_token) |> json_body(401)
      assert body["error"] == "invalid_token"
    end
  end

  defp use_geo_stub(context), do: StabileoAuth.GeoStub.use_in(context)

  describe "GET /users" do
    test "lists with meta and the admin shape", %{token: token} do
      user = Factory.insert(:account, name: "Listed User", email: "listed-user@example.com")
      log_in(user)

      body = admin_request(:get, "/users", %{"search" => "listed-user"}, token) |> json_body(200)

      assert body["meta"] == %{"total" => 1, "limit" => 50, "offset" => 0}
      assert [row] = body["data"]
      assert Enum.sort(Map.keys(row)) == @keys
      assert row["id"] == user.id
      assert row["active_sessions"] == 1
      assert row["is_active"] == true
      assert row["is_admin"] == false
      assert is_binary(row["last_sign_in_at"])

      assert row["last_active_at"] ==
               DateTime.to_iso8601(Repo.get!(Account, user.id).last_active_at)

      assert row["project_count"] == 0
      assert row["consents"]["terms"] == nil
      assert row["consents"]["terms_current"] == false
    end

    test "carries each account's category under the definition sent, and filters by it", %{
      token: token
    } do
      back = Factory.insert(:account, email: "cat-back@example.com")
      Factory.insert(:account, email: "cat-fresh@example.com")
      {:ok, _} = StabileoAuth.Consents.record(back, "usage_analytics", true)
      today = DateTime.utc_now() |> DateTime.add(-3 * 3600) |> DateTime.to_date()

      Repo.insert!(%StabileoRepo.Schemas.AccountActiveDay{account_id: back.id, day: today})

      params = %{"search" => "cat-", "min_days" => "1", "window" => "7"}

      body =
        admin_request(:get, "/users", Map.put(params, "category", "active"), token)
        |> json_body(200)

      assert [%{"email" => "cat-back@example.com", "category" => "active"}] = body["data"]

      body =
        admin_request(:get, "/users", Map.put(params, "min_days", "2"), token) |> json_body(200)

      assert %{"cat-back@example.com" => "new", "cat-fresh@example.com" => "untracked"} =
               Map.new(body["data"], &{&1["email"], &1["category"]})

      assert %{"data" => %{"category" => "active"}} =
               admin_request(
                 :get,
                 "/users/#{back.id}",
                 %{"min_days" => "1", "window" => "7"},
                 token
               )
               |> json_body(200)
    end

    test "carries where each account came from and its milestones, and filters by channel", %{
      token: token
    } do
      from_ad = Factory.insert(:account, email: "src-ad@example.com")
      Factory.insert(:account, email: "src-none@example.com")

      Repo.insert!(%StabileoRepo.Schemas.SignupSource{
        account_id: from_ad.id,
        channel: "meta",
        paid: true,
        utm_campaign: "c1",
        utm_content: "a1",
        trigger: "gate.save"
      })

      Repo.insert!(%StabileoRepo.Schemas.AccountMilestone{
        account_id: from_ad.id,
        kind: "first_save",
        occurred_at: ~U[2026-11-02 12:00:00Z]
      })

      body =
        admin_request(:get, "/users", %{"search" => "src-", "channel" => "meta"}, token)
        |> json_body(200)

      assert [row] = body["data"]
      assert row["id"] == from_ad.id

      assert %{
               "channel" => "meta",
               "paid" => true,
               "utm_campaign" => "c1",
               "utm_content" => "a1",
               "trigger" => "gate.save"
             } = row["signup_source"]

      assert row["milestones"] == %{"first_save" => "2026-11-02T12:00:00Z"}

      body =
        admin_request(:get, "/users", %{"search" => "src-", "channel" => "unknown"}, token)
        |> json_body(200)

      assert [%{"email" => "src-none@example.com", "signup_source" => nil, "milestones" => %{}}] =
               body["data"]
    end

    test "filters, sorts and pages", %{token: token} do
      for {name, active} <- [{"Pa", true}, {"Pb", false}, {"Pc", true}] do
        Factory.insert(:account, name: name, email: "page-#{name}@example.com", is_active: active)
      end

      body =
        admin_request(
          :get,
          "/users",
          %{
            "search" => "page-",
            "status" => "active",
            "sort_by" => "name",
            "sort_dir" => "desc",
            "limit" => "1",
            "offset" => "1"
          },
          token
        )
        |> json_body(200)

      assert body["meta"] == %{"total" => 2, "limit" => 1, "offset" => 1}
      assert Enum.map(body["data"], & &1["name"]) == ["Pa"]
    end

    test "401 with a product token", %{admin: admin} do
      assert admin_request(:get, "/users", %{}, log_in(admin).access_token) |> json_body(401)
    end

    test "401 without a token" do
      assert admin_request(:get, "/users") |> json_body(401)
    end
  end

  describe "GET /users/:id" do
    test "answers one account", %{token: token} do
      user = Factory.insert(:account)
      body = admin_request(:get, "/users/#{user.id}", %{}, token) |> json_body(200)
      assert body["data"]["email"] == user.email
    end

    test "404 for an unknown or malformed id", %{token: token} do
      for id <- [Ecto.UUID.generate(), "not-a-uuid"] do
        body = admin_request(:get, "/users/#{id}", %{}, token) |> json_body(404)
        assert body["error"] == "not_found"
      end
    end
  end

  describe "account actions" do
    test "disable deactivates, revokes sessions, and blocks product login", %{token: token} do
      user = Factory.insert(:account)
      product = log_in(user)

      body = admin_request(:post, "/users/#{user.id}/disable", %{}, token) |> json_body(200)
      assert body["data"]["is_active"] == false
      assert body["data"]["active_sessions"] == 0

      refute Repo.get!(Account, user.id).is_active

      assert request(:post, "/refresh", %{"refresh_token" => product.refresh_token})
             |> json_body(401)

      assert {:error, :account_disabled} = google_sign_in(user)
    end

    test "422 cannot_disable_self", %{admin: admin, token: token} do
      body = admin_request(:post, "/users/#{admin.id}/disable", %{}, token) |> json_body(422)
      assert body["error"] == "cannot_disable_self"
      assert Repo.get!(Account, admin.id).is_active
    end

    test "enable reactivates and product login works again", %{token: token} do
      user = Factory.insert(:account, is_active: false)

      body = admin_request(:post, "/users/#{user.id}/enable", %{}, token) |> json_body(200)
      assert body["data"]["is_active"] == true

      assert {:ok, _code} = google_sign_in(user)
    end

    test "enable is refused while an erasure of the account is open", %{token: token} do
      user = Factory.insert(:account, is_active: false)

      %StabileoRepo.Schemas.PrivacyRequest{}
      |> StabileoRepo.Schemas.PrivacyRequest.create_changeset(%{
        reference: "RSTR-RSTR-RSTR",
        kind: "erasure",
        channel: "email",
        received_at: DateTime.utc_now()
      })
      |> Ecto.Changeset.change(account_id: user.id, status: "restricted")
      |> Repo.insert!()

      body = admin_request(:post, "/users/#{user.id}/enable", %{}, token) |> json_body(409)
      assert body["error"] == "erasure_in_progress"
      refute Repo.get!(StabileoRepo.Schemas.Account, user.id).is_active
    end

    test "force-logout revokes every session and reports how many", %{token: token} do
      user = Factory.insert(:account)
      %{access_token: access} = log_in(user)
      log_in(user)

      body = admin_request(:post, "/users/#{user.id}/force-logout", %{}, token) |> json_body(200)
      assert body["revoked"] == 2
      assert body["data"]["is_active"] == true
      assert body["data"]["active_sessions"] == 0

      assert Repo.aggregate(
               from(s in Session, where: s.account_id == ^user.id and is_nil(s.revoked_at)),
               :count
             ) == 0

      assert request(:get, "/me", %{}, access) |> json_body(401)
    end

    test "force-logout of another admin ends their admin access token", %{token: token} do
      other = Factory.insert(:admin, %{email: "admin2@example.com", name: "Admin 2"})
      other_token = admin_log_in(other).access_token

      admin_request(:post, "/users/#{other.id}/force-logout", %{}, token) |> json_body(200)

      assert admin_request(:get, "/users", %{}, other_token) |> json_body(401)
      assert admin_request(:get, "/users", %{}, token) |> json_body(200)
    end

    test "404 for an unknown id", %{token: token} do
      for action <- ~w(disable enable force-logout) do
        assert admin_request(:post, "/users/#{Ecto.UUID.generate()}/#{action}", %{}, token)
               |> json_body(404)
      end
    end
  end

  defp google_sign_in(user) do
    {:ok, _} = StabileoRepo.Features.set_user_login_enabled(true)
    user |> Ecto.Changeset.change(google_subject: "g-#{user.id}") |> Repo.update!()

    StabileoAuth.UserOAuth.sign_in(
      %{"email" => user.email, "email_verified" => true, "sub" => "g-#{user.id}", "name" => "G"},
      StabileoAuth.UserOAuth.challenge("a-browser-attempt-secret-0123456789abcdef")
    )
  end
end
