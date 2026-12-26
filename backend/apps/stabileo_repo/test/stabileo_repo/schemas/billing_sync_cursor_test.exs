defmodule StabileoRepo.Schemas.BillingSyncCursorTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.BillingSyncCursor

  @valid %{provider: "paddle", mode: "test", resource: "events"}

  for field <- [:provider, :mode, :resource] do
    @field field
    test "requires #{field}" do
      changeset = BillingSyncCursor.changeset(%BillingSyncCursor{}, Map.delete(@valid, @field))
      assert "can't be blank" in Map.get(errors_on(changeset), @field, [])
    end
  end

  describe "values" do
    test "provider, mode and resource are closed lists" do
      changeset =
        BillingSyncCursor.changeset(%BillingSyncCursor{}, %{
          provider: "stripe",
          mode: "prod",
          resource: "invoices"
        })

      assert %{provider: ["is invalid"], mode: ["is invalid"], resource: ["is invalid"]} =
               errors_on(changeset)
    end

    test "one cursor per provider, mode and resource: a second insert is refused by the index" do
      attrs = @valid

      assert {:ok, first} =
               %BillingSyncCursor{} |> BillingSyncCursor.changeset(attrs) |> Repo.insert()

      assert first.complete == false and first.pages == 0

      assert {:error, changeset} =
               %BillingSyncCursor{} |> BillingSyncCursor.changeset(attrs) |> Repo.insert()

      assert %{provider: ["has already been taken"]} = errors_on(changeset)

      assert {:ok, _other_mode} =
               %BillingSyncCursor{}
               |> BillingSyncCursor.changeset(%{attrs | mode: "live"})
               |> Repo.insert()
    end
  end
end
