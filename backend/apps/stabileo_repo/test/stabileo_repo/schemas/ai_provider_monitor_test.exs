defmodule StabileoRepo.Schemas.AiProviderMonitorTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.AiProviderMonitor

  @attrs %{environment: "staging", next_sample_at: ~U[2026-12-30 12:00:00Z], failures: 0}

  defp changeset(attrs), do: AiProviderMonitor.changeset(%AiProviderMonitor{}, attrs)

  test "keeps the state of one environment" do
    saved =
      @attrs
      |> Map.merge(%{failure: "timeout", failures: 2, fingerprint: "ABCD", snapshot: %{"a" => 1}})
      |> changeset()
      |> Repo.insert!()

    saved = Repo.get!(AiProviderMonitor, saved.id)
    assert saved.environment == "staging"
    assert saved.next_sample_at == ~U[2026-12-30 12:00:00Z]
    assert saved.failures == 2
    assert saved.failure == "timeout"
    assert saved.fingerprint == "ABCD"
    assert saved.snapshot == %{"a" => 1}
  end

  for field <- [:environment, :next_sample_at, :failures] do
    test "requires #{field}" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(changeset(Map.put(@attrs, unquote(field), nil)))
    end
  end

  test "refuses an unknown environment and a negative count" do
    errors = errors_on(changeset(%{@attrs | environment: "qa", failures: -1}))
    assert errors.environment == ["is invalid"]
    assert errors.failures == ["must be greater than or equal to 0"]
  end

  test "one row per environment" do
    Repo.insert!(changeset(@attrs))
    assert {:error, changeset} = Repo.insert(changeset(@attrs))
    assert errors_on(changeset).environment == ["has already been taken"]
  end

  test "a misspelled key is not stored" do
    refute Map.has_key?(
             changeset(Map.put(@attrs, :enviroment, "production")).changes,
             :enviroment
           )

    assert %{environment: ["can't be blank"]} =
             errors_on(changeset(%{enviroment: "staging", next_sample_at: DateTime.utc_now()}))
  end
end
