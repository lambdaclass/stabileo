defmodule StabileoAuth.ActivityTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAuth.{Accounts, Geo, Sessions}
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.Account

  describe "touch_activity/2" do
    test "marks the account active now from the given address" do
      account = Factory.insert(:account)

      assert :ok = Accounts.touch_activity(account.id, "203.0.113.7")

      saved = Repo.get!(Account, account.id)
      assert saved.last_ip == "203.0.113.7"
      assert DateTime.diff(DateTime.utc_now(), saved.last_active_at) in 0..5
    end

    test "without an address keeps the last one" do
      account = Factory.insert(:account)
      :ok = Accounts.touch_activity(account.id, "203.0.113.7")

      assert :ok = Accounts.touch_activity(account.id, nil)

      assert Repo.get!(Account, account.id).last_ip == "203.0.113.7"
    end

    test "an unknown account" do
      assert {:error, :not_found} = Accounts.touch_activity(Ecto.UUID.generate(), "203.0.113.7")
    end
  end

  describe "sessions handed out" do
    test "a sign-in and each refresh mark the account active from the session's address" do
      account = Factory.insert(:account)

      {:ok, payload} = StabileoAuth.sign_in(account, %{ip_address: "203.0.113.7"}, "app")
      assert Repo.get!(Account, account.id).last_ip == "203.0.113.7"

      {:ok, _} = StabileoAuth.refresh(payload.refresh_token, %{ip_address: "198.51.100.4"}, "app")
      assert Repo.get!(Account, account.id).last_ip == "198.51.100.4"
    end

    test "a session opened without handing out tokens is no activity" do
      account = Factory.insert(:account)

      {:ok, _session} = Sessions.create_session(account, %{ip_address: "203.0.113.7"})

      saved = Repo.get!(Account, account.id)
      assert saved.last_active_at == nil
      assert saved.last_ip == nil
    end
  end

  describe "Geo" do
    test "without a database every address is unplaced" do
      assert Geo.status() == :off
      assert Geo.lookup("8.8.8.8") == nil
      assert Geo.lookup(nil) == nil
      assert Geo.lookup_many(["8.8.8.8", nil, "8.8.8.8"]) == %{"8.8.8.8" => nil}
    end

    test "the DB-IP edition is named after its month" do
      assert StabileoAuth.Geo.DbIp.url("dbip-city-lite", ~D[2026-01-31]) ==
               "https://download.db-ip.com/free/dbip-city-lite-2026-01.mmdb.gz"
    end

    test "a configured database starts one loader, none otherwise" do
      Application.put_env(:stabileo_auth, :geoip, "dbip-country-lite")
      on_exit(fn -> Application.delete_env(:stabileo_auth, :geoip) end)
      assert [%{id: {:locus_database, :stabileo_geoip}}] = Geo.child_specs()

      Application.delete_env(:stabileo_auth, :geoip)
      assert Geo.child_specs() == []
    end
  end
end
