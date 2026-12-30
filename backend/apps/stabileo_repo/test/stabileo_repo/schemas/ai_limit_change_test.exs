defmodule StabileoRepo.Schemas.AiLimitChangeTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AiLimitChange

  @attrs %{
    environment: "production",
    origin: "admin",
    previous_micros: 250_000_000,
    requested_micros: 300_000_000,
    requested_at: ~U[2026-12-30 12:00:00Z]
  }

  defp changeset(attrs), do: AiLimitChange.changeset(%AiLimitChange{}, attrs)

  test "is kept pending, with who asked for it" do
    admin = Factory.insert(:admin)
    saved = Repo.insert!(changeset(Map.put(@attrs, :admin_id, admin.id)))
    saved = Repo.get!(AiLimitChange, saved.id)
    assert saved.environment == "production"
    assert saved.origin == "admin"
    assert saved.status == "pending"
    assert saved.previous_micros == 250_000_000
    assert saved.requested_micros == 300_000_000
    assert saved.admin_id == admin.id
    assert saved.sent_at == nil

    Repo.delete!(admin)
    assert Repo.get!(AiLimitChange, saved.id).admin_id == nil
  end

  for field <- [:environment, :origin, :requested_micros, :requested_at] do
    test "requires #{field}" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(changeset(Map.delete(@attrs, unquote(field))))
    end
  end

  test "requires status" do
    assert %{status: ["can't be blank"]} = errors_on(changeset(Map.put(@attrs, :status, nil)))
  end

  test "refuses what it does not know, and an amount of nothing" do
    errors =
      errors_on(
        changeset(
          Map.merge(@attrs, %{
            environment: "qa",
            origin: "wind",
            status: "lost",
            requested_micros: 0
          })
        )
      )

    for field <- [:environment, :origin, :status], do: assert(errors[field] == ["is invalid"])
    assert errors.requested_micros == ["must be greater than 0"]
  end

  test "one open change per environment, whether pending or uncertain; a settled one leaves room" do
    first = Repo.insert!(changeset(@attrs))
    assert {:error, changeset} = Repo.insert(changeset(@attrs))
    assert errors_on(changeset).environment == ["has already been taken"]

    first = first |> AiLimitChange.changeset(%{status: "uncertain"}) |> Repo.update!()
    assert {:error, _changeset} = Repo.insert(changeset(@attrs))
    assert %{environment: "staging"} = Repo.insert!(changeset(%{@attrs | environment: "staging"}))

    first |> AiLimitChange.changeset(%{status: "confirmed"}) |> Repo.update!()
    assert %{status: "pending"} = Repo.insert!(changeset(@attrs))
  end

  test "a misspelled key is not stored" do
    assert %{requested_micros: ["can't be blank"]} =
             errors_on(
               changeset(@attrs |> Map.delete(:requested_micros) |> Map.put(:requested_micro, 5))
             )
  end
end
