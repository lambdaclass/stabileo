defmodule StabileoRepo.Migrations.AccountActivityBackfillTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{Account, Consent, Session}

  @version 20_261_203_160_801
  @file_path Path.expand(
               "../../../priv/repo/migrations/20261203160801_add_activity_and_google_profile_to_accounts.exs",
               __DIR__
             )

  @module StabileoRepo.Repo.Migrations.AddActivityAndGoogleProfileToAccounts

  defp migration do
    unless Code.ensure_loaded?(@module), do: Code.require_file(@file_path)
    @module
  end

  defp at(seconds_ago),
    do: DateTime.utc_now() |> DateTime.add(-seconds_ago) |> DateTime.truncate(:second)

  test "takes the sign-up address from the first terms consent and the last activity from the newest lasting session" do
    account = Factory.insert(:account)
    quiet = Factory.insert(:account)

    for {ip, ago} <- [{"203.0.113.7", 900}, {"198.51.100.4", 600}] do
      Repo.insert!(%Consent{
        account_id: account.id,
        kind: "terms",
        version: "v1",
        granted: true,
        ip_address: ip,
        inserted_at: %{at(ago) | microsecond: {0, 6}}
      })
    end

    newest = at(300)

    for {ip, ago, ttl} <- [
          {"192.0.2.1", 800, 3600},
          {"192.0.2.2", 300, 3600},
          {"192.0.2.3", 100, 60}
        ] do
      Repo.insert!(%Session{
        account_id: account.id,
        ip_address: ip,
        inserted_at: at(ago),
        expires_at: DateTime.add(at(ago), ttl)
      })
    end

    module = migration()

    Ecto.Migrator.run(Repo, [{@version, module}], :down,
      all: true,
      log: false,
      migration_lock: false
    )

    Ecto.Migrator.run(Repo, [{@version, module}], :up,
      all: true,
      log: false,
      migration_lock: false
    )

    saved = Repo.get!(Account, account.id)
    assert saved.signup_ip == "203.0.113.7"
    assert saved.last_ip == "192.0.2.2"
    assert saved.last_active_at == newest

    untouched = Repo.get!(Account, quiet.id)
    assert untouched.signup_ip == nil
    assert untouched.last_active_at == nil
  end

  test "a loopback or private address is no client's: the sign-up one is skipped, the last one left empty" do
    behind_proxy = Factory.insert(:account)
    mixed = Factory.insert(:account)

    for {account, ip, ago} <- [
          {behind_proxy, "127.0.0.1", 900},
          {mixed, "10.0.0.4", 900},
          {mixed, "203.0.113.9", 600}
        ] do
      Repo.insert!(%Consent{
        account_id: account.id,
        kind: "terms",
        version: "v1",
        granted: true,
        ip_address: ip,
        inserted_at: %{at(ago) | microsecond: {0, 6}}
      })
    end

    seen = at(300)

    Repo.insert!(%Session{
      account_id: behind_proxy.id,
      ip_address: "::1",
      inserted_at: seen,
      expires_at: at(-3600)
    })

    module = migration()

    Ecto.Migrator.run(Repo, [{@version, module}], :down,
      all: true,
      log: false,
      migration_lock: false
    )

    Ecto.Migrator.run(Repo, [{@version, module}], :up,
      all: true,
      log: false,
      migration_lock: false
    )

    proxied = Repo.get!(Account, behind_proxy.id)
    assert proxied.signup_ip == nil
    assert proxied.last_ip == nil
    assert proxied.last_active_at == seen
    assert Repo.get!(Account, mixed.id).signup_ip == "203.0.113.9"
  end
end
