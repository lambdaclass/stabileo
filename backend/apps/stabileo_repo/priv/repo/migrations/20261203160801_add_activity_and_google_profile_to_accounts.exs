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
      ORDER BY account_id, inserted_at, id
    ) AS first
    WHERE accounts.id = first.account_id
    """)

    execute("""
    UPDATE accounts SET last_active_at = latest.inserted_at, last_ip = latest.ip_address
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
