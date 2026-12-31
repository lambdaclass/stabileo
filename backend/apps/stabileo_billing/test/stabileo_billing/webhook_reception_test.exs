defmodule StabileoBilling.WebhookReceptionTest do
  @moduledoc """
  A notification is answered only once it and its job are stored, never after slow work: applying
  and asking the provider again happen in the job. A notification that could not be stored is not
  confirmed. Repeated and concurrent deliveries store one event and apply it once.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Events, HttpStub}
  alias StabileoBilling.Paddle.Signature
  alias StabileoBilling.Workers.ProcessEvent
  alias StabileoRepo.Schemas.{BillingEvent, BillingTransaction}

  setup do
    use_provider("paddle")
    pack = price("credits_500") |> link_price("pri_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_wh")
    {:ok, pack: pack, account: account}
  end

  defp raw(type, data, id),
    do:
      Jason.encode!(%{
        "event_id" => id,
        "event_type" => type,
        "occurred_at" => DateTime.to_iso8601(DateTime.utc_now()),
        "notification_id" => "ntf_" <> id,
        "data" => data
      })

  defp deliver_http(raw),
    do:
      Events.receive_notification("paddle", raw, [
        {"paddle-signature", Signature.header(secret(), System.system_time(:second), raw)}
      ])

  defp pack_event(account, pack, id, extra \\ []) do
    order = order(account, pack, "credit_pack")

    raw(
      "transaction.completed",
      txn(
        Keyword.merge(
          [id: "txn_" <> id, customer: "ctm_wh", order: order, items: [item("pri_pack", pack)]],
          extra
        )
      ),
      "evt_" <> id
    )
  end

  defp run_jobs do
    for %{args: args} <- all_enqueued(worker: ProcessEvent), do: perform_job(ProcessEvent, args)
  end

  test "receiving stores the event and its job and applies nothing; the job applies it, once", %{
    account: account,
    pack: pack
  } do
    assert {:ok, :queued} = deliver_http(pack_event(account, pack, "wh1"))
    event = Repo.get_by!(BillingEvent, external_id: "evt_wh1")
    assert event.status == "received"
    assert Ledger.balance(account.id, "test") == 0
    assert_enqueued(worker: ProcessEvent, args: %{"event_id" => event.id})

    run_jobs()
    assert Repo.reload!(event).status == "processed"
    assert Ledger.balance(account.id, "test") == credits(500)
    assert :ok = perform_job(ProcessEvent, %{"event_id" => event.id})
    assert Ledger.balance(account.id, "test") == credits(500)
  end

  test "a slow provider never delays the answer: asking it again happens in the job", %{
    account: account,
    pack: pack
  } do
    HttpStub.put(fn :get, "/transactions/txn_wh2?include=address", _ ->
      Process.sleep(1_500)
      {:ok, 200, %{"data" => %{}}}
    end)

    incomplete =
      pack_event(account, pack, "wh2")
      |> Jason.decode!()
      |> put_in(["data", "billed_at"], nil)
      |> Jason.encode!()

    {micros, {:ok, :queued}} = :timer.tc(fn -> deliver_http(incomplete) end)
    assert micros < 500_000
    refute_received {:paddle_request, _, _, _, _}

    {slow, _} = :timer.tc(&run_jobs/0)
    assert slow >= 1_500_000
    assert_received {:paddle_request, :get, "/transactions/txn_wh2?include=address", _, _}
  end

  test "a notification that could not be stored is not confirmed and leaves no job", %{
    account: account,
    pack: pack
  } do
    Application.put_env(:stabileo_billing, :faults, %{event_store: :raise})
    on_exit(fn -> Application.delete_env(:stabileo_billing, :faults) end)

    assert {:error, :not_stored} = deliver_http(pack_event(account, pack, "wh3"))
    assert Repo.all(BillingEvent) == []
    refute_enqueued(worker: ProcessEvent)

    Application.delete_env(:stabileo_billing, :faults)
    assert {:ok, :queued} = deliver_http(pack_event(account, pack, "wh3b"))
  end

  test "deliveries repeated before and after applying: one event, one job waiting, applied once",
       %{
         account: account,
         pack: pack
       } do
    data = pack_event(account, pack, "wh4")
    for _ <- 1..3, do: assert({:ok, :queued} = deliver_http(data))
    event = Repo.get_by!(BillingEvent, external_id: "evt_wh4")
    assert event.deliveries == 3
    assert length(all_enqueued(worker: ProcessEvent)) == 1

    run_jobs()
    assert {:ok, :duplicate} = deliver_http(data)
    assert Repo.reload!(event).deliveries == 4

    assert Repo.get_by!(BillingTransaction, external_id: "txn_wh4").credits_granted_micros ==
             credits(500)
  end

  test "concurrent deliveries and concurrent jobs store one event and grant once", %{
    account: account,
    pack: pack
  } do
    data = pack_event(account, pack, "wh5")
    parent = self()

    receipts =
      for _ <- 1..8 do
        Task.async(fn ->
          Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
          deliver_http(data)
        end)
      end
      |> Enum.map(&Task.await(&1, 15_000))

    assert Enum.all?(receipts, &(&1 == {:ok, :queued}))
    assert [event] = Repo.all(BillingEvent)
    assert event.deliveries == 8

    for _ <- 1..4 do
      Task.async(fn ->
        Ecto.Adapters.SQL.Sandbox.allow(Repo, parent, self())
        Events.process(event.id)
      end)
    end
    |> Enum.map(&Task.await(&1, 15_000))

    assert Ledger.balance(account.id, "test") == credits(500)

    assert Repo.get_by!(BillingTransaction, external_id: "txn_wh5").credits_granted_micros ==
             credits(500)
  end

  test "a job has a time limit, and the provider's client has its own" do
    assert ProcessEvent.timeout(%Oban.Job{}) == 60_000
    source = File.read!(Path.join(__DIR__, "../../lib/stabileo_billing/http_httpc.ex"))
    assert source =~ "timeout: 15_000" and source =~ "connect_timeout: 5_000"
  end
end
