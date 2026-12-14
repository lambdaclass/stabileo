defmodule StabileoAuth.Controllers.Admin.AnnotationTest do
  use StabileoAuth.ConnCase, async: false

  import Ecto.Query

  alias StabileoRepo.Schemas.{Account, AccountAnnotation, AdminAction}

  setup do
    admin = Factory.insert(:admin)
    %{admin: admin, token: admin_log_in(admin).access_token}
  end

  test "the admin's values are kept apart and never touch the account's own", %{
    token: token,
    admin: admin
  } do
    account = Factory.insert(:account, email: "note-me@example.com", name: "Own Name")

    body =
      admin_request(
        :put,
        "/users/#{account.id}/annotation",
        %{
          "company" => " Acme ",
          "country" => "ar",
          "name" => "Other",
          "notes" => "met at a fair"
        },
        token
      )
      |> json_body(200)

    assert body["data"]["name"] == "Own Name"
    assert body["data"]["company"] == nil
    assert body["data"]["annotation"]["company"] == "Acme"
    assert body["data"]["annotation"]["country"] == "AR"
    assert body["data"]["annotation"]["name"] == "Other"
    saved = Repo.get!(Account, account.id)
    assert saved.name == "Own Name"
    assert saved.company == nil
    note = Repo.get_by!(AccountAnnotation, account_id: account.id)
    assert note.updated_by_id == admin.id
    action = Repo.get_by!(AdminAction, action: "account.annotate")
    assert action.target_id == account.id
    assert action.details == %{"fields" => ["company", "country", "name", "notes"]}
  end

  test "a blank value clears it, and writing again updates the same row", %{token: token} do
    account = Factory.insert(:account, email: "note-twice@example.com")

    admin_request(
      :put,
      "/users/#{account.id}/annotation",
      %{"company" => "Acme", "job_title" => "Eng"},
      token
    )
    |> json_body(200)

    body =
      admin_request(:put, "/users/#{account.id}/annotation", %{"company" => ""}, token)
      |> json_body(200)

    assert body["data"]["annotation"]["company"] == nil
    assert body["data"]["annotation"]["job_title"] == "Eng"

    assert Repo.aggregate(
             from(n in AccountAnnotation, where: n.account_id == ^account.id),
             :count
           ) == 1
  end

  test "422 for an unknown institution or a bad country, 404 for an unknown account, 401 without a token",
       %{token: token} do
    account = Factory.insert(:account, email: "note-bad@example.com")

    assert admin_request(
             :put,
             "/users/#{account.id}/annotation",
             %{"institution_id" => Ecto.UUID.generate()},
             token
           )
           |> json_body(422)
           |> get_in(["details", "institution_id"]) == ["does not exist"]

    assert admin_request(
             :put,
             "/users/#{account.id}/annotation",
             %{"country" => "Argentina"},
             token
           )
           |> json_body(422)
           |> get_in(["details", "country"]) == ["must be a two-letter ISO code"]

    assert admin_request(
             :put,
             "/users/#{Ecto.UUID.generate()}/annotation",
             %{"company" => "x"},
             token
           )
           |> json_body(404)
           |> Map.get("error") == "not_found"

    assert admin_request(:put, "/users/#{account.id}/annotation", %{"company" => "x"})
           |> json_body(401)
           |> Map.get("error") == "missing_token"
  end
end
