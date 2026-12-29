defmodule StabileoRepo.Repo.Migrations.SetAiMarkupPercent do
  use Ecto.Migration

  def up do
    execute("""
    INSERT INTO system_settings (id, key, value, description, inserted_at, updated_at)
    VALUES (gen_random_uuid(), 'ai_markup_percent', '{"value": 50}', 'Percent added to what OpenRouter charges for each AI request', now(), now())
    ON CONFLICT (key) DO NOTHING
    """)

    execute("DELETE FROM system_settings WHERE key = 'ai_token_value_micros'")
  end

  def down do
    execute("DELETE FROM system_settings WHERE key = 'ai_markup_percent'")
  end
end
