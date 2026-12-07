defmodule StabileoMarketing.Controllers.SpendControllerTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Workers.MetaSpendSync
  alias StabileoRepo.Schemas.{AdminAction, AdSpend}

  setup do
    admin = Factory.insert(:admin)
    %{token: admin_log_in(admin)}
  end

  @manual %{"channel" => "google", "campaign" => "Search AR", "day_from" => "2026-11-01", "day_to" => "2026-11-30", "amount" => "250.00", "currency" => "usd"}

  test "POST /spend records a manual line and the audit log; GET lists it; DELETE removes it", %{token: token} do
    data = admin_request(:post, "/spend", @manual, token) |> json_body(201) |> Map.fetch!("data")

    assert Enum.sort(Map.keys(data)) == ~w(ad ad_set amount campaign channel clicks currency day_from day_to id impressions inserted_at source)
    assert data["source"] == "manual"
    assert data["currency"] == "USD"
    assert data["ad_set"] == nil
    assert Repo.get_by!(AdminAction, action: "ad_spend.create").target_id == data["id"]

    listed = admin_request(:get, "/spend", %{"search" => "search ar"}, token) |> json_body(200)
    assert [%{"id" => id}] = listed["data"]
    assert id == data["id"]

    assert admin_request(:delete, "/spend/#{id}", %{}, token) |> json_body(200)
    assert Repo.get(AdSpend, id) == nil
  end

  test "422 for a bad line, 404 for an unknown one, 401 without an admin token", %{token: token} do
    body = admin_request(:post, "/spend", %{@manual | "amount" => "-5"}, token) |> json_body(422)
    assert body["error"] == "validation_error"
    assert Map.has_key?(body["details"], "amount")

    assert admin_request(:delete, "/spend/#{Ecto.UUID.generate()}", %{}, token) |> json_body(404) |> Map.get("error") == "not_found"
    assert admin_request(:get, "/spend") |> json_body(401) |> Map.get("error") == "missing_token"
  end

  test "POST /spend/import reads an export and answers how many lines it wrote", %{token: token} do
    csv = "Campaign name,Ad set name,Ad name,Amount spent (USD),Reporting starts,Reporting ends\nLaunch,Students,Video A,12.34,2026-11-01,2026-11-01\n"

    assert admin_request(:post, "/spend/import", %{"csv" => csv}, token) |> json_body(200) == %{"data" => %{"lines" => 1}}
    assert [%AdSpend{source: "import", channel: "meta", ad: "Video A"}] = Repo.all(AdSpend)

    body = admin_request(:post, "/spend/import", %{"csv" => "nonsense"}, token) |> json_body(422)
    assert [_] = body["details"]["csv"]
  end

  test "POST /spend/sync queues the Meta sync, or says what is missing", %{token: token} do
    body = admin_request(:post, "/spend/sync", %{}, token) |> json_body(422)
    assert body["details"]["meta_ads"] == ["META_ADS_ACCOUNT_ID and a token are not set"]

    configure(%{"meta_ads_account_id" => "42", "meta_ads_access_token" => "EAAB-ads"})
    assert admin_request(:post, "/spend/sync", %{"days" => "60"}, token) |> json_body(202) == %{"data" => %{"queued" => true, "days" => 60}}
    assert_enqueued(worker: MetaSpendSync, args: %{"days" => 60})

    assert admin_request(:post, "/spend/sync", %{"days" => "30"}, token) |> json_body(202) == %{"data" => %{"queued" => true, "days" => 30}}
    assert [%Oban.Job{args: %{"days" => 60}}] = all_enqueued(worker: MetaSpendSync)

    assert admin_request(:post, "/spend/sync", %{"days" => "999"}, token) |> json_body(422) |> get_in(["details", "days"]) == ["must be a whole number from 1 to 400"]
  end
end
