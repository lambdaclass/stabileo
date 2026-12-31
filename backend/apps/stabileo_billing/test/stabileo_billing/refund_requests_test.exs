defmodule StabileoBilling.RefundRequestsTest do
  @moduledoc """
  Refunds staff ask Paddle for, against a remote double that counts the refunds it made: a lost
  answer, a server error after the refund was made, a refusal, a process that died between asking
  and recording, and a second click. No refund is ever asked twice for one intent.
  """

  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.AdminConn
  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoRepo.Schemas.{AdminAction, BillingRefundRequest, BillingTransaction}

  setup do
    use_provider("paddle")
    {:ok, remote} = start_supervised({Agent, fn -> [] end})
    account = Factory.insert(:account)
    pack = price("credits_500") |> link_price("pri_rr_500")
    customer(account, "ctm_rr")
    order = order(account, pack, "credit_pack")

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(id: "txn_rr", customer: "ctm_rr", order: order, items: [item("pri_rr_500", pack)])
      )

    {_admin, token} = admin_token("manager")
    txn = Repo.get_by!(BillingTransaction, external_id: "txn_rr")
    {:ok, account: account, txn: txn, token: token, remote: remote}
  end

  defp made(remote), do: Agent.get(remote, &Enum.reverse/1)

  defp paddle(remote, answer) do
    StabileoBilling.HttpStub.put(fn
      :post, "/adjustments", body ->
        n = length(Agent.get(remote, & &1)) + 1
        id = "adj_rr_#{n}"
        Agent.update(remote, &[%{id: id, body: body} | &1])
        answer.(id, body)

      :get, "/transactions/" <> _, _ ->
        {:ok, 200,
         %{
           "data" => %{
             "id" => "txn_rr",
             "items" => [],
             "details" => %{"line_items" => [%{"id" => "txnitm_rr", "price_id" => "pri_rr_500"}]}
           }
         }}
    end)
  end

  defp pending(id, body),
    do:
      {:ok, 201,
       %{
         "data" => %{
           "id" => id,
           "status" => "pending_approval",
           "action" => "refund",
           "type" => body.type
         }
       }}

  defp ask(txn, token, params, status),
    do:
      json_body(
        admin_request(
          :post,
          "/transactions/#{txn.id}/refunds",
          Map.put_new(params, "reason", "asked by email"),
          token
        ),
        status
      )

  defp requests, do: Repo.all(from(r in BillingRefundRequest, order_by: r.inserted_at))

  defp approve(remote_id, type, amount),
    do:
      notify(
        "adjustment.updated",
        adjustment(remote_id, "txn_rr",
          amount: amount,
          type: type,
          customer: "ctm_rr",
          status: "approved"
        )
      )

  test "a refund is recorded before Paddle is called, sent, then confirmed by its adjustment; credits move once",
       %{txn: txn, token: token, remote: remote, account: a} do
    paddle(remote, &pending/2)
    body = ask(txn, token, %{"type" => "full"}, 202)
    assert body["data"]["adjustment_id"] == "adj_rr_1"

    assert [
             %BillingRefundRequest{
               status: "sent",
               adjustment_external_id: "adj_rr_1",
               type: "full"
             }
           ] = requests()

    assert Ledger.balance(a.id, "test") == credits(500)

    {:ok, :processed} = approve("adj_rr_1", "full", 1_000)
    assert [%BillingRefundRequest{status: "confirmed"}] = requests()
    assert Ledger.balance(a.id, "test") == 0
    assert length(made(remote)) == 1

    actions =
      Repo.all(
        from(x in AdminAction,
          where: like(x.action, "billing.refund%"),
          order_by: [x.inserted_at, x.action],
          select: x.action
        )
      )

    assert actions == ["billing.refund_request", "billing.refund_result"]
  end

  test "Paddle made the refund but the answer was lost: 502 uncertain, a retry is refused without calling Paddle, the adjustment settles it",
       %{txn: txn, token: token, remote: remote, account: a} do
    paddle(remote, fn _id, _body -> {:error, :timeout} end)
    body = ask(txn, token, %{"type" => "full"}, 502)
    assert body["error"] == "billing_refund_uncertain"
    assert [%BillingRefundRequest{status: "uncertain", error: error}] = requests()
    assert error =~ "timeout"

    assert ask(txn, token, %{"type" => "full"}, 409)["error"] == "billing_refund_in_flight"

    assert ask(txn, token, %{"type" => "partial", "amount" => 100}, 409)["error"] ==
             "billing_refund_in_flight"

    assert length(made(remote)) == 1

    {:ok, :processed} = approve("adj_rr_1", "full", 1_000)

    assert [%BillingRefundRequest{status: "confirmed", adjustment_external_id: "adj_rr_1"}] =
             requests()

    assert Ledger.balance(a.id, "test") == 0
    assert length(made(remote)) == 1
  end

  test "a server error after the refund was made is uncertain too, never a success", %{
    txn: txn,
    token: token,
    remote: remote
  } do
    paddle(remote, fn _id, _body ->
      {:ok, 503, %{"error" => %{"code" => "service_unavailable"}}}
    end)

    assert ask(txn, token, %{"type" => "full"}, 502)["error"] == "billing_refund_uncertain"
    assert [%BillingRefundRequest{status: "uncertain"}] = requests()
  end

  test "a refusal is failed and leaves the transaction free for another request", %{
    txn: txn,
    token: token,
    remote: remote
  } do
    paddle(remote, fn _id, _body ->
      {:ok, 400,
       %{"error" => %{"code" => "bad_request", "detail" => "transaction is not refundable yet"}}}
    end)

    body = ask(txn, token, %{"type" => "full"}, 422)

    assert body["error"] == "billing_provider_refused" and
             body["message"] == "transaction is not refundable yet"

    assert [
             %BillingRefundRequest{
               status: "failed",
               error: "400: transaction is not refundable yet"
             }
           ] = requests()

    paddle(remote, &pending/2)
    ask(txn, token, %{"type" => "full"}, 202)
    assert Enum.map(requests(), & &1.status) == ["failed", "sent"]
  end

  test "a process that died between asking and recording leaves the request open: it ages into uncertain, staff settle it not sent, audited",
       %{txn: txn, token: token, remote: remote} do
    paddle(remote, fn _id, _body -> raise "worker killed" end)

    assert_raise RuntimeError, fn ->
      StabileoBilling.Admin.refund(elem(admin_token("manager"), 0), txn.id, %{
        "type" => "full",
        "reason" => "asked by email"
      })
    end

    [row] = requests()
    assert row.status == "requested"
    assert ask(txn, token, %{"type" => "full"}, 409)["error"] == "billing_refund_in_flight"

    Repo.update_all(from(r in BillingRefundRequest, where: r.id == ^row.id),
      set: [inserted_at: DateTime.add(DateTime.utc_now(), -600)]
    )

    assert ask(txn, token, %{"type" => "full"}, 409)["error"] == "billing_refund_in_flight"
    assert Repo.reload!(row).status == "uncertain"

    {_v, viewer} = admin_token("viewer")

    assert json_body(
             admin_request(
               :post,
               "/refund-requests/#{row.id}/settle",
               %{"reason" => "checked Paddle: none"},
               viewer
             ),
             403
           )["error"] == "finance_forbidden"

    assert json_body(admin_request(:post, "/refund-requests/#{row.id}/settle", %{}, token), 422)[
             "details"
           ]["reason"]

    settled =
      json_body(
        admin_request(
          :post,
          "/refund-requests/#{row.id}/settle",
          %{"reason" => "checked Paddle: none"},
          token
        ),
        200
      )["data"]

    assert settled["status"] == "not_sent" and settled["settle_note"] == "checked Paddle: none"

    assert Repo.get_by!(AdminAction, action: "billing.refund_settle").details["reason"] ==
             "checked Paddle: none"

    paddle(remote, &pending/2)
    ask(txn, token, %{"type" => "full"}, 202)
    listed = json_body(admin_request(:get, "/refund-requests", %{}, viewer), 200)["data"]
    assert Enum.map(listed, & &1["status"]) |> Enum.sort() == ["not_sent", "sent"]
    assert hd(listed)["transaction_external_id"] == "txn_rr"
  end

  test "partial refunds count what is pending: a full refund is refused while one waits, and the rest is computed with it",
       %{txn: txn, token: token, remote: remote, account: a} do
    paddle(remote, &pending/2)
    ask(txn, token, %{"type" => "partial", "amount" => 400}, 202)

    assert ask(txn, token, %{"type" => "full"}, 422)["details"]["amount"] == [
             "a full refund is not possible once part of the payment was refunded or is being refunded"
           ]

    assert ask(txn, token, %{"type" => "partial", "amount" => 601}, 422)["details"]["amount"] == [
             "must be no more than what is left to refund"
           ]

    ask(txn, token, %{"type" => "partial", "amount" => 300}, 202)
    {:ok, :processed} = approve("adj_rr_1", "partial", 400)
    {:ok, :processed} = approve("adj_rr_2", "partial", 300)
    assert Enum.map(requests(), & &1.status) == ["confirmed", "confirmed"]
    assert Ledger.balance(a.id, "test") == credits(500) - credits(200) - credits(150)
    assert Repo.reload!(txn).refunded_amount == 700
    assert length(made(remote)) == 2
  end

  test "what is left after a partial refund can be refunded whole, and nothing beyond it",
       %{txn: txn, token: token, remote: remote, account: a} do
    paddle(remote, &pending/2)

    assert ask(txn, token, %{"type" => "partial", "amount" => 1_000}, 422)["details"]["amount"] ==
             ["the whole payment is a full refund"]

    ask(txn, token, %{"type" => "partial", "amount" => 400}, 202)
    {:ok, :processed} = approve("adj_rr_1", "partial", 400)
    ask(txn, token, %{"type" => "partial", "amount" => 600}, 202)
    {:ok, :processed} = approve("adj_rr_2", "partial", 600)

    assert Repo.reload!(txn).refunded_amount == 1_000
    assert Ledger.balance(a.id, "test") == 0
    ask(txn, token, %{"type" => "partial", "amount" => 1}, 422)
    ask(txn, token, %{"type" => "full"}, 422)
    assert length(made(remote)) == 2
  end

  test "the buyer's own refund at Paddle settles while staff ask for another: credits move once and the second is refused",
       %{txn: txn, token: token, remote: remote, account: a} do
    paddle(remote, fn _id, _body ->
      {:ok, 400, %{"error" => %{"code" => "adjustment_transaction_already_refunded"}}}
    end)

    {:ok, _} =
      notify(
        "adjustment.created",
        adjustment("adj_portal", "txn_rr", amount: 1_000, type: "full", customer: "ctm_rr")
      )

    assert Ledger.balance(a.id, "test") == 0
    ask(txn, token, %{"type" => "full"}, 422)
    approve("adj_portal", "full", 1_000)

    assert Ledger.balance(a.id, "test") == 0
    reloaded = Repo.reload!(txn)
    assert {reloaded.refunded_amount, reloaded.credits_reversed_micros} == {1_000, credits(500)}
    assert Enum.all?(requests(), &(&1.status == "failed"))
  end

  test "two open requests for one transaction are impossible in the database", %{txn: txn} do
    attrs = %{
      transaction_id: txn.id,
      provider: "paddle",
      mode: "test",
      type: "full",
      reason: "x y z"
    }

    {:ok, _} =
      %BillingRefundRequest{} |> BillingRefundRequest.create_changeset(attrs) |> Repo.insert()

    {:error, changeset} =
      %BillingRefundRequest{} |> BillingRefundRequest.create_changeset(attrs) |> Repo.insert()

    assert %{transaction_id: ["has a refund in flight"]} =
             StabileoRepo.DataCase.errors_on(changeset)
  end
end
