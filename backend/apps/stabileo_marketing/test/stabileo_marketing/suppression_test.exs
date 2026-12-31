defmodule StabileoMarketing.SuppressionTest do
  use StabileoMarketing.ConnCase, async: false

  alias StabileoMarketing.Suppression
  alias StabileoMarketing.Workers.{MetaConversionSender, TikTokConversionSender, XConversionSender}
  alias StabileoRepo.Factory

  defp hash(id), do: :crypto.hash(:sha256, id) |> Base.encode16(case: :lower)

  setup do
    active = Factory.insert(:account, email: "active-sender@example.invalid")
    restricted = Factory.insert(:account, email: "restricted-sender@example.invalid")

    restricted =
      restricted
      |> Ecto.Changeset.change(is_active: false, restricted_at: DateTime.utc_now() |> DateTime.truncate(:second))
      |> Repo.update!()

    %{active: active, restricted: restricted}
  end

  test "only events of an active, unrestricted, existing account may go", %{active: a, restricted: r} do
    gone = hash(Ecto.UUID.generate())

    meta = [
      %{"event_id" => hash(a.id), "user_data" => %{"external_id" => hash(a.id)}},
      %{"event_id" => hash(r.id), "user_data" => %{"external_id" => hash(r.id)}},
      %{"event_id" => gone},
      %{"event_name" => "no identifiers"}
    ]

    assert Suppression.sendable(:meta, meta) == [hd(meta)]

    x = [%{"conversion_id" => "first_save-" <> hash(a.id)}, %{"conversion_id" => hash(r.id)}]
    assert Suppression.sendable(:x, x) == [hd(x)]

    tiktok = [%{"event_id" => "first_save-" <> hash(r.id)}]
    assert Suppression.sendable(:tiktok, tiktok) == []
  end

  test "the accounts of a batch are found through the index", %{active: a} do
    Repo.query!("SET LOCAL enable_seqscan = off")
    event = %{"event_id" => hash(a.id), "user_data" => %{"external_id" => hash(a.id)}}
    ref = make_ref()
    parent = self()

    :telemetry.attach(
      ref,
      [:stabileo_repo, :repo, :query],
      fn _event, _measures, meta, _config -> send(parent, {ref, meta.query, meta.params}) end,
      nil
    )

    assert Suppression.sendable(:meta, [event]) == [event]
    :telemetry.detach(ref)
    assert_received {^ref, sql, params}
    plan = Repo.query!("EXPLAIN " <> sql, params).rows |> List.flatten() |> Enum.join("\n")
    assert plan =~ "accounts_id_hash_index"
  end

  test "a worker sends nothing about a restricted account, and only the others' events of a mixed job",
       %{active: a, restricted: r} do
    configure(%{
      "meta_pixel_id" => "123456789",
      "meta_capi_access_token" => "EAAB-token-0123456789",
      "tiktok_pixel_id" => "CTESTPIXEL0123456789",
      "tiktok_events_access_token" => "tt-token-0123456789",
      "x_pixel_id" => "oka17",
      "x_conversions_access_token" => "x-token-0123456789"
    })

    HttpStub.stub([{"graph.facebook.com", {:ok, %{"events_received" => 1}}}])

    assert {:cancel, :privacy_suppressed} =
             perform_job(MetaConversionSender, %{"events" => [%{"event_id" => hash(r.id)}]})

    assert {:cancel, :privacy_suppressed} =
             perform_job(TikTokConversionSender, %{"events" => [%{"event_id" => hash(r.id)}]})

    assert {:cancel, :privacy_suppressed} =
             perform_job(XConversionSender, %{"conversions" => [%{"conversion_id" => hash(r.id)}]})

    assert HttpStub.requests() == []

    mine = %{"event_id" => hash(a.id)}
    assert :ok = perform_job(MetaConversionSender, %{"events" => [mine, %{"event_id" => hash(r.id)}]})
    assert [request] = HttpStub.requests()
    assert request.body == %{data: [mine]}
  end

  @everything %{
    "meta_pixel_id" => "123456789",
    "meta_capi_access_token" => "EAAB-token-0123456789",
    "tiktok_pixel_id" => "CTESTPIXEL0123456789",
    "tiktok_events_access_token" => "tt-token-0123456789",
    "x_pixel_id" => "oka17",
    "x_conversions_access_token" => "x-token-0123456789",
    "x_sign_up_event_id" => "ol288",
    "x_first_save_event_id" => "ol299",
    "x_activation_event_id" => "ol300"
  }

  test "whatever the producers enqueue, on any platform, the workers recognize: sent while active, not once restricted",
       %{active: account} do
    configure(@everything)
    HttpStub.stub([{"", {:ok, %{"code" => 0}}}])
    {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)

    account =
      account
      |> Ecto.Changeset.change(inserted_at: DateTime.utc_now() |> DateTime.add(-2 * 86_400) |> DateTime.truncate(:second))
      |> Repo.update!()

    attribution = %{"consent" => true, "fbp" => "fb.1.1.1", "ttp" => "2bcDEFgh-ijk_LMN", "twclid" => "26l6412g5p4iyj65a2oic2ayg2"}

    request(:post, "/activity", %{"milestones" => ["first_analysis", "first_save"], "attribution" => attribution}, log_in(account))
    |> json_body(200)

    jobs = Repo.all(Oban.Job)
    kinds = for j <- jobs, e <- j.args["events"] || j.args["conversions"], do: e["event_id"] && (e["conversion_id"] || e["event_id"])
    prefixes = kinds |> Enum.map(&hd(String.split(&1, "-"))) |> Enum.uniq() |> Enum.sort()
    assert prefixes == ["activation", "first_save", "return"]
    assert jobs |> Enum.map(& &1.worker) |> Enum.uniq() |> length() == 3

    perform = fn job -> perform_job(String.to_existing_atom("Elixir." <> job.worker), job.args) end
    for job <- jobs, do: assert({job.worker, perform.(job)} == {job.worker, :ok})
    assert length(HttpStub.requests()) == length(jobs)

    account |> Ecto.Changeset.change(restricted_at: DateTime.utc_now() |> DateTime.truncate(:second)) |> Repo.update!()
    HttpStub.stub([])
    for job <- jobs, do: assert({:cancel, :privacy_suppressed} == perform.(job))
    assert HttpStub.requests() == []
  end
end
