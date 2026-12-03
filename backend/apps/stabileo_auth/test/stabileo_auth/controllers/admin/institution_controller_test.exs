defmodule StabileoAuth.Controllers.Admin.InstitutionControllerTest do
  use StabileoAuth.ConnCase, async: false

  import Ecto.Query

  alias StabileoRepo.Schemas.{AccountAnnotation, AdminAction, Institution, InstitutionDomain}

  @keys ~w(accounts auto city country domains engineering id inserted_at is_active kind name notes updated_at website)

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin).access_token}
  end

  defp create(token, attrs), do: admin_request(:post, "/institutions", attrs, token)

  describe "POST /institutions" do
    test "creates it with its domains, cleaned, and records it", %{token: token} do
      body =
        create(token, %{
          "name" => " FIUBA ",
          "kind" => "university",
          "country" => "ar",
          "engineering" => true,
          "domains" => ["@FI.uba.ar", "fi.uba.ar", " ", "ing.uba.ar"]
        })
        |> json_body(201)

      data = body["data"]
      assert Enum.sort(Map.keys(data)) == @keys
      assert data["name"] == "FIUBA"
      assert data["country"] == "AR"
      assert data["engineering"] == true
      assert data["domains"] == ["fi.uba.ar", "ing.uba.ar"]
      saved = Repo.get!(Institution, data["id"])
      assert saved.kind == "university"

      assert Repo.aggregate(
               from(d in InstitutionDomain, where: d.institution_id == ^saved.id),
               :count
             ) == 2

      assert Repo.get_by!(AdminAction, action: "institution.create").target_id == saved.id
    end

    test "needs no domain", %{token: token} do
      data =
        create(token, %{"name" => "Consultora X", "kind" => "company"})
        |> json_body(201)
        |> Map.fetch!("data")

      assert data["domains"] == []
    end

    test "422 for a missing name, an unknown kind, a bad domain or one another institution has",
         %{token: token} do
      assert create(token, %{"kind" => "university"})
             |> json_body(422)
             |> get_in(["details", "name"]) == ["can't be blank"]

      assert create(token, %{"name" => "X", "kind" => "club"})
             |> json_body(422)
             |> get_in(["details", "kind"]) == ["is invalid"]

      assert create(token, %{"name" => "X", "domains" => ["no domain"]})
             |> json_body(422)
             |> get_in(["details", "domains"]) ==
               ["no domain: must be a domain like fi.uba.ar"]

      create(token, %{"name" => "UBA", "domains" => ["uba.ar"]}) |> json_body(201)

      assert create(token, %{"name" => "Otra", "domains" => ["uba.ar"]})
             |> json_body(422)
             |> get_in(["details", "domains"]) ==
               ["uba.ar already belongs to UBA"]

      assert Repo.aggregate(from(i in Institution, where: i.name == "Otra"), :count) == 0
    end

    test "401 without an admin token" do
      assert admin_request(:post, "/institutions", %{"name" => "X"})
             |> json_body(401)
             |> Map.get("error") == "missing_token"
    end
  end

  describe "accounts of an institution" do
    test "by domain, subdomains too, the nearest domain winning, and by assignment", %{
      token: token,
      admin: admin
    } do
      uba =
        create(token, %{"name" => "UBA", "domains" => ["uba.ar"]})
        |> json_body(201)
        |> Map.fetch!("data")

      fiuba =
        create(token, %{"name" => "FIUBA", "domains" => ["fi.uba.ar"]})
        |> json_body(201)
        |> Map.fetch!("data")

      acme = create(token, %{"name" => "Acme"}) |> json_body(201) |> Map.fetch!("data")

      Factory.insert(:account, email: "inst-a@fi.uba.ar")
      Factory.insert(:account, email: "inst-b@alumnos.fi.uba.ar")
      Factory.insert(:account, email: "inst-c@derecho.uba.ar")
      Factory.insert(:account, email: "inst-d@notuba.ar")
      assigned = Factory.insert(:account, email: "inst-e@fi.uba.ar")
      {:ok, _} = StabileoAuth.Annotations.put(assigned, %{"institution_id" => acme["id"]}, admin)

      emails = fn id ->
        admin_request(
          :get,
          "/users",
          %{"search" => "inst-", "institution" => id, "sort_by" => "email", "sort_dir" => "asc"},
          token
        )
        |> json_body(200)
        |> Map.fetch!("data")
        |> Enum.map(& &1["email"])
      end

      assert emails.(fiuba["id"]) == ["inst-a@fi.uba.ar", "inst-b@alumnos.fi.uba.ar"]
      assert emails.(uba["id"]) == ["inst-c@derecho.uba.ar"]
      assert emails.(acme["id"]) == ["inst-e@fi.uba.ar"]
      assert emails.("none") == ["inst-d@notuba.ar"]

      [row] =
        admin_request(:get, "/users", %{"search" => "inst-e"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert row["institution"] == %{"id" => acme["id"], "name" => "Acme", "source" => "manual"}

      [row] =
        admin_request(:get, "/users", %{"search" => "inst-b"}, token)
        |> json_body(200)
        |> Map.fetch!("data")

      assert row["institution"]["source"] == "domain"

      listed =
        admin_request(:get, "/institutions", %{"sort_by" => "name"}, token) |> json_body(200)

      assert Enum.map(listed["data"], &{&1["name"], &1["accounts"]}) == [
               {"Acme", 1},
               {"FIUBA", 2},
               {"UBA", 1}
             ]
    end
  end

  describe "PUT and DELETE /institutions/:id" do
    test "updating replaces the domains", %{token: token} do
      i =
        create(token, %{"name" => "A", "domains" => ["a.com", "b.com"]})
        |> json_body(201)
        |> Map.fetch!("data")

      data =
        admin_request(
          :put,
          "/institutions/#{i["id"]}",
          %{"name" => "A2", "domains" => ["b.com", "c.com"]},
          token
        )
        |> json_body(200)
        |> Map.fetch!("data")

      assert data["name"] == "A2"
      assert data["domains"] == ["b.com", "c.com"]
    end

    test "removing frees its assigned accounts and hides it; its domains stay with it, free to take",
         %{
           token: token,
           admin: admin
         } do
      i =
        create(token, %{"name" => "Gone", "domains" => ["gone.com"]})
        |> json_body(201)
        |> Map.fetch!("data")

      account = Factory.insert(:account, email: "x@gmail.com")
      {:ok, _} = StabileoAuth.Annotations.put(account, %{"institution_id" => i["id"]}, admin)

      assert admin_request(:delete, "/institutions/#{i["id"]}", %{}, token)
             |> json_body(200)
             |> get_in(["data", "is_active"]) == false

      assert Repo.get_by!(InstitutionDomain, domain: "gone.com").institution_id == i["id"]
      assert Repo.get_by!(AccountAnnotation, account_id: account.id).institution_id == nil

      assert admin_request(:get, "/institutions/#{i["id"]}", %{}, token)
             |> json_body(404)
             |> Map.get("error") == "not_found"

      back =
        create(token, %{"name" => "Back", "domains" => ["gone.com"]})
        |> json_body(201)
        |> Map.fetch!("data")

      assert Repo.get_by!(InstitutionDomain, domain: "gone.com").institution_id == back["id"]
    end

    test "404 for an unknown id", %{token: token} do
      assert admin_request(:put, "/institutions/#{Ecto.UUID.generate()}", %{"name" => "X"}, token)
             |> json_body(404)
             |> Map.get("error") == "not_found"
    end
  end

  test "GET /institutions/options lists every active one by name", %{token: token} do
    create(token, %{"name" => "Zeta"}) |> json_body(201)
    create(token, %{"name" => "Alfa"}) |> json_body(201)

    assert admin_request(:get, "/institutions/options", %{}, token)
           |> json_body(200)
           |> Map.fetch!("data")
           |> Enum.map(& &1["name"]) == ["Alfa", "Zeta"]
  end

  test "an institution id that is not one filters to nothing, never to everyone", %{token: token} do
    Factory.insert(:account, email: "inst-x@example.com")

    body =
      admin_request(:get, "/users", %{"search" => "inst-x", "institution" => "uba"}, token)
      |> json_body(200)

    assert body["meta"]["total"] == 0

    body =
      admin_request(:get, "/users", %{"search" => "inst-x", "institution" => ""}, token)
      |> json_body(200)

    assert body["meta"]["total"] == 1
  end
end
