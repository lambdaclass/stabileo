defmodule StabileoBilling.ErasureTest do
  @moduledoc """
  An erased account is never charged again, keeps no billing row that names it, and nothing the
  provider says later brings it back or grants credits.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder
  import StabileoBilling.SpendHelpers, only: [quote!: 2, reserve: 3, reserve!: 2, step: 3]

  alias StabileoBilling.{Erasure, HttpStub, Spend, Workers.CloseErased}
  alias StabileoRepo.AccountLock

  alias StabileoRepo.Schemas.{
    Account,
    AiBalance,
    AiCreditLot,
    AiLedgerEntry,
    AiSpendLimit,
    BillingAdjustment,
    BillingCustomer,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingSubscription,
    BillingTransaction,
    ErasedAccount
  }

  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    use_provider("paddle")
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])
    on_exit(fn -> StabileoRepo.Clock.reset() end)
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_er_pro")
    customer(account, "ctm_er")
    order = order(account, pro)
    {:ok, _} = notify("subscription.created", subscription(account, []))

    {:ok, :processed} =
      notify("transaction.completed", payment(account, pro, "txn_er", order: order))

    assert StabileoAi.Ledger.balance(account.id, "test") == credits(1_000)
    {:ok, account: account, pro: pro}
  end

  defp named(data, account), do: Map.put(data, "custom_data", %{"account_id" => account.id})

  defp subscription(account, opts),
    do:
      sub(
        "sub_er",
        "ctm_er",
        Keyword.merge(
          [price: "pri_er_pro", period: @period, updated_at: ~U[2026-12-21 04:30:52Z]],
          opts
        )
      )
      |> named(account)

  defp payment(account, pro, id, opts) do
    data =
      txn(
        Keyword.merge(
          [
            id: id,
            customer: "ctm_er",
            sub: "sub_er",
            items: [item("pri_er_pro", pro)],
            period: @period,
            updated_at: ~U[2026-12-21 04:30:52Z],
            billed_at: ~U[2026-12-21 04:30:51Z]
          ],
          opts
        )
      )

    Map.update!(data, "custom_data", &Map.merge(&1 || %{}, %{"account_id" => account.id}))
  end

  defp erase(account) do
    {:ok, _} =
      Repo.transaction(fn ->
        AccountLock.exclusive(account.id)
        :ok = Erasure.erase(account.id)
        Repo.delete!(account)

        Repo.insert!(%ErasedAccount{
          account_hash: ErasedAccount.hash(account.id),
          erased_at: now(),
          expires_at: DateTime.add(now(), 86_400)
        })
      end)
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)

  defp paddle(fun) do
    test = self()

    HttpStub.put(fn method, path, _body ->
      send(test, {:paddle, method, path})
      fun.(method, path)
    end)
  end

  defp ok(data), do: {:ok, 200, %{"data" => data}}
  defp refused(status), do: {:ok, status, %{"error" => %{"detail" => "no"}}}

  defp args(extra \\ %{}),
    do:
      Map.merge(
        %{
          "what" => "subscription",
          "provider" => "paddle",
          "mode" => "test",
          "external_id" => "sub_er",
          "account_hash" => "h"
        },
        extra
      )

  test "erasing leaves a job that ends the subscription, after our rows are gone", %{account: a} do
    erase(a)

    for schema <- [BillingSubscription, BillingCustomer, BillingOrder, AiCreditLot, AiBalance],
        do: refute(Repo.exists?(from(r in schema, where: r.account_id == ^a.id)))

    assert CloseErased.pending?(ErasedAccount.hash(a.id))
    canceled = subscription(a, status: "canceled", canceled_at: ~U[2026-12-22 05:00:00Z])
    paddle(fn :post, "/subscriptions/sub_er/cancel" -> ok(canceled) end)
    Repo.delete_all(from(j in Oban.Job, where: like(j.worker, "%EnrichTransaction")))
    assert %{success: 1, failure: 0} = Oban.drain_queue(queue: :billing, with_scheduled: true)
    assert_received {:paddle, :post, "/subscriptions/sub_er/cancel"}
    refute CloseErased.pending?(ErasedAccount.hash(a.id))
  end

  test "stopping twice leaves one job for each subscription and unpaid checkout", %{
    account: a,
    pro: pro
  } do
    a |> order(pro) |> Ecto.Changeset.change(external_id: "txn_open") |> Repo.update!()
    for _ <- 1..2, do: :ok = Erasure.stop(a.id)
    jobs = all_enqueued(worker: CloseErased)

    assert Enum.sort(for j <- jobs, do: {j.args["what"], j.args["external_id"]}) ==
             [{"checkout", "txn_open"}, {"subscription", "sub_er"}]
  end

  test "payments stay as accounting records that name nobody, and stored events lose their content",
       %{account: a} do
    erase(a)
    txn = Repo.get_by!(BillingTransaction, external_id: "txn_er")
    assert {txn.account_id, txn.total, txn.status} == {nil, 2_000, "completed"}
    events = Repo.all(BillingEvent)
    assert length(events) == 2
    for e <- events, do: assert(e.payload == %{"redacted" => "privacy"})
  end

  test "another account's rows and events are untouched", %{account: a, pro: pro} do
    other = Factory.insert(:account)
    customer(other, "ctm_other")

    {:ok, _} =
      notify(
        "transaction.completed",
        other |> payment(pro, "txn_other", sub: nil) |> Map.put("customer_id", "ctm_other")
      )

    erase(a)
    assert Repo.get_by!(BillingCustomer, account_id: other.id).external_id == "ctm_other"
    assert Repo.get_by!(BillingTransaction, external_id: "txn_other").account_id == other.id
    assert Enum.count(Repo.all(BillingEvent), &(&1.payload["customer_id"] == "ctm_other")) == 1
  end

  test "a payment that arrives after the erasure is recorded without owner or credits, and asks for its refund",
       %{account: a, pro: pro} do
    erase(a)

    late =
      payment(a, pro, "txn_late",
        origin: "subscription_recurring",
        period: {~U[2027-01-21 04:30:51Z], ~U[2027-02-21 04:30:51Z]},
        updated_at: ~U[2027-01-21 04:31:00Z]
      )

    assert {:ok, :processed} = notify("transaction.completed", late)
    row = Repo.get_by!(BillingTransaction, external_id: "txn_late")
    assert {row.account_id, row.total, row.credits_granted_micros} == {nil, 2_000, 0}
    issue = Repo.get_by!(BillingIssue, external_id: "txn_late")
    assert {issue.kind, issue.account_id} == {"erased_account_payment", nil}
    refute Repo.exists?(from(e in AiLedgerEntry, where: e.account_id == ^a.id))

    assert Enum.all?(Repo.all(BillingEvent), &(&1.payload == %{"redacted" => "privacy"}))
  end

  test "a renewal that does not name the account is known by its subscription's earlier payment",
       %{account: a, pro: pro} do
    erase(a)
    late = payment(a, pro, "txn_quiet", []) |> Map.put("custom_data", nil)
    assert {:ok, :processed} = notify("transaction.completed", late)
    assert Repo.get_by!(BillingTransaction, external_id: "txn_quiet").account_id == nil

    quiet = subscription(a, updated_at: ~U[2027-01-21 04:31:00Z]) |> Map.put("custom_data", nil)
    assert {:ok, :ignored} = notify("subscription.updated", quiet)
    refute Repo.exists?(BillingSubscription)
  end

  test "a live subscription reported after the erasure is not saved and is ended", %{account: a} do
    erase(a)
    Repo.delete_all(Oban.Job)
    live = subscription(a, updated_at: ~U[2026-12-23 05:00:00Z])
    assert {:ok, :ignored} = notify("subscription.updated", live)
    refute Repo.exists?(BillingSubscription)
    assert [%{args: %{"external_id" => "sub_er"}}] = all_enqueued(worker: CloseErased)

    ended = subscription(a, status: "canceled", canceled_at: ~U[2026-12-23 06:00:00Z])
    Repo.delete_all(Oban.Job)
    assert {:ok, :ignored} = notify("subscription.canceled", ended)
    assert [] = all_enqueued(worker: CloseErased)
  end

  test "a refund after the erasure settles the record and touches no credits", %{account: a} do
    erase(a)

    assert {:ok, :processed} =
             notify(
               "adjustment.updated",
               adjustment("adj_er", "txn_er", amount: 2_000, type: "full", customer: "ctm_er")
             )

    assert Repo.get_by!(BillingTransaction, external_id: "txn_er").refunded_amount == 2_000
    adj = Repo.get_by!(BillingAdjustment, external_id: "adj_er")
    assert {adj.account_id, adj.credits_reversed_micros, adj.status} == {nil, 0, "approved"}
    refute Repo.exists?(from(b in AiBalance, where: b.account_id == ^a.id))
  end

  test "someone unknown is still not taken for an erased account", %{pro: pro} do
    stranger = %{id: Ecto.UUID.generate()}

    data =
      stranger |> payment(pro, "txn_str", sub: "sub_str") |> Map.put("customer_id", "ctm_str")

    assert {:ok, :queued} = notify("transaction.completed", data)
    refute Repo.exists?(from(t in BillingTransaction, where: t.external_id == "txn_str"))
  end

  test "a restricted account opens no checkout", %{account: a} do
    a
    |> Ecto.Changeset.change(restricted_at: now(), is_active: false)
    |> Repo.update!()

    Repo.delete_all(BillingSubscription)

    assert {:error, :account_unavailable} =
             StabileoBilling.Checkout.start(a, %{"price_id" => price("pro").id})
  end

  test "a restricted account's spending is refused by name, writes nothing and never crashes", %{
    account: a
  } do
    hold = reserve!(a, "chat")
    {:ok, _} = step(a, hold, "before-restriction")
    quote = quote!(a, "chat")
    before = {Repo.reload!(hold), Repo.aggregate(AiLedgerEntry, :count)}

    a |> Ecto.Changeset.change(restricted_at: now(), is_active: false) |> Repo.update!()

    for {name, call} <- [
          step: fn -> step(a, hold, "after-restriction") end,
          replay: fn -> step(a, hold, "before-restriction") end,
          reserve: fn -> reserve(a, quote, confirm: true) end,
          close: fn -> Spend.close(a, hold.id, "cancelled") end,
          hold: fn -> Spend.hold(a, hold.id) end,
          hold_by_key: fn -> Spend.hold_by_key(a, hold.idempotency_key) end,
          estimate: fn -> Spend.estimate(a, %{"operation" => "chat"}) end,
          summary: fn -> Spend.summary(a) end
        ],
        do: assert({name, call.()} == {name, {:error, :account_unavailable}})

    assert {Repo.reload!(hold), Repo.aggregate(AiLedgerEntry, :count)} == before
  end

  test "limits set by a restricted account are refused and not kept", %{account: a} do
    a |> Ecto.Changeset.change(restricted_at: now(), is_active: false) |> Repo.update!()

    assert {:error, :account_unavailable} =
             Spend.set_limits(a, %{"monthly_cap_credits" => 10})

    refute Repo.exists?(from(l in AiSpendLimit, where: l.account_id == ^a.id))
  end

  describe "an erasure that commits while the person's own request is at the provider" do
    defp erased_meanwhile(account, answer) do
      HttpStub.put(fn _method, _path, _body ->
        if Repo.get(Account, account.id), do: erase(account)
        ok(answer)
      end)
    end

    test "cancelling and keeping the plan answer that the account is gone; the subscription still ends",
         %{account: a} do
      for call <- [&StabileoBilling.Account.cancel/1, &StabileoBilling.Account.reactivate/1] do
        Repo.transaction(fn ->
          erased_meanwhile(a, subscription(a, updated_at: ~U[2026-12-23 05:00:00Z]))
          assert {:error, :account_unavailable} = call.(a)
          refute Repo.exists?(BillingSubscription)
          assert CloseErased.pending?(ErasedAccount.hash(a.id))
          Repo.rollback(:next)
        end)
      end
    end

    test "the browser's return finds no order; what was paid is kept without owner and asks for its refund",
         %{account: a, pro: pro} do
      open = a |> order(pro) |> Ecto.Changeset.change(external_id: "txn_back") |> Repo.update!()
      erased_meanwhile(a, payment(a, pro, "txn_back", sub: "sub_back", order: open))

      assert {:error, :not_found} = StabileoBilling.Checkout.refresh(a, open.id)

      row = Repo.get_by!(BillingTransaction, external_id: "txn_back")
      assert {row.account_id, row.credits_granted_micros} == {nil, 0}

      assert Repo.get_by!(BillingIssue, external_id: "txn_back").kind ==
               "erased_account_payment"
    end
  end

  describe "ending at the provider" do
    test "already canceled, unknown there, or already set to end counts as done", %{account: a} do
      canceled = subscription(a, status: "canceled", canceled_at: ~U[2026-12-22 05:00:00Z])
      ending = subscription(a, scheduled: %{"action" => "cancel", "effective_at" => "2027-01-21"})

      for {cancel, get} <- [
            {refused(400), ok(canceled)},
            {refused(404), refused(404)},
            {refused(409), ok(ending)}
          ] do
        paddle(fn
          :post, _ -> cancel
          :get, _ -> get
        end)

        assert :ok = perform_job(CloseErased, args())
      end
    end

    test "a failure is retried, and the last one asks staff to end it by hand", %{account: a} do
      paddle(fn
        :post, _ -> refused(500)
        :get, _ -> ok(subscription(a, []))
      end)

      assert {:error, _} = perform_job(CloseErased, args(), attempt: 1)
      refute Repo.exists?(BillingIssue)
      assert {:error, _} = perform_job(CloseErased, args(), attempt: 20, max_attempts: 20)
      issue = Repo.get_by!(BillingIssue, external_id: "sub_er")
      assert {issue.kind, issue.entity_type} == {"erased_account_not_closed", "subscription"}
    end

    test "an unpaid checkout is canceled; one paid meanwhile also ends its subscription", %{
      account: a,
      pro: pro
    } do
      checkout = args(%{"what" => "checkout", "external_id" => "txn_open"})
      paddle(fn :patch, "/transactions/txn_open" -> ok(%{"status" => "canceled"}) end)
      assert :ok = perform_job(CloseErased, checkout)

      paid = payment(a, pro, "txn_open", sub: "sub_new")

      paddle(fn
        :patch, _ -> refused(400)
        :get, _ -> ok(paid)
      end)

      assert :ok = perform_job(CloseErased, checkout)
      assert [%{args: %{"external_id" => "sub_new"}}] = all_enqueued(worker: CloseErased)
      assert Repo.get_by!(BillingIssue, external_id: "txn_open").kind == "erased_account_payment"
    end

    test "a job of another mode never reaches this deployment's provider" do
      paddle(fn _, _ -> flunk("called") end)
      assert {:error, _} = perform_job(CloseErased, args(%{"mode" => "live"}))
      refute_received {:paddle, _, _}
    end
  end
end
