defmodule StabileoRepo.Migrations.OrderTest do
  use ExUnit.Case, async: true

  @privacy_release 20_261_226_043_326

  test "billing's migrations come after the privacy release's, so a database rollback to it undoes them" do
    dir = Application.app_dir(:stabileo_repo, "priv/repo/migrations")

    before =
      for file <- File.ls!(dir),
          {version, name} = Integer.parse(file),
          version <= @privacy_release,
          name =~ ~r/billing|credit_lots|scheduled_grants|phase_b|bound_micros/,
          do: file

    assert before == []
  end
end
