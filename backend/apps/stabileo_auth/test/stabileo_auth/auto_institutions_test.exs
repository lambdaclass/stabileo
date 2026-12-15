defmodule StabileoAuth.AutoInstitutionsTest do
  use StabileoRepo.DataCase, async: false

  alias StabileoAuth.Institutions
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{Institution, InstitutionDomain}

  defp by_domain(domain) do
    case Repo.get_by(InstitutionDomain, domain: domain) do
      nil -> nil
      d -> Repo.get!(Institution, d.institution_id)
    end
  end

  defp institution_of(account), do: Institutions.for_accounts([account.id])[account.id]

  setup do
    %{admin: Factory.insert(:admin)}
  end

  test "an email at an own domain makes an automatic institution named after it, guessing kind and country" do
    assert :ok = Institutions.ensure_for_email("ana@ing.unlp.edu.ar")

    i = by_domain("ing.unlp.edu.ar")
    assert i.name == "ing.unlp.edu.ar"
    assert i.auto
    assert i.kind == "university"
    assert i.country == "AR"

    :ok = Institutions.ensure_for_email("x@minobras.gob.ar")
    assert by_domain("minobras.gob.ar").kind == "government"

    :ok = Institutions.ensure_for_email("x@startup.io")
    assert by_domain("startup.io").country == nil
    assert by_domain("startup.io").kind == "other"
  end

  test "public mailboxes and malformed emails make nothing" do
    for email <- ["a@gmail.com", "a@Hotmail.com", "a@outlook.com.ar", "no-at-sign", "a@", nil] do
      assert :ok = Institutions.ensure_for_email(email)
    end

    assert Repo.aggregate(Institution, :count) == 0
  end

  test "nothing new for a domain an institution already has, a parent of it, or a removed one's",
       %{admin: admin} do
    {:ok, uba} = Institutions.create(admin, %{"name" => "UBA", "domains" => ["uba.ar"]})
    :ok = Institutions.ensure_for_email("x@fi.uba.ar")
    :ok = Institutions.ensure_for_email("y@uba.ar")
    assert Repo.aggregate(Institution, :count) == 1

    {:ok, _} = Institutions.remove(uba)
    :ok = Institutions.ensure_for_email("z@uba.ar")
    assert Repo.aggregate(from(i in Institution, where: i.is_active), :count) == 0
  end

  test "sync_auto gives every own domain among the accounts its institution, once" do
    a = Factory.insert(:account, email: "a@acme.com")
    b = Factory.insert(:account, email: "b@acme.com")
    Factory.insert(:account, email: "c@gmail.com")

    Institutions.sync_auto()
    Institutions.sync_auto()

    assert Repo.aggregate(Institution, :count) == 1
    assert institution_of(a).name == "acme.com"
    assert institution_of(a).source == "domain"
    assert institution_of(b).id == institution_of(a).id
  end

  test "an institution the admins make wins over automatic ones, even a nearer domain", %{
    admin: admin
  } do
    account = Factory.insert(:account, email: "x@fi.uba.ar")
    :ok = Institutions.ensure_for_email(account.email)
    auto = by_domain("fi.uba.ar")
    assert institution_of(account).id == auto.id

    {:ok, uba} = Institutions.create(admin, %{"name" => "UBA", "domains" => ["uba.ar"]})

    assert institution_of(account).id == uba.id
    refute Repo.get!(Institution, auto.id).is_active
  end

  test "an institution the admins make can take an automatic one's domain", %{admin: admin} do
    account = Factory.insert(:account, email: "x@fi.uba.ar")
    :ok = Institutions.ensure_for_email(account.email)
    auto = by_domain("fi.uba.ar")

    {:ok, fiuba} = Institutions.create(admin, %{"name" => "FIUBA", "domains" => ["fi.uba.ar"]})

    assert by_domain("fi.uba.ar").id == fiuba.id
    refute Repo.get!(Institution, auto.id).is_active
    assert institution_of(account).id == fiuba.id
  end

  test "editing an automatic institution makes it the admins'" do
    :ok = Institutions.ensure_for_email("x@acme.com")
    auto = by_domain("acme.com") |> Repo.preload(:domains)

    {:ok, edited} =
      Institutions.update(auto, %{"name" => "Acme Estructuras", "kind" => "company"})

    refute edited.auto
    assert edited.name == "Acme Estructuras"
    assert Enum.map(edited.domains, & &1.domain) == ["acme.com"]
  end

  test "accounts assigned by hand to an automatic institution follow the one that replaces it", %{
    admin: admin
  } do
    assigned = Factory.insert(:account, email: "x@gmail.com")
    :ok = Institutions.ensure_for_email("y@fi.uba.ar")
    auto = by_domain("fi.uba.ar")
    {:ok, _} = StabileoAuth.Annotations.put(assigned, %{"institution_id" => auto.id}, admin)

    {:ok, uba} = Institutions.create(admin, %{"name" => "UBA", "domains" => ["uba.ar"]})

    assert Repo.get_by!(StabileoRepo.Schemas.AccountAnnotation, account_id: assigned.id).institution_id ==
             uba.id

    assert %{id: id, source: "manual"} = institution_of(assigned)
    assert id == uba.id
  end

  test "an assignment to a hidden institution counts as none" do
    assigned = Factory.insert(:account, email: "x@gmail.com")
    :ok = Institutions.ensure_for_email("y@acme.com")
    auto = by_domain("acme.com")

    Repo.insert!(%StabileoRepo.Schemas.AccountAnnotation{
      account_id: assigned.id,
      institution_id: auto.id
    })

    auto |> Ecto.Changeset.change(is_active: false) |> Repo.update!()

    assert institution_of(assigned) == nil
  end

  test "blanking the name on edit is a validation error" do
    :ok = Institutions.ensure_for_email("y@acme.com")
    auto = by_domain("acme.com") |> Repo.preload(:domains)

    for blank <- ["   ", nil] do
      assert {:error, changeset} = Institutions.update(auto, %{"name" => blank})
      assert %{name: ["can't be blank"]} = errors_on(changeset)
    end
  end
end
