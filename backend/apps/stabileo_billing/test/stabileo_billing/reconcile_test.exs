defmodule StabileoBilling.ReconcileTest do
  @moduledoc """
  Reconciliation against Paddle's event log after notifications were lost: outages of days, long
  pagination, a page that comes back wrong, server errors and rate limits. Runs resume where the
  last stopped and never change a balance twice.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{HttpStub, Reconcile}
  alias StabileoBilling.Providers.Paddle
  alias StabileoRepo.Schemas.{AiLedgerEntry, BillingIssue, BillingSyncCursor, BillingTransaction}

  setup do
    use_provider("paddle")
    pack = price("credits_500") |> link_price("pri_pack")
    account = Factory.insert(:account)
    customer(account, "ctm_r")
    {:ok, pack: pack, account: account}
  end

  defp log(account, pack, n, days_back) do
    for i <- 1..n do
      at = DateTime.add(days(-days_back), div(i * days_back * 86_400, n))
      order = order(account, pack, "credit_pack")
      id = "txn_r_#{i}"

      data =
        txn(
          id: id,
          customer: "ctm_r",
          order: order,
          items: [item("pri_pack", pack)],
          updated_at: at,
          billed_at: at
        )

      %{
        "event_id" => "evt_" <> String.pad_leading(Integer.to_string(i), 6, "0"),
        "event_type" => "transaction.completed",
        "occurred_at" => iso(at),
        "notification_id" => "ntf_r_#{i}",
        "data" => data
      }
    end
  end

  defp serve(events, faults \\ %{}) do
    calls = :counters.new(1, [])

    HttpStub.put(fn :get, path, _ ->
      :counters.add(calls, 1, 1)
      call = :counters.get(calls, 1)
      %URI{path: route, query: query} = URI.parse(path)
      params = URI.decode_query(query || "")

      case {route, Map.get(faults, call)} do
        {_, fault} when not is_nil(fault) ->
          fault

        {"/events", nil} ->
          {:ok, 200, page(events, params)}

        {"/transactions", nil} ->
          {:ok, 200, %{"data" => [], "meta" => %{"pagination" => %{"has_more" => false}}}}
      end
    end)

    calls
  end

  defp page(events, params) do
    per_page = String.to_integer(params["per_page"] || "50")

    rest =
      if after_id = params["after"],
        do: Enum.drop_while(events, &(&1["event_id"] <= after_id)),
        else: events

    data = Enum.take(rest, per_page)

    %{
      "data" => data,
      "meta" => %{
        "pagination" => %{"has_more" => length(rest) > per_page, "per_page" => per_page}
      }
    }
  end

  defp grants(account),
    do:
      Repo.aggregate(
        from(e in AiLedgerEntry, where: e.account_id == ^account.id and e.kind == "purchase"),
        :count
      )

  defp cursor(resource),
    do: Repo.get_by(BillingSyncCursor, provider: "paddle", mode: "test", resource: resource)

  for {days, n} <- [{1, 12}, {3, 36}, {7, 84}, {30, 420}] do
    @days days
    @n n
    test "an outage of #{days} days (#{n} payments) is recovered once, however often reconciliation runs",
         %{account: account, pack: pack} do
      serve(log(account, pack, @n, @days))

      {:ok, report} = Reconcile.run(Paddle, max_pages: 100)
      assert report.events.applied == @n
      assert report.events.complete
      assert Ledger.balance(account.id, "test") == credits(500 * @n)

      for _ <- 1..2 do
        {:ok, again} = Reconcile.run(Paddle, max_pages: 100)
        assert again.events.applied == 0
      end

      assert grants(account) == @n
      assert Ledger.balance(account.id, "test") == credits(500 * @n)
      assert Repo.aggregate(BillingTransaction, :count) == @n
    end
  end

  test "a run that hits the page cap is not complete, and the next one carries on from its cursor",
       %{account: account, pack: pack} do
    serve(log(account, pack, 450, 30))

    {:ok, first} = Reconcile.run(Paddle, max_pages: 1)
    refute first.events.complete
    assert first.events.applied == 200
    assert cursor("events").cursor == "evt_000200"
    refute cursor("events").complete

    {:ok, second} = Reconcile.run(Paddle, max_pages: 1)
    assert second.events.applied == 200
    {:ok, third} = Reconcile.run(Paddle, max_pages: 1)
    assert third.events.applied == 50
    assert third.events.complete
    assert grants(account) == 450
  end

  test "a server error mid-way keeps what was applied; the next run resumes after it", %{
    account: account,
    pack: pack
  } do
    events = log(account, pack, 450, 7)
    serve(events, %{2 => {:ok, 503, %{"error" => %{"code" => "service_unavailable"}}}})

    {:ok, first} = Reconcile.run(Paddle, max_pages: 10)
    refute first.events.complete
    assert first.events.applied == 200
    assert cursor("events").last_error =~ "503"

    serve(events)
    {:ok, second} = Reconcile.run(Paddle, max_pages: 10)
    assert second.events.complete
    assert grants(account) == 450
    assert cursor("events").last_error == nil
  end

  test "a page that comes back without data is an error, never the end of the log", %{
    account: account,
    pack: pack
  } do
    events = log(account, pack, 300, 3)
    serve(events, %{2 => {:ok, 200, %{"meta" => %{}}}})

    {:ok, first} = Reconcile.run(Paddle, max_pages: 10)
    refute first.events.complete
    assert grants(account) == 200

    serve(events)
    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)
    assert grants(account) == 300
  end

  test "a rate limit stops the run and is honoured until its time passes", %{
    account: account,
    pack: pack
  } do
    events = log(account, pack, 250, 3)

    serve(events, %{
      2 => {:ok, 429, %{"error" => %{"code" => "too_many_requests"}, "retry_after" => 30}}
    })

    {:ok, first} = Reconcile.run(Paddle, max_pages: 10)
    refute first.events.complete
    retry = cursor("events").retry_after
    assert DateTime.diff(retry, DateTime.utc_now()) in 25..31

    serve(events)
    flush()
    {:ok, waiting} = Reconcile.run(Paddle, max_pages: 10)
    assert waiting.events.waiting_until
    assert grants(account) == 200
    assert for({:paddle_request, :get, "/events" <> _, _, _} <- flush(), do: 1) == []

    Repo.update_all(BillingSyncCursor, set: [retry_after: DateTime.add(DateTime.utc_now(), -1)])
    {:ok, resumed} = Reconcile.run(Paddle, max_pages: 10)
    assert resumed.events.complete
    assert grants(account) == 250
  end

  test "refunds and chargebacks found in the log are applied once, after their payment", %{
    account: account,
    pack: pack
  } do
    [payment] = log(account, pack, 1, 1)
    txn_id = payment["data"]["id"]

    adjustments =
      [
        {"evt_000002", adjustment("adj_r_1", txn_id, amount: 250, customer: "ctm_r")},
        {"evt_000003",
         adjustment("adj_r_2", txn_id,
           amount: 750,
           action: "chargeback",
           type: "full",
           customer: "ctm_r"
         )}
      ]
      |> Enum.map(fn {id, data} ->
        %{
          "event_id" => id,
          "event_type" => "adjustment.created",
          "occurred_at" => iso(DateTime.utc_now()),
          "data" => data
        }
      end)

    serve(Enum.reverse(adjustments) |> Enum.sort_by(& &1["event_id"]) |> then(&[payment | &1]))

    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)
    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)
    assert Ledger.balance(account.id, "test") == 0
    row = Repo.get_by!(BillingTransaction, external_id: txn_id)
    assert row.credits_reversed_micros == credits(500)
  end

  test "the events request follows Paddle's paging: ascending ids, 200 a page, after the cursor",
       %{
         account: account,
         pack: pack
       } do
    serve(log(account, pack, 3, 1))
    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)
    assert_received {:paddle_request, :get, "/events?" <> first, nil, _}
    assert URI.decode_query(first) == %{"order_by" => "id[ASC]", "per_page" => "200"}

    {:ok, _} = Reconcile.run(Paddle, max_pages: 10)

    events =
      for {:paddle_request, :get, "/events?" <> q, _, _} <- flush(), do: URI.decode_query(q)

    assert %{"after" => "evt_000003"} = List.last(events)
  end

  defp flush do
    receive do
      message -> [message | flush()]
    after
      0 -> []
    end
  end

  describe "a check that keeps failing" do
    defp stalled(status \\ "open") do
      Repo.all(
        from(i in BillingIssue,
          where: i.kind == "reconciliation_stalled" and i.status == ^status,
          order_by: i.external_id
        )
      )
    end

    test "is raised on the second failure in a row, once, and closes itself when it recovers" do
      HttpStub.put(fn _, _, _ -> {:ok, 503, %{}} end)

      {:ok, _} = Reconcile.run()
      assert stalled() == []

      for _ <- 1..2, do: {:ok, _} = Reconcile.run()
      assert [events, transactions] = stalled()
      assert events.external_id == "events" and transactions.external_id == "transactions"
      assert events.details["error"] =~ "503"

      serve([])
      {:ok, _} = Reconcile.run()
      assert stalled() == []

      assert [%{resolution_note: "Recovered without intervention", resolved_by_id: nil}, _] =
               stalled("resolved")
    end

    test "names the subscriptions that cannot be read" do
      notify(
        "subscription.created",
        sub("sub_gone", "ctm_r", price: "pri_x", period: {days(-1), days(29)})
      )

      HttpStub.put(fn
        :get, "/subscriptions/" <> _, _ -> {:ok, 404, %{}}
        :get, _, _ -> {:ok, 200, page([], %{})}
      end)

      for _ <- 1..2, do: {:ok, _} = Reconcile.run()
      assert [%{external_id: "subscriptions", details: %{"error" => error}}] = stalled()
      assert error =~ "sub_gone"
    end

    test "billing on with a provider that is not configured is raised" do
      use_provider(nil)
      assert {:ok, %{skipped: true}} = Reconcile.run()
      assert [%{external_id: "provider"}] = stalled()

      {:ok, _} = StabileoRepo.Features.set_billing_enabled(false)
      Repo.delete_all(BillingIssue)
      assert {:ok, %{skipped: true}} = Reconcile.run()
      assert stalled() == []
    end

    test "a run that breaks is raised and still fails" do
      HttpStub.put(fn _, _, _ -> raise "boom" end)
      assert_raise RuntimeError, "boom", fn -> Reconcile.run() end
      assert [%{external_id: "run", details: %{"error" => "boom"}}] = stalled()
    end
  end
end
