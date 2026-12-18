defmodule StabileoBilling.PaddleContractTest do
  @moduledoc """
  The Paddle provider against Paddle Billing's documented contract (API version 1): the requests it
  sends, the notifications it accepts, and the entities it reads, from payloads shaped as in
  developer.paddle.com. No call leaves the test: `StabileoBilling.HttpStub` answers them.
  """

  use StabileoBilling.DataCase, async: false

  alias StabileoAi.Ledger
  alias StabileoBilling.{Catalog, Checkout, Events}
  alias StabileoBilling.Paddle.{Payload, Signature}
  alias StabileoBilling.Providers.Paddle

  alias StabileoRepo.Schemas.{
    BillingCustomer,
    BillingEvent,
    BillingProviderPrice,
    BillingTransaction
  }

  @secret "pdl_ntfset_test_secret"

  setup do
    use_provider("paddle")
    account = Factory.insert(:account)
    pro = price("pro")

    Repo.insert!(%BillingProviderPrice{
      price_id: pro.id,
      provider: "paddle",
      mode: "test",
      external_product_id: "pro_01hpro",
      external_price_id: "pri_01hpro"
    })

    {:ok, account: account, pro: pro}
  end

  defp paddle_config(changes) do
    config = Application.get_env(:stabileo_billing, :config)
    paddle = Keyword.merge(config[:paddle], changes)
    Application.put_env(:stabileo_billing, :config, Keyword.put(config, :paddle, paddle))
  end

  defp txn(attrs \\ %{}) do
    Map.merge(
      %{
        "id" => "txn_01hcheckout",
        "status" => "completed",
        "customer_id" => "ctm_01hcustomer",
        "address_id" => "add_01h",
        "subscription_id" => "sub_01hsub",
        "origin" => "web",
        "currency_code" => "USD",
        "collection_mode" => "automatic",
        "billing_period" => %{
          "starts_at" => "2026-12-17T12:00:00.000000Z",
          "ends_at" => "2027-01-17T12:00:00.000000Z"
        },
        "custom_data" => %{},
        "items" => [
          %{
            "price" => %{
              "id" => "pri_01hpro",
              "product_id" => "pro_01hpro",
              "unit_price" => %{"amount" => "2000", "currency_code" => "USD"},
              "billing_cycle" => %{"interval" => "month", "frequency" => 1}
            },
            "quantity" => 1
          }
        ],
        "details" => %{
          "totals" => %{
            "subtotal" => "2000",
            "discount" => "0",
            "tax" => "0",
            "total" => "2000",
            "credit" => "0",
            "balance" => "0",
            "grand_total" => "2000",
            "fee" => "150",
            "earnings" => "1850",
            "currency_code" => "USD"
          },
          "payout_totals" => %{
            "subtotal" => "2000",
            "tax" => "0",
            "grand_total" => "2000",
            "fee" => "150",
            "earnings" => "1850",
            "currency_code" => "USD"
          }
        },
        "payments" => [%{"status" => "captured"}],
        "invoice_number" => "325-10566",
        "billed_at" => "2026-12-17T12:00:01.000000Z",
        "updated_at" => "2026-12-17T12:00:05.000000Z"
      },
      attrs
    )
  end

  defp sub(attrs \\ %{}) do
    Map.merge(
      %{
        "id" => "sub_01hsub",
        "status" => "active",
        "customer_id" => "ctm_01hcustomer",
        "currency_code" => "USD",
        "items" => [%{"price" => %{"id" => "pri_01hpro"}, "quantity" => 1}],
        "current_billing_period" => %{
          "starts_at" => "2026-12-17T12:00:00.000000Z",
          "ends_at" => "2027-01-17T12:00:00.000000Z"
        },
        "scheduled_change" => nil,
        "started_at" => "2026-12-17T12:00:00.000000Z",
        "updated_at" => "2026-12-17T12:00:04.000000Z",
        "custom_data" => %{}
      },
      attrs
    )
  end

  defp notify(type, data, id \\ nil) do
    raw =
      Jason.encode!(%{
        "event_id" => id || "evt_" <> Integer.to_string(System.unique_integer([:positive])),
        "event_type" => type,
        "occurred_at" => "2026-12-17T12:00:06.000000Z",
        "notification_id" => "ntf_01h",
        "data" => data
      })

    header = Signature.header(@secret, System.system_time(:second), raw)
    Events.receive_notification("paddle", raw, [{"paddle-signature", header}])
  end

  defp order!(account, price, kind \\ "subscription", txn_id \\ "txn_01hcheckout") do
    Repo.insert!(%StabileoRepo.Schemas.BillingOrder{
      external_id: txn_id,
      account_id: account.id,
      price_id: price.id,
      provider: "paddle",
      mode: "test",
      kind: kind,
      status: "open"
    })
  end

  defp customer(account) do
    Repo.insert!(%BillingCustomer{
      account_id: account.id,
      provider: "paddle",
      mode: "test",
      external_id: "ctm_01hcustomer"
    })
  end

  describe "configuration" do
    test "the sandbox with a sandbox key, a test token and a secret is configured, in mode test" do
      assert Paddle.configured?()
      assert Paddle.mode() == "test"

      assert Paddle.client_config() == %{
               provider: "paddle",
               environment: "sandbox",
               client_token: "test_0123456789abcdef0123456789"
             }
    end

    test "live is refused while this build does not allow it, whatever the keys" do
      paddle_config(environment: "live", api_key: "pdl_live_apikey_x", client_token: "live_x")
      on_exit(fn -> paddle_config(environment: "sandbox") end)

      refute StabileoBilling.live_allowed?()
      refute Paddle.configured?()
      assert Paddle.problem() == "live is not enabled in this build"
      assert StabileoBilling.provider() == nil
      assert StabileoBilling.mode() == "test"
    end

    test "a live key in the sandbox, or a live token, is refused" do
      paddle_config(api_key: "pdl_live_apikey_x")
      refute Paddle.configured?()
      assert Paddle.problem() =~ "PADDLE_API_KEY"

      paddle_config(api_key: "pdl_sdbx_apikey_fake-for-tests", client_token: "live_abc")
      refute Paddle.configured?()
      assert Paddle.problem() =~ "PADDLE_CLIENT_TOKEN"
      paddle_config(client_token: "test_0123456789abcdef0123456789")
    end
  end

  describe "requests" do
    test "a checkout makes the customer once and a transaction for the catalog's price, with the order in custom_data",
         %{account: account, pro: pro} do
      StabileoBilling.HttpStub.put(fn
        :post, "/customers", _ ->
          {:ok, 201, %{"data" => %{"id" => "ctm_01hnew"}}}

        :post, "/transactions", _ ->
          {:ok, 201,
           %{
             "data" => %{
               "id" => "txn_01hnew",
               "checkout" => %{"url" => "https://stabileo.com/pay?_ptxn=txn_01hnew"}
             }
           }}
      end)

      {:ok, order, client} = Checkout.start(account, %{"price_id" => pro.id})

      assert_received {:paddle_request, :post, "/customers",
                       %{email: email, custom_data: %{account_id: id}}, headers}

      assert email == account.email and id == account.id
      assert {"paddle-version", "1"} in headers
      assert {"authorization", "Bearer pdl_sdbx_apikey_fake-for-tests"} in headers

      assert_received {:paddle_request, :post, "/transactions", body, _}
      assert body.items == [%{price_id: "pri_01hpro", quantity: 1}]
      assert body.customer_id == "ctm_01hnew"
      assert body.collection_mode == "automatic"
      assert body.custom_data == %{order_id: order.id, account_id: account.id}

      assert order.external_id == "txn_01hnew"
      assert client.client_token =~ "test_"
      assert Repo.get_by!(BillingCustomer, account_id: account.id).external_id == "ctm_01hnew"
    end

    test "an existing customer with the email is reused from Paddle's conflict answer", %{
      account: account
    } do
      StabileoBilling.HttpStub.put(fn :post, "/customers", _ ->
        {:ok, 409,
         %{
           "error" => %{
             "code" => "customer_already_exists",
             "detail" => "customer email conflicts with customer of id ctm_01hexisting"
           }
         }}
      end)

      assert {:ok, "ctm_01hexisting"} =
               Paddle.create_customer(%{email: account.email, account_id: account.id})
    end

    test "cancel, take back, change plan, refunds and the portal send Paddle's documented bodies" do
      StabileoBilling.HttpStub.put(fn _method, _path, _body ->
        {:ok, 200,
         %{"data" => %{"id" => "x", "urls" => %{"general" => %{"overview" => "https://portal"}}}}}
      end)

      {:ok, _} = Paddle.cancel_subscription("sub_1", :next_billing_period)

      assert_received {:paddle_request, :post, "/subscriptions/sub_1/cancel",
                       %{effective_from: "next_billing_period"}, _}

      {:ok, _} = Paddle.remove_scheduled_change("sub_1")

      assert_received {:paddle_request, :patch, "/subscriptions/sub_1", %{scheduled_change: nil},
                       _}

      {:ok, _} = Paddle.change_subscription_price("sub_1", "pri_2")

      assert_received {:paddle_request, :patch, "/subscriptions/sub_1",
                       %{
                         items: [%{price_id: "pri_2", quantity: 1}],
                         proration_billing_mode: "prorated_immediately"
                       }, _}

      {:ok, _} = Paddle.create_refund(%{transaction_id: "txn_1", type: :full, reason: "asked"})

      assert_received {:paddle_request, :post, "/adjustments",
                       %{
                         action: "refund",
                         type: "full",
                         transaction_id: "txn_1",
                         reason: "asked"
                       }, _}

      {:ok, _} =
        Paddle.create_refund(%{
          transaction_id: "txn_1",
          type: :partial,
          amount: 500,
          item_id: "txnitm_1",
          reason: "asked"
        })

      assert_received {:paddle_request, :post, "/adjustments",
                       %{
                         type: "partial",
                         items: [%{item_id: "txnitm_1", type: "partial", amount: "500"}]
                       }, _}

      assert {:ok, "https://portal"} = Paddle.portal_url("ctm_1", ["sub_1"])

      assert_received {:paddle_request, :post, "/customers/ctm_1/portal-sessions",
                       %{subscription_ids: ["sub_1"]}, _}
    end

    test "transactions are listed page by page from Paddle's pagination" do
      StabileoBilling.HttpStub.put(fn :get, path, _ ->
        if path =~ "after=",
          do:
            {:ok, 200,
             %{
               "data" => [%{"id" => "txn_2"}],
               "meta" => %{"pagination" => %{"has_more" => false}}
             }},
          else:
            {:ok, 200,
             %{
               "data" => [%{"id" => "txn_1"}],
               "meta" => %{
                 "pagination" => %{
                   "has_more" => true,
                   "next" => "https://sandbox-api.paddle.com/transactions?after=txn_1"
                 }
               }
             }}
      end)

      assert {:ok, %{items: [%{"id" => "txn_1"}], has_more: true, next: next}} =
               Paddle.list_transactions(~U[2026-12-01 00:00:00Z], nil)

      assert_received {:paddle_request, :get, first, nil, _}
      assert first =~ "order_by=updated_at%5BASC%5D" and first =~ "per_page=30"
      assert first =~ "updated_at%5BGTE%5D=2026-12-01T00%3A00%3A00Z"

      assert {:ok, %{items: [%{"id" => "txn_2"}], has_more: false, next: nil}} =
               Paddle.list_transactions(~U[2026-12-01 00:00:00Z], next)

      assert_received {:paddle_request, :get, "/transactions?after=txn_1", nil, _}
    end

    test "nothing is sent when the provider is not configured" do
      paddle_config(api_key: nil)
      on_exit(fn -> paddle_config(api_key: "pdl_sdbx_apikey_fake-for-tests") end)
      assert {:error, :not_configured} = Paddle.get_transaction("txn_1")
      refute_received {:paddle_request, _, _, _, _}
    end
  end

  describe "notifications" do
    test "a valid signature over the raw body is accepted; any change to the body, an old timestamp or another secret is not" do
      raw =
        ~s({"event_id":"evt_1","event_type":"customer.updated","occurred_at":"2026-12-17T00:00:00Z","data":{"id":"ctm_1"}})

      now = System.system_time(:second)

      assert :ok =
               Signature.verify(
                 raw,
                 [{"paddle-signature", Signature.header(@secret, now, raw)}],
                 @secret,
                 5,
                 now
               )

      assert {:error, :invalid_signature} =
               Signature.verify(
                 raw <> "\n",
                 [{"paddle-signature", Signature.header(@secret, now, raw)}],
                 @secret,
                 5,
                 now
               )

      assert {:error, :invalid_signature} =
               Signature.verify(
                 raw,
                 [{"paddle-signature", Signature.header(@secret, now - 6, raw)}],
                 @secret,
                 5,
                 now
               )

      assert {:error, :invalid_signature} =
               Signature.verify(
                 raw,
                 [{"paddle-signature", Signature.header("other", now, raw)}],
                 @secret,
                 5,
                 now
               )

      assert {:error, :invalid_signature} = Signature.verify(raw, [], @secret, 5, now)

      rotated =
        "ts=#{now};h1=#{Signature.sign("old", now, raw)};h1=#{Signature.sign(@secret, now, raw)}"

      assert :ok = Signature.verify(raw, [{"paddle-signature", rotated}], @secret, 5, now)
    end

    test "transaction.completed for a known customer grants the period's credits once, in mode test",
         %{account: account, pro: pro} do
      customer(account)
      order = order!(account, pro)
      paid = txn(%{"custom_data" => %{"order_id" => order.id}})

      assert {:ok, :processed} = notify("subscription.created", sub())
      assert {:ok, :processed} = notify("transaction.completed", paid, "evt_done")
      assert {:ok, :duplicate} = notify("transaction.completed", paid, "evt_done")

      row = Repo.get_by!(BillingTransaction, external_id: "txn_01hcheckout")
      assert row.mode == "test"
      assert row.kind == "subscription_first"
      assert row.fee == 150 and row.earnings == 1_850 and row.invoice_number == "325-10566"
      assert Ledger.balance(account.id, "test") == credits(1_000)
      assert Ledger.balance(account.id, "live") == 0
      assert Repo.get_by!(BillingEvent, external_id: "evt_done").deliveries == 2
    end

    test "a renewal for an unknown subscription waits and is applied once it is known",
         %{account: account} do
      assert {:ok, :queued} =
               notify(
                 "transaction.completed",
                 txn(%{"origin" => "subscription_recurring", "custom_data" => nil}),
                 "evt_early"
               )

      assert Repo.get_by!(BillingEvent, external_id: "evt_early").status == "failed"
      assert_enqueued(worker: StabileoBilling.Workers.ProcessEvent)

      customer(account)
      assert {:ok, :processed} = notify("subscription.created", sub())
      event = Repo.get_by!(BillingEvent, external_id: "evt_early")
      assert {:ok, :processed} = Events.process(event.id)
      assert Ledger.balance(account.id, "test") == credits(1_000)
    end

    test "a price that is not ours, or a unit amount that differs, grants nothing and raises an issue",
         %{account: account, pro: pro} do
      customer(account)
      order = order!(account, pro)

      notify(
        "transaction.completed",
        txn(%{
          "id" => "txn_foreign",
          "custom_data" => %{"order_id" => order.id},
          "items" => [%{"price" => %{"id" => "pri_unknown"}, "quantity" => 1}]
        })
      )

      tampered =
        txn(%{
          "id" => "txn_cheap",
          "custom_data" => %{"order_id" => order.id},
          "items" => [
            %{
              "price" => %{
                "id" => "pri_01hpro",
                "unit_price" => %{"amount" => "1", "currency_code" => "USD"}
              },
              "quantity" => 1
            }
          ]
        })

      notify("transaction.completed", tampered)

      assert Ledger.balance(account.id, "test") == 0

      kinds =
        Repo.all(from(i in StabileoRepo.Schemas.BillingIssue, select: i.kind)) |> Enum.sort()

      assert kinds == ["amount_mismatch", "unknown_price"]
    end

    test "a transaction claiming another account in custom_data grants nothing", %{
      account: account
    } do
      customer(account)
      other = Factory.insert(:account)
      notify("transaction.completed", txn(%{"custom_data" => %{"account_id" => other.id}}))

      assert Ledger.balance(account.id, "test") == 0
      assert Ledger.balance(other.id, "test") == 0

      assert Repo.one!(from(i in StabileoRepo.Schemas.BillingIssue, select: i.kind)) ==
               "owner_mismatch"
    end

    test "a subscription snapshot older than the one kept never rolls it back", %{
      account: account
    } do
      customer(account)

      notify(
        "subscription.updated",
        sub(%{
          "status" => "canceled",
          "updated_at" => "2026-12-18T00:00:00.000000Z",
          "canceled_at" => "2026-12-18T00:00:00.000000Z"
        })
      )

      notify(
        "subscription.updated",
        sub(%{"status" => "active", "updated_at" => "2026-12-17T00:00:00.000000Z"})
      )

      assert Repo.one!(StabileoRepo.Schemas.BillingSubscription).status == "canceled"
    end

    test "a refund approved later takes back credits once, whatever the order the adjustment events come in",
         %{account: account} do
      customer(account)

      pack = price("credits_500")
      order = order!(account, pack, "credit_pack")

      notify(
        "transaction.completed",
        txn(%{
          "subscription_id" => nil,
          "custom_data" => %{"order_id" => order.id},
          "origin" => "web",
          "billing_period" => nil,
          "items" => [
            %{
              "price" => %{
                "id" => "pri_pack",
                "unit_price" => %{"amount" => "1000", "currency_code" => "USD"}
              },
              "quantity" => 1
            }
          ],
          "details" => %{
            "totals" => %{
              "grand_total" => "1000",
              "total" => "1000",
              "tax" => "0",
              "subtotal" => "1000"
            }
          }
        }),
        "evt_pack"
      )

      assert Ledger.balance(account.id, "test") == 0

      Repo.insert!(%BillingProviderPrice{
        price_id: pack.id,
        provider: "paddle",
        mode: "test",
        external_price_id: "pri_pack"
      })

      Repo.delete_all(StabileoRepo.Schemas.BillingIssue)

      Repo.update_all(from(e in BillingEvent, where: e.external_id == "evt_pack"),
        set: [status: "received"]
      )

      Repo.update_all(BillingTransaction, set: [provider_updated_at: nil])
      {:ok, :processed} = Events.process(Repo.get_by!(BillingEvent, external_id: "evt_pack").id)
      assert Ledger.balance(account.id, "test") == credits(500)

      adj = %{
        "id" => "adj_01h",
        "action" => "refund",
        "type" => "partial",
        "transaction_id" => "txn_01hcheckout",
        "currency_code" => "USD",
        "totals" => %{"total" => "500", "tax" => "0", "subtotal" => "500"},
        "updated_at" => "2026-12-17T13:00:00.000000Z"
      }

      notify("adjustment.updated", Map.put(adj, "status", "approved"))
      notify("adjustment.created", Map.put(adj, "status", "pending_approval"))
      notify("adjustment.updated", Map.put(adj, "status", "approved"), "evt_again")

      assert Ledger.balance(account.id, "test") == credits(250)
    end
  end

  describe "payload" do
    test "amounts are integers in the minor unit and unknown fields are nil, never guessed" do
      {:ok, t} =
        Payload.transaction(
          txn(%{"details" => %{"totals" => %{"grand_total" => "1999", "tax" => "abc"}}})
        )

      assert t.total == 1_999
      assert t.tax == nil
      assert t.fee == nil
      assert t.period_end == ~U[2027-01-17 12:00:00.000000Z]
      assert {:error, :invalid_payload} = Payload.transaction(%{"status" => "completed"})
    end

    test "a scheduled cancel reads as cancelling at the period's end" do
      {:ok, s} =
        Payload.subscription(
          sub(%{
            "scheduled_change" => %{
              "action" => "cancel",
              "effective_at" => "2027-01-17T12:00:00Z"
            }
          })
        )

      assert s.cancel_at_period_end
      assert s.price_ids == ["pri_01hpro"]
    end
  end

  test "the price version a Paddle price id stands for is found only in its mode", %{pro: pro} do
    assert Catalog.by_external("paddle", "test", "pri_01hpro").id == pro.id
    assert Catalog.by_external("paddle", "live", "pri_01hpro") == nil
  end
end
