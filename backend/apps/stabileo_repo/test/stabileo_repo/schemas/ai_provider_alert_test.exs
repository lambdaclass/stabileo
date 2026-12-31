defmodule StabileoRepo.Schemas.AiProviderAlertTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.AiProviderAlert

  @attrs %{
    environment: "production",
    kind: "usage",
    level: 85,
    severity: "warning",
    opened_at: ~U[2026-12-30 12:00:00Z],
    seen_at: ~U[2026-12-30 12:00:00Z],
    details: %{"used_percent" => 85.2}
  }

  defp changeset(attrs), do: AiProviderAlert.changeset(%AiProviderAlert{}, attrs)

  test "opens pending" do
    saved = Repo.get!(AiProviderAlert, Repo.insert!(changeset(@attrs)).id)
    assert saved.kind == "usage"
    assert saved.level == 85
    assert saved.severity == "warning"
    assert saved.status == "open"
    assert saved.delivery == "pending"
    assert saved.details == %{"used_percent" => 85.2}
    assert saved.notified_at == nil
  end

  for field <- [:environment, :kind, :severity, :opened_at, :seen_at] do
    test "requires #{field}" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(changeset(Map.delete(@attrs, unquote(field))))
    end
  end

  for field <- [:status, :delivery] do
    test "requires #{field}" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(changeset(Map.put(@attrs, unquote(field), nil)))
    end
  end

  test "refuses what it does not know" do
    errors =
      errors_on(
        changeset(
          Map.merge(@attrs, %{
            environment: "qa",
            kind: "mood",
            severity: "meh",
            status: "lost",
            delivery: "pigeon"
          })
        )
      )

    for field <- [:environment, :kind, :severity, :status, :delivery],
        do: assert(errors[field] == ["is invalid"])
  end

  test "one open alert per environment and kind; a resolved one leaves room" do
    first = Repo.insert!(changeset(@attrs))
    assert {:error, changeset} = Repo.insert(changeset(@attrs))
    assert errors_on(changeset).environment == ["has already been taken"]

    first |> AiProviderAlert.changeset(%{status: "resolved"}) |> Repo.update!()
    second = Repo.insert!(changeset(@attrs))
    assert second.id != first.id
  end

  test "a misspelled key is not stored" do
    assert %{severity: ["can't be blank"]} =
             errors_on(
               changeset(@attrs |> Map.delete(:severity) |> Map.put(:severty, "critical"))
             )
  end
end
