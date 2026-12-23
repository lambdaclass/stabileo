defmodule StabileoRepo.Repo.Migrations.AddPrivacyRestrictionToAccounts do
  use Ecto.Migration

  def change do
    alter table(:accounts) do
      add :restricted_at, :utc_datetime
    end

    execute(
      """
      CREATE FUNCTION accounts_keep_others_attempts() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM assignment_attempts t
          JOIN assignments a ON a.id = t.assignment_id
          WHERE a.account_id = OLD.id AND t.account_id <> OLD.id
        ) THEN
          RAISE EXCEPTION 'account owns assignments with other accounts'' attempts'
            USING ERRCODE = 'restrict_violation', CONSTRAINT = 'accounts_keep_others_attempts';
        END IF;
        RETURN OLD;
      END
      $$
      """,
      "DROP FUNCTION accounts_keep_others_attempts()"
    )

    execute(
      """
      CREATE TRIGGER accounts_keep_others_attempts BEFORE DELETE ON accounts
      FOR EACH ROW EXECUTE FUNCTION accounts_keep_others_attempts()
      """,
      "DROP TRIGGER accounts_keep_others_attempts ON accounts"
    )
  end
end
