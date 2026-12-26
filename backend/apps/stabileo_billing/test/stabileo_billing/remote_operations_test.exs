defmodule StabileoBilling.RemoteOperationsTest do
  @moduledoc """
  What the person asks Paddle to do, against a remote double that keeps its own state and counts
  what it did: Paddle does it and the answer is lost, Paddle fails after doing it, the person
  clicks again, a tab asks for someone else's receipt. Stabileo never reports a success it did
  not see, never changes its own copy from a request alone, and lets the notification settle it.
  Notifications that are not Paddle's are refused before anything is written.
  """

  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoBilling.Paddle.Signature
  alias StabileoRepo.Schemas.{BillingEvent, BillingSubscription, BillingTransaction}

  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    use_provider("paddle")
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])
    on_exit(fn -> StabileoRepo.Clock.reset() end)
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_ro_pro")
    customer(account, "ctm_ro")
    order = order(account, pro)

    {:ok, _} =
      notify(
        "subscription.created",
        sub("sub_ro", "ctm_ro",
          price: "pri_ro_pro",
          period: @period,
          updated_at: ~U[2026-12-21 04:30:52Z]
        )
      )

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_ro",
          customer: "ctm_ro",
          sub: "sub_ro",
          items: [item("pri_ro_pro", pro)],
          period: @period,
          order: order,
          updated_at: ~U[2026-12-21 04:30:52Z],
          billed_at: ~U[2026-12-21 04:30:51Z]
        )
      )

    {:ok, remote} = start_supervised({Agent, fn -> %{scheduled: nil, calls: []} end})
    {:ok, account: account, token: log_in(account), remote: remote}
  end

  defp snapshot(scheduled, at),
    do:
      sub("sub_ro", "ctm_ro",
        price: "pri_ro_pro",
        period: @period,
        scheduled: scheduled,
        updated_at: at
      )

  @ending %{"action" => "cancel", "effective_at" => "2027-01-21T04:30:51Z", "resume_at" => nil}

  defp applied(state, :post, "/subscriptions/sub_ro/cancel"), do: %{state | scheduled: @ending}
  defp applied(state, :patch, "/subscriptions/sub_ro"), do: %{state | scheduled: nil}
  defp applied(state, _method, _path), do: state

  defp paddle(remote, answer) do
    StabileoBilling.HttpStub.put(fn method, path, _body ->
      Agent.update(remote, &applied(%{&1 | calls: &1.calls ++ [{method, path}]}, method, path))

      state = Agent.get(remote, & &1)
      answer.(method, path, state)
    end)
  end

  defp answered(_method, _path, state),
    do: {:ok, 200, %{"data" => snapshot(state.scheduled, DateTime.utc_now())}}

  defp local, do: Repo.get_by!(BillingSubscription, external_id: "sub_ro")

  describe "cancel and keep my plan" do
    test "answered: the server's copy changes only with Paddle's answer, one call", %{
      token: token,
      remote: remote
    } do
      paddle(remote, &answered/3)
      body = json_body(request(:post, "/subscription/cancel", %{}, token), 200)["data"]
      assert body["cancel_at_period_end"] == true
      assert local().cancel_at_period_end
      assert length(Agent.get(remote, & &1.calls)) == 1

      body = json_body(request(:post, "/subscription/reactivate", %{}, token), 200)["data"]
      assert body["cancel_at_period_end"] == false
      refute local().cancel_at_period_end
    end

    test "Paddle cancels but the answer is lost: 502, nothing changed here, the notification settles it, a second click is harmless",
         %{token: token, remote: remote} do
      paddle(remote, fn _m, _p, _s -> {:error, :timeout} end)

      assert json_body(request(:post, "/subscription/cancel", %{}, token), 502)["error"] ==
               "billing_provider_error"

      assert Agent.get(remote, & &1.scheduled) == @ending
      refute local().cancel_at_period_end

      {:ok, :processed} =
        notify("subscription.updated", snapshot(@ending, ~U[2026-12-21 05:01:00Z]))

      assert local().cancel_at_period_end

      paddle(remote, &answered/3)
      body = json_body(request(:post, "/subscription/cancel", %{}, token), 200)["data"]
      assert body["cancel_at_period_end"] == true
      assert Agent.get(remote, & &1.scheduled) == @ending
    end

    test "Paddle fails after keeping the plan: 502, the old copy stays until the notification", %{
      token: token,
      remote: remote
    } do
      {:ok, :processed} =
        notify("subscription.updated", snapshot(@ending, ~U[2026-12-21 05:01:00Z]))

      Agent.update(remote, &%{&1 | scheduled: @ending})
      paddle(remote, fn _m, _p, _s -> {:ok, 500, %{"error" => %{"code" => "internal_error"}}} end)

      assert json_body(request(:post, "/subscription/reactivate", %{}, token), 502)["error"] ==
               "billing_provider_error"

      assert Agent.get(remote, & &1.scheduled) == nil
      assert local().cancel_at_period_end

      {:ok, :processed} = notify("subscription.updated", snapshot(nil, ~U[2026-12-21 05:02:00Z]))
      refute local().cancel_at_period_end
      assert local().current_period_end == ~U[2027-01-21 04:30:51Z]
    end

    test "a late answer older than what the server holds never undoes it", %{
      token: token,
      remote: remote
    } do
      {:ok, :processed} = notify("subscription.updated", snapshot(nil, ~U[2026-12-21 06:00:00Z]))

      paddle(remote, fn _m, _p, _s ->
        {:ok, 200, %{"data" => snapshot(@ending, ~U[2026-12-21 05:30:00Z])}}
      end)

      json_body(request(:post, "/subscription/cancel", %{}, token), 200)
      refute local().cancel_at_period_end
    end
  end

  describe "opening a checkout" do
    test "Paddle creates the transaction but the answer is lost: 502, no order kept, the next try opens one payable checkout" do
      StabileoBilling.DataCase.lab_top_ups()
      buyer = Factory.insert(:account)
      customer(buyer, "ctm_ro_buyer")
      pack = price("credits_500") |> link_price("pri_ro_500")
      {:ok, created} = start_supervised({Agent, fn -> [] end}, id: :created)

      StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
        Agent.update(created, &["txn_ro_lost" | &1])
        {:error, :timeout}
      end)

      assert json_body(request(:post, "/checkout", %{"price_id" => pack.id}, log_in(buyer)), 502)[
               "error"
             ] == "billing_provider_error"

      assert Repo.aggregate(
               from(o in StabileoRepo.Schemas.BillingOrder, where: o.account_id == ^buyer.id),
               :count
             ) == 0

      StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
        Agent.update(created, &["txn_ro_ok" | &1])

        {:ok, 201,
         %{"data" => %{"id" => "txn_ro_ok", "checkout" => %{"url" => "https://example.test/pay"}}}}
      end)

      body =
        json_body(request(:post, "/checkout", %{"price_id" => pack.id}, log_in(buyer)), 201)[
          "data"
        ]

      assert body["order"]["external_id"] == "txn_ro_ok"
      assert Agent.get(created, &Enum.reverse/1) == ["txn_ro_lost", "txn_ro_ok"]
      assert StabileoAi.Ledger.balance(buyer.id, "test") == 0
    end
  end

  describe "receipts and portal belong to their owner" do
    test "a receipt of someone else's payment is 404 and Paddle is never asked", %{remote: remote} do
      paddle(remote, fn _m, _p, _s ->
        {:ok, 200, %{"data" => %{"url" => "https://example.test/invoice.pdf"}}}
      end)

      intruder = Factory.insert(:account)
      txn = Repo.get_by!(BillingTransaction, external_id: "txn_ro")

      assert json_body(
               request(:get, "/transactions/#{txn.id}/receipt", %{}, log_in(intruder)),
               404
             )["error"] == "not_found"

      assert Agent.get(remote, & &1.calls) == []
    end

    test "the owner's receipt names their own transaction", %{token: token, remote: remote} do
      paddle(remote, fn :get, "/transactions/txn_ro/invoice", _s ->
        {:ok, 200, %{"data" => %{"url" => "https://example.test/invoice.pdf"}}}
      end)

      txn = Repo.get_by!(BillingTransaction, external_id: "txn_ro")

      assert json_body(request(:get, "/transactions/#{txn.id}/receipt", %{}, token), 200)["data"][
               "url"
             ] == "https://example.test/invoice.pdf"

      assert Agent.get(remote, & &1.calls) == [{:get, "/transactions/txn_ro/invoice"}]
    end

    test "someone without purchases gets no portal, and Paddle is never asked", %{remote: remote} do
      paddle(remote, &answered/3)
      intruder = Factory.insert(:account)

      assert json_body(request(:get, "/portal", %{}, log_in(intruder)), 404)["error"] ==
               "billing_no_customer"

      assert Agent.get(remote, & &1.calls) == []
    end
  end

  describe "notifications that are not Paddle's" do
    defp post_webhook(raw, headers) do
      Enum.reduce(headers, Plug.Test.conn(:post, "/webhooks/paddle", raw), fn {k, v}, conn ->
        Plug.Conn.put_req_header(conn, k, v)
      end)
      |> Plug.Conn.put_private(:raw_body, raw)
      |> Plug.Conn.put_req_header("content-type", "application/json")
      |> StabileoBilling.Router.call(StabileoBilling.Router.init([]))
    end

    defp writes,
      do:
        {Repo.aggregate(BillingEvent, :count), Repo.aggregate(Oban.Job, :count),
         Repo.aggregate(StabileoRepo.Schemas.AiLedgerEntry, :count)}

    test "missing, malformed, wrong-secret, altered and out-of-window signatures: 400, nothing written" do
      before = writes()

      raw =
        Jason.encode!(%{
          "event_id" => "evt_forged",
          "event_type" => "transaction.completed",
          "occurred_at" => "2026-12-21T05:00:00Z",
          "data" => %{"id" => "txn_forged"}
        })

      now = System.system_time(:second)

      for headers <- [
            [],
            [{"paddle-signature", "garbage"}],
            [{"paddle-signature", Signature.header("pdl_ntfset_other_secret", now, raw)}],
            [{"paddle-signature", Signature.header(secret(), now - 3_600, raw)}],
            [{"paddle-signature", Signature.header(secret(), now + 3_600, raw)}]
          ] do
        assert json_body(post_webhook(raw, headers), 400)["error"] == "invalid_signature",
               inspect(headers)
      end

      signed_for_other_body = Signature.header(secret(), now, raw <> " ")

      assert json_body(post_webhook(raw, [{"paddle-signature", signed_for_other_body}]), 400)[
               "error"
             ] == "invalid_signature"

      assert writes() == before
    end

    test "a genuine one is stored with its job and answered 200 before anything is applied" do
      before = writes()

      raw =
        Jason.encode!(%{
          "event_id" => "evt_real",
          "event_type" => "transaction.updated",
          "occurred_at" => "2026-12-21T05:00:00Z",
          "data" => %{"id" => "txn_ro"}
        })

      conn =
        post_webhook(raw, [
          {"paddle-signature", Signature.header(secret(), System.system_time(:second), raw)}
        ])

      assert conn.status == 200
      {events, jobs, ledger} = before
      assert writes() == {events + 1, jobs + 1, ledger}
    end
  end
end
