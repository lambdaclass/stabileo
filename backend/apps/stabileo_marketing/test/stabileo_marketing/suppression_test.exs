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
end
