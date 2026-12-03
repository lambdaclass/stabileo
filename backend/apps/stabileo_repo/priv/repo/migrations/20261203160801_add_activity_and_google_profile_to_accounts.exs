defmodule StabileoRepo.Repo.Migrations.AddActivityAndGoogleProfileToAccounts do
  use Ecto.Migration

  def up do
    alter table(:accounts) do
      add(:given_name, :string)
      add(:family_name, :string)
      add(:picture_url, :string)
      add(:signup_ip, :string)
      add(:last_ip, :string)
      add(:last_active_at, :utc_datetime)
    end

    flush()

    execute("""
    UPDATE accounts SET signup_ip = first.ip_address
    FROM (
      SELECT DISTINCT ON (account_id) account_id, ip_address
      FROM consents
      WHERE kind = 'terms' AND ip_address IS NOT NULL
        AND ip_address !~ '^(127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|::1$|f[cd]|fe80:)'
      ORDER BY account_id, inserted_at, id
    ) AS first
    WHERE accounts.id = first.account_id
    """)

    execute("""
    UPDATE accounts
    SET last_active_at = latest.inserted_at,
        last_ip = CASE WHEN latest.ip_address ~ '^(127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|::1$|f[cd]|fe80:)'
                       THEN NULL ELSE latest.ip_address END
    FROM (
      SELECT DISTINCT ON (account_id) account_id, inserted_at, ip_address
      FROM sessions
      WHERE expires_at > inserted_at + interval '60 seconds'
      ORDER BY account_id, inserted_at DESC, id
    ) AS latest
    WHERE accounts.id = latest.account_id
    """)
  end

  def down do
    alter table(:accounts) do
      remove(:given_name)
      remove(:family_name)
      remove(:picture_url)
      remove(:signup_ip)
      remove(:last_ip)
      remove(:last_active_at)
    end
  end
end
