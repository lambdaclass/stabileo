defmodule StabileoMarketing.SignUps do
  @moduledoc "Runs inside the sign-up's transaction behind a savepoint: nothing here may fail it."

  require Logger

  alias StabileoMarketing.{Conversions, SignupSources}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  def after_sign_up(%Account{} = account, attrs, metadata) do
    Repo.query!("SAVEPOINT after_sign_up")

    try do
      record(account, attrs, metadata)
      Repo.query!("RELEASE SAVEPOINT after_sign_up")
    rescue
      error ->
        Repo.query!("ROLLBACK TO SAVEPOINT after_sign_up")
        Logger.warning("sign-up marketing skipped: #{Exception.message(error)}")
    end

    :ok
  end

  defp record(account, attrs, metadata) do
    attribution = Map.get(attrs, "attribution")
    source = consented_source(Map.get(attrs, "source"), Conversions.advertising_consent?(attribution))
    _ = SignupSources.record(account, source)

    Conversions.enqueue_sign_up(
      account,
      attribution,
      if(is_map(source), do: source["page"]),
      metadata
    )
  end

  @doc "Without advertising consent only what in the app asked for the account is kept: no campaign, click id, referrer or page."
  def consented_source(source, true), do: source
  def consented_source(%{} = source, false), do: Map.take(source, ["trigger"])
  def consented_source(_source, false), do: nil
end
