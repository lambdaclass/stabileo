defmodule StabileoRepo.Repo.Migrations.AddFeedbackOpenAiTokensIndex do
  use Ecto.Migration

  @disable_ddl_transaction true
  @disable_migration_lock true

  def change do
    create(
      unique_index(:feedback, [:account_id],
        where: "kind = 'ai_tokens' AND status <> 'done'",
        name: :feedback_one_open_ai_tokens_index,
        concurrently: true
      )
    )
  end
end
