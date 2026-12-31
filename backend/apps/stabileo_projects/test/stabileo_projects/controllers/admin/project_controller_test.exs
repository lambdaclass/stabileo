defmodule StabileoProjects.Controllers.Admin.ProjectControllerTest do
  use StabileoProjects.ConnCase, async: false

  alias StabileoRepo.Features

  setup do
    {:ok, _} = Features.set_cloud_projects_enabled(true)
    admin = Factory.insert(:admin)
    %{token: admin_log_in(admin)}
  end

  test "GET / lists every owner's projects, metadata only", %{token: token} do
    owner = Factory.insert(:account, name: "Owner")
    {:ok, _} = StabileoAuth.Consents.record(owner, "model_research", true)
    gzip = ~s({"a":1}) |> :zlib.gzip() |> Base.encode64()

    {:ok, _} =
      StabileoProjects.Projects.create(owner, %{
        "name" => "Hangar",
        "app_mode" => "pro",
        "content" => gzip
      })

    body = admin_request(:get, "/", %{}, token) |> json_body(200)
    assert body["meta"]["total"] == 1
    assert [row] = body["data"]
    refute Map.has_key?(row, "content")
    assert row["name"] == "Hangar"
    assert row["owner"] == %{"id" => owner.id, "email" => owner.email, "name" => "Owner"}
    assert row["research_consent"] == true
  end

  test "401 without an admin token, and for a product token" do
    assert admin_request(:get, "/") |> json_body(401)
    user = Factory.insert(:account)
    assert admin_request(:get, "/", %{}, log_in(user)) |> json_body(401)
  end

  describe "research" do
    setup do
      gzip = ~s({"model":1}) |> :zlib.gzip() |> Base.encode64()
      yes = Factory.insert(:account, email: "research-yes@example.com")
      no = Factory.insert(:account, email: "research-no@example.com")
      changed = Factory.insert(:account, email: "research-changed@example.com")
      {:ok, _} = StabileoAuth.Consents.record(yes, "model_research", true)
      {:ok, _} = StabileoAuth.Consents.record(changed, "model_research", true)
      {:ok, _} = StabileoAuth.Consents.record(changed, "model_research", false)

      projects =
        Map.new([yes: yes, no: no, changed: changed], fn {k, a} ->
          {:ok, p} =
            StabileoProjects.Projects.create(a, %{
              "name" => "P #{k}",
              "app_mode" => "basic",
              "content" => gzip
            })

          {k, p}
        end)

      {:ok, _} = Features.set_research_downloads_enabled(true)
      %{projects: projects, gzip: gzip}
    end

    test "suspended unless research downloads are enabled, even for a consenting owner", %{
      token: token,
      projects: projects
    } do
      {:ok, _} = Features.set_research_downloads_enabled(false)
      body = admin_request(:get, "/#{projects.yes.id}/content", %{}, token) |> json_body(403)
      assert body["error"] == "research_downloads_suspended"

      refute StabileoRepo.Repo.get_by(StabileoRepo.Schemas.AdminAction,
               action: "project.research_download"
             )
    end

    test "research=true lists only projects whose owner says yes now", %{
      token: token,
      projects: projects
    } do
      body = admin_request(:get, "/", %{"research" => "true"}, token) |> json_body(200)
      assert Enum.map(body["data"], & &1["id"]) == [projects.yes.id]
    end

    test "the content of a consenting owner's project, recorded in the audit log", %{
      token: token,
      projects: projects,
      gzip: gzip
    } do
      body = admin_request(:get, "/#{projects.yes.id}/content", %{}, token) |> json_body(200)
      assert body["data"]["content"] == gzip
      refute Map.has_key?(body["data"], "name")
      refute Map.has_key?(body["data"], "owner")

      row =
        StabileoRepo.Repo.get_by!(StabileoRepo.Schemas.AdminAction,
          action: "project.research_download"
        )

      assert row.target_id == projects.yes.id
      assert row.details == %{}
    end

    test "403 when the owner never said yes or took it back, 404 for an unknown project", %{
      token: token,
      projects: projects
    } do
      for p <- [projects.no, projects.changed] do
        body = admin_request(:get, "/#{p.id}/content", %{}, token) |> json_body(403)
        assert body["error"] == "research_not_allowed"
      end

      assert admin_request(:get, "/#{Ecto.UUID.generate()}/content", %{}, token)
             |> json_body(404)
             |> Map.get("error") == "not_found"

      assert admin_request(:get, "/#{projects.yes.id}/content")
             |> json_body(401)
             |> Map.get("error") == "missing_token"
    end
  end
end
