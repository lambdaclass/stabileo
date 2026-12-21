defmodule StabileoBilling.ReconcileEdgesTest do
  @moduledoc """
  Reconciliation against an event log that misbehaves: pages that overlap, a cursor the provider
  never moves past, an empty page that claims more, a timeout, a crash while applying an event
  and the run after it. A run that did not reach the end of the log never reports itself
  complete, and nothing is granted twice however the runs are cut.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{HttpStub, Reconcile}
  alias StabileoBilling.Providers.Paddle
  alias StabileoRepo.Schemas.BillingSyncCursor

  setup do
    use_provider("paddle")
    pack = price("credits_500") |> link_price("pri_re_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_re")
    {:ok, pack: pack, account: account}
  end

  defp log(account, pack, n) do
    for i <- 1..n do
      at = DateTime.add(days(-2), i * 60)
      order = order(account, pack, "credit_pack")

      %{
        "event_id" => "evt_re_" <> String.pad_leading(Integer.to_string(i), 4, "0"),
        "event_type" => "transaction.completed",
        "occurred_at" => iso(at),
        "data" =>
          txn(
            id: "txn_re_#{i}",
            customer: "ctm_re",
            order: order,
            items: [item("pri_re_pack", pack)],
            updated_at: at,
            billed_at: at
          )
      }
    end
  end

  defp serve(pager) do
    HttpStub.put(fn :get, path, _ ->
      %URI{path: route, query: query} = URI.parse(path)
      params = URI.decode_query(query || "")

      case route do
        "/events" ->
          pager.(params)

        "/transactions" ->
          {:ok, 200, %{"data" => [], "meta" => %{"pagination" => %{"has_more" => false}}}}
      end
    end)
  end

  defp page(data, more),
    do: {:ok, 200, %{"data" => data, "meta" => %{"pagination" => %{"has_more" => more}}}}

  defp after_cursor(events, params),
    do: if(a = params["after"], do: Enum.drop_while(events, &(&1["event_id"] <= a)), else: events)

  defp events_cursor,
    do: Repo.get_by!(BillingSyncCursor, provider: "paddle", mode: "test", resource: "events")

  test "overlapping pages: the event repeated at the start of the next page is applied once", %{
    account: a,
    pack: pack
  } do
    events = log(a, pack, 6)

    serve(fn params ->
      rest = after_cursor(events, params)
      back = Enum.find_index(events, &(&1 == hd(rest ++ [nil]))) || 0
      overlap = if params["after"], do: [Enum.at(events, max(back - 1, 0))], else: []
      data = overlap ++ Enum.take(rest, 2)
      page(data, length(rest) > 2)
    end)

    {:ok, report} = Reconcile.run(Paddle, max_pages: 10)
    assert report.events.complete == true
    assert Ledger.balance(a.id, "test") == credits(6 * 500)
    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)
    assert Ledger.balance(a.id, "test") == credits(6 * 500)
  end

  test "a provider that never moves past the cursor stops the run as not advancing, not complete",
       %{account: a, pack: pack} do
    events = log(a, pack, 3)
    serve(fn _params -> page(Enum.take(events, 2), true) end)

    {:ok, report} = Reconcile.run(Paddle, max_pages: 50)
    assert report.events.complete == false
    assert report.events.error =~ "cursor_not_advancing"
    assert events_cursor().last_error =~ "cursor_not_advancing"
    assert events_cursor().pages <= 2
    assert Ledger.balance(a.id, "test") == credits(1_000)
  end

  test "an empty page that claims more stops the run as not advancing" do
    serve(fn _params -> page([], true) end)
    {:ok, report} = Reconcile.run(Paddle, max_pages: 50)
    assert report.events.complete == false
    assert report.events.error =~ "cursor_not_advancing"
  end

  test "a timeout stops the run with its error; the next run finishes, nothing twice", %{
    account: a,
    pack: pack
  } do
    events = log(a, pack, 4)
    {:ok, calls} = start_supervised({Agent, fn -> 0 end})

    serve(fn params ->
      n = Agent.get_and_update(calls, &{&1 + 1, &1 + 1})
      rest = after_cursor(events, params)
      if n == 2, do: {:error, :timeout}, else: page(Enum.take(rest, 2), length(rest) > 2)
    end)

    {:ok, first} = Reconcile.run(Paddle, max_pages: 10)
    assert first.events.complete == false and first.events.error =~ "timeout"
    assert Ledger.balance(a.id, "test") == credits(1_000)

    {:ok, second} = Reconcile.run(Paddle, max_pages: 10)
    assert second.events.complete == true
    assert Ledger.balance(a.id, "test") == credits(2_000)
  end

  test "a crash while applying events: the log is read, the report says three wait, their retries apply them once",
       %{account: a, pack: pack} do
    events = log(a, pack, 3)

    serve(fn params ->
      rest = after_cursor(events, params)
      page(Enum.take(rest, 3), length(rest) > 3)
    end)

    Application.put_env(:stabileo_billing, :faults, %{after_transaction_row: :raise})
    on_exit(fn -> Application.delete_env(:stabileo_billing, :faults) end)
    {:ok, first} = Reconcile.run(Paddle, max_pages: 10)
    Application.delete_env(:stabileo_billing, :faults)

    assert first.events.complete == true
    assert first.events_waiting == 3 and first.events_given_up == 0
    assert Ledger.balance(a.id, "test") == 0

    for id <-
          Repo.all(
            from(e in StabileoRepo.Schemas.BillingEvent,
              where: e.status == "failed",
              select: e.id
            )
          ),
        do: StabileoBilling.Events.process(id)

    assert Ledger.balance(a.id, "test") == credits(1_500)
    {:ok, third} = Reconcile.run(Paddle, max_pages: 10)
    assert third.events.complete == true and third.events.applied == 0
    assert third.events_waiting == 0
    assert Ledger.balance(a.id, "test") == credits(1_500)
  end

  test "a run cut by the page cap reports how far it got and is not complete", %{
    account: a,
    pack: pack
  } do
    events = log(a, pack, 5)

    serve(fn params ->
      rest = after_cursor(events, params)
      page(Enum.take(rest, 1), length(rest) > 1)
    end)

    {:ok, report} = Reconcile.run(Paddle, max_pages: 2)
    assert report.events.complete == false
    assert report.events.read == 2
    assert report.events.cursor == "evt_re_0002"
  end
end
