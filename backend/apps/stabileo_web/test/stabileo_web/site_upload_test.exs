defmodule StabileoWeb.SiteUploadTest do
  use ExUnit.Case, async: false

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoRepo.{Factory, Features}

  setup do
    pid = Sandbox.start_owner!(StabileoRepo.Repo, shared: true)
    on_exit(fn -> Sandbox.stop_owner(pid) end)
    {:ok, _} = Features.set_user_login_enabled(true)
    {:ok, _} = Features.set_sites_enabled(true)
    :ok
  end

  test "a drawing larger than what a request may carry elsewhere arrives whole through the endpoint" do
    account = Factory.insert(:account)

    {:ok, scope} =
      StabileoSites.Sites.create(account, %{
        "name" => "Norte",
        "party" => %{"name" => "Estudio", "role" => "direction"}
      })

    token = elem(StabileoAuth.sign_in(account, %{}, "app"), 1).access_token
    content = "%PDF-1.7\n" <> :binary.copy("plano", 2_000_000)

    conn =
      :post
      |> Plug.Test.conn("/api/v1/sites/#{scope.site.id}/files?name=E-03.pdf", content)
      |> Plug.Conn.put_req_header("content-type", "application/octet-stream")
      |> Plug.Conn.put_req_header("accept", "application/json")
      |> Plug.Conn.put_req_header("authorization", "Bearer #{token}")
      |> StabileoWeb.Endpoint.call(StabileoWeb.Endpoint.init([]))

    assert conn.status == 201
    file = Jason.decode!(conn.resp_body)["data"]
    assert {file["name"], file["bytes"]} == {"E-03.pdf", byte_size(content)}
    assert file["sha256"] == :crypto.hash(:sha256, content) |> Base.encode16(case: :lower)
  end
end
