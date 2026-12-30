defmodule StabileoRepo.Schemas.AiProviderReadingTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.AiProviderReading

  @attrs %{
    environment: "production",
    taken_at: ~U[2026-12-30 12:00:00Z],
    fingerprint: "ABCD",
    spent_day_micros: 1,
    spent_week_micros: 2,
    spent_month_micros: 3,
    spent_total_micros: 4
  }

  defp changeset(attrs), do: AiProviderReading.changeset(%AiProviderReading{}, attrs)

  test "keeps the figures, with no limit as nil rather than zero" do
    saved =
      Repo.insert!(changeset(Map.merge(@attrs, %{balance_micros: -5, remaining_micros: nil})))

    saved = Repo.get!(AiProviderReading, saved.id)

    assert saved.spent_day_micros == 1
    assert saved.spent_week_micros == 2
    assert saved.spent_month_micros == 3
    assert saved.spent_total_micros == 4
    assert saved.balance_micros == -5
    assert saved.limit_micros == nil
    assert saved.remaining_micros == nil
    assert saved.byok_in_limit == false
  end

  for field <- Map.keys(@attrs) do
    test "requires #{field}" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(changeset(Map.delete(@attrs, unquote(field))))
    end
  end

  test "refuses an unknown environment" do
    assert %{environment: ["is invalid"]} = errors_on(changeset(%{@attrs | environment: "qa"}))
  end

  test "one reading per environment and moment" do
    Repo.insert!(changeset(@attrs))
    assert {:error, changeset} = Repo.insert(changeset(@attrs))
    assert errors_on(changeset).environment == ["has already been taken"]
    assert %{id: _} = Repo.insert!(changeset(%{@attrs | environment: "staging"}))
  end

  test "a misspelled key is not stored" do
    assert %{spent_day_micros: ["can't be blank"]} =
             errors_on(
               changeset(@attrs |> Map.delete(:spent_day_micros) |> Map.put(:spent_dya_micros, 1))
             )
  end
end
