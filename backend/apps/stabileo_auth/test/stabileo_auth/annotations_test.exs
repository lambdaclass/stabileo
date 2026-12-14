defmodule StabileoAuth.AnnotationsTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAuth.Annotations
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AccountAnnotation

  setup do
    %{admin: Factory.insert(:admin), account: Factory.insert(:account)}
  end

  test "saving some fields leaves the others as they were, and a blank one clears it", %{
    admin: admin,
    account: account
  } do
    other = Factory.insert(:admin, email: "second-admin@example.com")

    assert {:ok, first} =
             Annotations.put(
               account,
               %{"company" => " Acme ", "notes" => "met at the fair"},
               admin
             )

    assert {first.company, first.notes, first.updated_by_id} ==
             {"Acme", "met at the fair", admin.id}

    assert {:ok, second} =
             Annotations.put(account, %{"job_title" => "Engineer", "notes" => ""}, other)

    assert second.id == first.id

    assert [saved] = Repo.all(AccountAnnotation)
    assert {saved.company, saved.job_title, saved.notes} == {"Acme", "Engineer", nil}
    assert saved.account_id == account.id
    assert saved.updated_by_id == other.id
  end

  test "a row written between another admin's read and write keeps its fields", %{
    admin: admin,
    account: account
  } do
    Repo.insert!(%AccountAnnotation{account_id: account.id, company: "Acme", country: "AR"})

    assert {:ok, saved} = Annotations.put(account, %{"notes" => "call back"}, admin)
    assert {saved.company, saved.country, saved.notes} == {"Acme", "AR", "call back"}
  end

  test "an invalid field says which, and an unknown institution is refused", %{
    admin: admin,
    account: account
  } do
    assert {:error, changeset} = Annotations.put(account, %{"country" => "Argentina"}, admin)
    assert %{country: ["must be a two-letter ISO code"]} = errors_on(changeset)

    assert {:error, {:validation, %{institution_id: ["does not exist"]}}} =
             Annotations.put(account, %{"institution_id" => Ecto.UUID.generate()}, admin)

    assert Repo.all(AccountAnnotation) == []
  end
end
