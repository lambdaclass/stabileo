defmodule StabileoSites.DocumentsApiTest do
  use StabileoSites.ConnCase, async: false

  setup do
    scope = open_site(Factory.insert(:account))
    %{scope: scope, id: scope.site.id, token: log_in(scope.account)}
  end

  defp upload(id, name, body, token) do
    :post
    |> Plug.Test.conn("/#{id}/files?name=#{URI.encode_www_form(name)}", body)
    |> Plug.Conn.put_req_header("content-type", "application/octet-stream")
    |> Plug.Conn.put_req_header("accept", "application/json")
    |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
    |> StabileoSites.Router.call(StabileoSites.Router.init([]))
  end

  test "every route asks who is there, and hides the site", %{id: id} do
    stranger = log_in(Factory.insert(:account))
    x = Ecto.UUID.generate()

    for {method, path} <- [
          {:get, "/#{id}/documents"},
          {:post, "/#{id}/documents"},
          {:get, "/#{id}/documents/#{x}"},
          {:put, "/#{id}/documents/#{x}"},
          {:post, "/#{id}/documents/#{x}/versions"},
          {:post, "/#{id}/documents/#{x}/issue"},
          {:post, "/#{id}/documents/#{x}/close"},
          {:post, "/#{id}/documents/#{x}/void"},
          {:post, "/#{id}/files"},
          {:get, "/#{id}/files/#{x}/content"},
          {:delete, "/#{id}/files/#{x}"}
        ] do
      assert json_body(request(method, path), 401)["error"] == "missing_token"

      assert {path, json_body(request(method, path, %{}, stranger), 404)["error"]} ==
               {path, "not_found"}
    end
  end

  test "a drawing from the file to the version in force", %{id: id, token: token} do
    content = "%PDF-1.7\n" <> String.duplicate("plano ", 300_000)
    file = json_body(upload(id, "E-03 ñ.pdf", content, token), 201)["data"]

    assert {file["format"], file["bytes"], file["sha256"]} ==
             {"pdf", byte_size(content),
              :crypto.hash(:sha256, content) |> Base.encode16(case: :lower)}

    made =
      json_body(
        request(
          :post,
          "/#{id}/documents",
          %{
            "kind" => "drawing",
            "number" => "E-03",
            "title" => "Planta tipo",
            "version" => %{"label" => "A", "file_ids" => [file["id"]]}
          },
          token
        ),
        201
      )["data"]

    assert {made["state"], made["can_issue"], made["can_close"]} == {"draft", true, false}
    assert [%{"role" => "direction"}] = made["seen_by"]

    path = "/#{id}/documents/#{made["id"]}"
    issued = json_body(request(:post, path <> "/issue", %{}, token), 200)["data"]
    assert {issued["state"], issued["can_issue"], issued["can_close"]} == {"issued", false, true}
    next = request(:post, path <> "/versions", %{"label" => "B", "body" => "Cambia C3"}, token)

    assert [%{"label" => "B", "is_current" => true}, %{"label" => "A"}] =
             json_body(next, 201)["data"]["versions"]

    [row] = json_body(request(:get, "/#{id}/documents", %{}, token), 200)["data"]

    assert {row["number"], row["current"]["label"], row["from"]["name"]} ==
             {"E-03", "B", "Estudio Paz"}

    got = request(:get, "/#{id}/files/#{file["id"]}/content", %{}, token)
    assert got.status == 200
    assert got.resp_body == content
    header = &(got |> Plug.Conn.get_resp_header(&1) |> hd())
    assert header.("content-type") == "application/pdf"
    assert header.("x-content-type-options") == "nosniff"
    assert header.("cache-control") == "private, no-store"
    assert header.("content-disposition") == "attachment; filename*=UTF-8''E-03%20%C3%B1.pdf"
  end

  test "what cannot be loaded says why", %{id: id, token: token} do
    assert json_body(upload(id, "a.pdf", "<html>", token), 415)["error"] == "unsupported_format"
    empty = json_body(upload(id, "a.pdf", "", token), 422)
    assert empty["details"] == %{"file" => ["can't be blank"]}
    big = "%PDF-" <> :binary.copy("x", 50_000_000)
    assert json_body(upload(id, "a.pdf", big, token), 413)["error"] == "file_too_large"
    assert Repo.aggregate(StabileoRepo.Schemas.SiteFile, :count) == 0
  end

  test "with no storage nothing is loaded, and the rest still answers", %{id: id, token: token} do
    kept = Application.fetch_env!(:stabileo_sites, :storage)
    Application.delete_env(:stabileo_sites, :storage)
    on_exit(fn -> Application.put_env(:stabileo_sites, :storage, kept) end)

    assert json_body(upload(id, "a.pdf", "%PDF-", token), 503)["error"] == "storage_unavailable"
    assert json_body(request(:get, "/#{id}/documents", %{}, token), 200)["data"] == []
  end

  test "a locked or finished document answers 409", %{id: id, token: token, scope: scope} do
    path = "/#{id}/documents/#{issued(scope).id}"

    assert json_body(request(:post, path <> "/issue", %{}, token), 409)["error"] ==
             "document_state"

    json_body(request(:post, path <> "/close", %{}, token), 200)

    assert json_body(request(:post, path <> "/versions", %{"body" => "x"}, token), 409)["error"] ==
             "document_locked"

    stale = request(:put, path, %{"revision" => 1, "shared_with" => []}, token)
    assert json_body(stale, 409)["error"] == "document_conflict"
  end

  test "with the service off every route says so", %{id: id, token: token} do
    {:ok, _} = StabileoRepo.Features.set_sites_enabled(false)

    assert json_body(request(:get, "/#{id}/documents", %{}, token), 403)["error"] ==
             "sites_disabled"

    assert json_body(upload(id, "a", "%PDF-", token), 403)["error"] == "sites_disabled"
  end
end
