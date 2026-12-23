defmodule StabileoBilling.RealConcurrencyTest do
  @moduledoc """
  Races on independent PostgreSQL connections (`StabileoBilling.RealDb`), committed for real and
  emptied after each test. Locks are proven by PostgreSQL reporting the contender waiting; races
  are released from a barrier and repeated with recorded seeds. Repeat one with
  `INST=… mix test test/stabileo_billing/real_concurrency_test.exs --seed <seed>`.
  """

  use ExUnit.Case, async: false

  import Ecto.Query
  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Checkout, IssueEvidence, Issues, RealDb, SpendHelpers}
  alias StabileoRepo.{Factory, Repo}

  alias StabileoRepo.Schemas.{
    AdminAction,
    AiLedgerEntry,
    BillingEvent,
    BillingIssue,
    BillingOrder,
    BillingTransaction
  }

  @rounds 8
  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    RealDb.guard!()
    settings = RealDb.settings()
    on_exit(fn -> RealDb.reset!(settings) end)
    StabileoBilling.DataCase.use_provider("paddle")
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])

    RealDb.run(fn ->
      {:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
      :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
      pro = StabileoBilling.DataCase.price("pro") |> link_price("pri_rc_pro")
      pack = StabileoBilling.DataCase.price("credits_500") |> link_price("pri_rc_500")
      {:ok, pro: pro, pack: pack}
    end)
  end

  defp db(fun), do: RealDb.run(fun)
  defp credits(n), do: n * StabileoBilling.credit_micros()

  defp buyer(n) do
    a = Factory.insert(:account)
    customer(a, "ctm_rc_#{n}_#{System.unique_integer([:positive])}")
  end

  defp entries(account_id) do
    Repo.all(
      from(e in AiLedgerEntry,
        where: e.account_id == ^account_id and e.mode == "test",
        order_by: [asc: e.id],
        select: {e.kind, e.amount_micros}
      )
    )
  end

  defp pack_txn(customer, order, id, status \\ "completed") do
    txn(
      id: id,
      customer: customer.external_id,
      items: [item("pri_rc_500", StabileoBilling.DataCase.price("credits_500"))],
      order: order,
      status: status,
      updated_at: ~U[2026-12-21 04:22:10Z],
      billed_at: ~U[2026-12-21 04:22:09Z]
    )
  end

  defp after_now(fun) do
    StabileoRepo.Clock.set(DateTime.add(DateTime.utc_now(), 60))
    fun.()
  end

  defp clocked(fun) do
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])
    fun.()
  end

  describe "locks, proven by PostgreSQL" do
    test "the balance row serializes one account and lets another through" do
      {a, b} =
        db(fn ->
          {a, b} = {Factory.insert(:account), Factory.insert(:account)}

          for id <- [a.id, b.id],
              do: {:ok, _} = Repo.transaction(fn -> Ledger.lock(id, "test") end)

          {a, b}
        end)

      lock = fn id -> fn -> Repo.transaction(fn -> Ledger.lock(id, "test") end) end end

      {blocked?, _, {:ok, _}} = RealDb.contend(fn -> Ledger.lock(a.id, "test") end, lock.(a.id))
      assert blocked?

      {blocked?, _, {:ok, _}} = RealDb.contend(fn -> Ledger.lock(a.id, "test") end, lock.(b.id))
      refute blocked?
    end

    test "a notification for a transaction another connection holds waits for it, then applies once",
         %{pack: pack} do
      {c, order} =
        db(fn ->
          c = buyer(1)
          {c, order_for(c, pack, "credit_pack")}
        end)

      db(fn ->
        {:ok, _} = notify("transaction.updated", pack_txn(c, order, "txn_rc_lock", "ready"))
      end)

      holder = fn ->
        Repo.one!(
          from(t in BillingTransaction, where: t.external_id == "txn_rc_lock", lock: "FOR UPDATE")
        )
      end

      {blocked?, _, outcome} =
        RealDb.contend(holder, fn ->
          clocked(fn -> notify("transaction.completed", pack_txn(c, order, "txn_rc_lock")) end)
        end)

      assert blocked?
      assert outcome == {:ok, :processed}
      assert db(fn -> entries(c.account_id) end) == [{"purchase", credits(500)}]
    end

    test "opening a checkout waits for the account's advisory lock", %{pro: pro} do
      a = db(fn -> buyer(2) end)
      account = db(fn -> Repo.get!(StabileoRepo.Schemas.Account, a.account_id) end)

      holder = fn ->
        Repo.query!("SELECT pg_advisory_xact_lock(hashtext($1))", ["billing:" <> account.id])
      end

      {blocked?, _, outcome} =
        RealDb.contend(holder, fn ->
          clocked(fn ->
            stub_checkout("txn_rc_adv")
            Checkout.start(account, %{"price_id" => pro.id})
          end)
        end)

      assert blocked?
      assert {:ok, %BillingOrder{external_id: "txn_rc_adv"}, _client} = outcome
    end
  end

  describe "races released together, each on its own connection" do
    test "the same completed pack from eight connections, distinct event ids: one +500 each round",
         %{pack: pack} do
      for round <- 1..@rounds do
        {c, order} =
          db(fn ->
            c = buyer(round)
            {c, order_for(c, pack, "credit_pack")}
          end)

        payload = db(fn -> pack_txn(c, order, "txn_rc_same_#{round}") end)

        outcomes =
          RealDb.race(
            for(
              n <- 1..8,
              do: fn ->
                clocked(fn ->
                  notify("transaction.completed", payload, "evt_rc_#{round}_#{n}")
                end)
              end
            )
          )

        assert Enum.all?(
                 outcomes,
                 &match?({:ok, s} when s in [:processed, :queued, :duplicate], &1)
               ),
               inspect(outcomes)

        settle_queued()

        assert db(fn -> entries(c.account_id) end) == [{"purchase", credits(500)}],
               "round #{round}"

        db(fn -> assert Repo.get!(BillingOrder, order.id).status == "completed" end)
      end
    end

    test "the same event id from eight connections is stored and applied once", %{pack: pack} do
      {c, order} =
        db(fn ->
          c = buyer(3)
          {c, order_for(c, pack, "credit_pack")}
        end)

      payload = db(fn -> pack_txn(c, order, "txn_rc_one_event") end)

      RealDb.race(
        for(
          _ <- 1..8,
          do: fn ->
            clocked(fn -> notify("transaction.completed", payload, "evt_rc_single") end)
          end
        )
      )

      settle_queued()

      db(fn ->
        assert Repo.aggregate(
                 from(e in BillingEvent, where: e.external_id == "evt_rc_single"),
                 :count
               ) == 1

        assert entries(c.account_id) == [{"purchase", credits(500)}]
      end)
    end

    test "webhook and two tabs' refresh at once: one +500", %{pack: pack} do
      for round <- 1..@rounds do
        {c, order, account} =
          db(fn ->
            c = buyer(round)

            {c, order_for(c, pack, "credit_pack"),
             Repo.get!(StabileoRepo.Schemas.Account, c.account_id)}
          end)

        payload = db(fn -> pack_txn(c, order, "txn_rc_refresh_#{round}") end)

        order =
          db(fn ->
            Repo.get!(BillingOrder, order.id)
            |> Ecto.Changeset.change(status: "open")
            |> Repo.update!()
          end)

        refresh = fn ->
          clocked(fn ->
            StabileoBilling.HttpStub.put(fn :get, "/transactions/" <> _, _ ->
              {:ok, 200, %{"data" => payload}}
            end)

            Checkout.refresh(account, order.id)
          end)
        end

        RealDb.race([
          refresh,
          refresh,
          fn -> clocked(fn -> notify("transaction.completed", payload) end) end
        ])

        settle_queued()

        assert db(fn -> entries(c.account_id) end) == [{"purchase", credits(500)}],
               "round #{round}"
      end
    end

    test "two packs of one account and a pack of another, at once: 1,000 and 500, conserved", %{
      pack: pack
    } do
      for round <- 1..@rounds do
        {c1, c2, o1, o2, o3} =
          db(fn ->
            c1 = buyer(round)
            c2 = buyer(round + 100)

            {c1, c2, order_for(c1, pack, "credit_pack"), order_for(c1, pack, "credit_pack"),
             order_for(c2, pack, "credit_pack")}
          end)

        payloads =
          db(fn ->
            [
              pack_txn(c1, o1, "txn_rc_p1_#{round}"),
              pack_txn(c1, o2, "txn_rc_p2_#{round}"),
              pack_txn(c2, o3, "txn_rc_p3_#{round}")
            ]
          end)

        RealDb.race(
          for(p <- payloads, do: fn -> clocked(fn -> notify("transaction.completed", p) end) end)
        )

        settle_queued()

        db(fn ->
          assert Ledger.balance(c1.account_id, "test") == credits(1_000)
          assert Ledger.balance(c2.account_id, "test") == credits(500)
          SpendHelpers.conserved!(%{id: c1.account_id})
          SpendHelpers.conserved!(%{id: c2.account_id})
        end)
      end
    end

    test "Pro's seven notifications all at once, shuffled by a recorded seed: one 1,000 grant, no issue",
         %{pro: pro} do
      for round <- 1..@rounds do
        seed = :erlang.phash2({:pro_seven, round})
        :rand.seed(:exsss, {seed, seed, seed})

        {c, order} =
          db(fn ->
            c = buyer(round)
            {c, order_for(c, pro, "subscription")}
          end)

        sub_id = "sub_rc_#{round}"
        txn_id = "txn_rc_pro_#{round}"

        db(fn ->
          {:ok, _} =
            notify(
              "subscription.created",
              sub(sub_id, c.external_id,
                price: "pri_rc_pro",
                period: @period,
                updated_at: ~U[2026-12-21 04:30:52Z]
              )
            )
        end)

        events =
          for {{type, status, sub?, at}, n} <- Enum.with_index(seven(), 1) do
            payload =
              db(fn ->
                txn(
                  id: txn_id,
                  customer: c.external_id,
                  sub: if(sub?, do: sub_id),
                  items: [item("pri_rc_pro", StabileoBilling.DataCase.price("pro"))],
                  period: if(status in ["paid", "completed"], do: @period),
                  order: order,
                  status: status,
                  updated_at: at
                )
              end)

            fn -> clocked(fn -> notify(type, payload, "evt_rc_pro_#{round}_#{n}") end) end
          end

        RealDb.race(Enum.shuffle(events))
        settle_queued()

        db(fn ->
          row = Repo.get_by!(BillingTransaction, external_id: txn_id)
          assert row.status == "completed" and row.kind == "subscription_first", "seed #{seed}"
          assert entries(c.account_id) == [{"subscription_grant", credits(1_000)}], "seed #{seed}"

          assert Repo.all(from(i in BillingIssue, where: i.status == "open", select: i.kind)) ==
                   [],
                 "seed #{seed}"
        end)
      end
    end

    test "six tabs open the Pro checkout at once: one order and one provider transaction", %{
      pro: pro
    } do
      {:ok, remote} = Agent.start_link(fn -> 0 end)
      a = db(fn -> buyer(4) end)
      account = db(fn -> Repo.get!(StabileoRepo.Schemas.Account, a.account_id) end)

      outcomes =
        RealDb.race(
          for _ <- 1..6 do
            fn ->
              clocked(fn ->
                StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
                  n = Agent.get_and_update(remote, &{&1 + 1, &1 + 1})

                  {:ok, 201,
                   %{
                     "data" => %{
                       "id" => "txn_rc_tab_#{n}",
                       "checkout" => %{"url" => "https://example.test/pay"}
                     }
                   }}
                end)

                Checkout.start(account, %{"price_id" => pro.id})
              end)
            end
          end
        )

      ids = for {:ok, order, _} <- outcomes, uniq: true, do: order.id
      assert length(ids) == 1, inspect(outcomes)
      assert Agent.get(remote, & &1) == 1

      assert db(fn ->
               Repo.aggregate(from(o in BillingOrder, where: o.account_id == ^account.id), :count)
             end) == 1
    end

    test "two managers close the same verified issue at once: closed once, audited once", %{
      pro: pro
    } do
      {c, order} =
        db(fn ->
          c = buyer(5)
          {c, order_for(c, pro, "subscription")}
        end)

      db(fn ->
        {:ok, _} =
          notify(
            "subscription.created",
            sub("sub_rc_close", c.external_id,
              price: "pri_rc_pro",
              period: @period,
              updated_at: ~U[2026-12-21 04:30:52Z]
            )
          )

        {:ok, :processed} =
          notify(
            "transaction.completed",
            txn(
              id: "txn_rc_close",
              customer: c.external_id,
              sub: "sub_rc_close",
              items: [item("pri_rc_pro", StabileoBilling.DataCase.price("pro"))],
              period: @period,
              order: order,
              updated_at: ~U[2026-12-21 04:30:52Z]
            )
          )
      end)

      {issue, admins} =
        db(fn ->
          {:ok, issue} =
            Issues.open(
              "paddle",
              "test",
              "unexpected_transaction",
              "transaction",
              "txn_rc_close",
              c.account_id,
              %{
                price_id: "pri_rc_pro",
                product: "pro",
                kind: "credit_pack"
              }
            )

          {issue, [staff(), staff()]}
        end)

      outcomes =
        RealDb.race(for(admin <- admins, do: fn -> IssueEvidence.close(admin, issue.id) end))

      assert Enum.count(outcomes, &match?({:ok, _}, &1)) == 1, inspect(outcomes)

      assert Enum.count(
               outcomes,
               &(&1 == {:error, {:validation, %{"status" => ["is already closed"]}}})
             ) == 1

      db(fn ->
        assert Repo.get!(BillingIssue, issue.id).status == "resolved"

        assert Repo.aggregate(
                 from(a in AdminAction, where: a.action == "billing.issue_close_verified"),
                 :count
               ) == 1
      end)
    end
  end

  describe "money against money, each on its own connection" do
    test "twelve reservations against credits for ten: exactly ten, never more held than available" do
      for round <- 1..@rounds do
        account =
          db(fn ->
            a = Factory.insert(:account)
            SpendHelpers.grant(a, 100)
            a
          end)

        quotes = db(fn -> for _ <- 1..12, do: SpendHelpers.quote!(account, "chat") end)

        results =
          RealDb.race(
            for(q <- quotes, do: fn -> clocked(fn -> SpendHelpers.reserve(account, q) end) end)
          )

        assert Enum.count(results, &match?({:ok, _}, &1)) == 10,
               "round #{round}: #{inspect(results)}"

        assert Enum.all?(
                 Enum.reject(results, &match?({:ok, _}, &1)),
                 &match?({:error, {:spend_refused, %{reason: "available"}}}, &1)
               )

        db(fn ->
          assert StabileoBilling.Spend.summary(account).held_micros == credits(100)
          SpendHelpers.conserved!(account)
        end)
      end
    end

    test "one idempotency key from five connections makes one hold" do
      account =
        db(fn ->
          a = Factory.insert(:account)
          SpendHelpers.grant(a, 1_000)
          a
        end)

      q = db(fn -> SpendHelpers.quote!(account, "chat") end)
      k = SpendHelpers.key()

      results =
        RealDb.race(
          for(
            _ <- 1..5,
            do: fn -> clocked(fn -> SpendHelpers.reserve(account, q, key: k) end) end
          )
        )

      assert results |> Enum.map(fn {:ok, h} -> h.id end) |> Enum.uniq() |> length() == 1
      db(fn -> SpendHelpers.conserved!(account) end)
    end

    test "a reservation and a full refund of the pack at once: conserved, refunded once", %{
      pack: pack
    } do
      for round <- 1..@rounds do
        {c, account} =
          db(fn ->
            c = buyer(round)
            order = order_for(c, pack, "credit_pack")

            {:ok, :processed} =
              notify("transaction.completed", pack_txn(c, order, "txn_rc_sr_#{round}"))

            {c, Repo.get!(StabileoRepo.Schemas.Account, c.account_id)}
          end)

        q = db(fn -> SpendHelpers.quote!(account, "chat") end)

        refund =
          adjustment("adj_rc_sr_#{round}", "txn_rc_sr_#{round}",
            amount: 1_000,
            type: "full",
            customer: c.external_id
          )

        RealDb.race([
          fn -> clocked(fn -> SpendHelpers.reserve(account, q) end) end,
          fn -> clocked(fn -> notify("adjustment.created", refund) end) end
        ])

        settle_queued()

        db(fn ->
          SpendHelpers.conserved!(account)
          kinds = for {k, _} <- entries(c.account_id), do: k

          assert Enum.count(kinds, &(&1 == "refund")) == 1,
                 "round #{round}: #{inspect(entries(c.account_id))}"

          assert Repo.get_by!(BillingTransaction, external_id: "txn_rc_sr_#{round}").refunded_amount ==
                   1_000
        end)
      end
    end

    test "two partial refunds of one pack at once: 250 credits each, the whole pack back once", %{
      pack: pack
    } do
      for round <- 1..@rounds do
        c =
          db(fn ->
            c = buyer(round)
            order = order_for(c, pack, "credit_pack")

            {:ok, :processed} =
              notify("transaction.completed", pack_txn(c, order, "txn_rc_pp_#{round}"))

            c
          end)

        refunds =
          for n <- 1..2,
              do:
                adjustment("adj_rc_pp_#{round}_#{n}", "txn_rc_pp_#{round}",
                  amount: 500,
                  customer: c.external_id
                )

        RealDb.race(
          for(r <- refunds, do: fn -> clocked(fn -> notify("adjustment.created", r) end) end)
        )

        settle_queued()

        db(fn ->
          assert Ledger.balance(c.account_id, "test") == 0,
                 "round #{round}: #{inspect(entries(c.account_id))}"

          assert Enum.sort(entries(c.account_id)) ==
                   Enum.sort([
                     {"purchase", credits(500)},
                     {"refund", -credits(250)},
                     {"refund", -credits(250)}
                   ])

          assert Repo.get_by!(BillingTransaction, external_id: "txn_rc_pp_#{round}").refunded_amount ==
                   1_000

          SpendHelpers.conserved!(%{id: c.account_id})
        end)
      end
    end

    test "expiry and the renewal at the same instant: the old period ends, the new one is granted once",
         %{pro: pro} do
      t1 = ~U[2027-01-21 04:30:51Z]
      t2 = ~U[2027-02-21 04:30:51Z]

      for round <- 1..@rounds do
        sub_id = "sub_rc_er_#{round}"

        c =
          db(fn ->
            c = buyer(round)
            order = order_for(c, pro, "subscription")

            {:ok, _} =
              notify(
                "subscription.created",
                sub(sub_id, c.external_id,
                  price: "pri_rc_pro",
                  period: @period,
                  updated_at: ~U[2026-12-21 04:30:52Z]
                )
              )

            {:ok, :processed} =
              notify(
                "transaction.completed",
                txn(
                  id: "txn_rc_er1_#{round}",
                  customer: c.external_id,
                  sub: sub_id,
                  items: [item("pri_rc_pro", pro)],
                  period: @period,
                  order: order,
                  updated_at: ~U[2026-12-21 04:30:52Z]
                )
              )

            c
          end)

        renewal =
          txn(
            id: "txn_rc_er2_#{round}",
            customer: c.external_id,
            sub: sub_id,
            origin: "subscription_recurring",
            items: [item("pri_rc_pro", pro)],
            period: {t1, t2},
            updated_at: t1,
            billed_at: t1
          )

        at_t1 = fn fun ->
          fn ->
            StabileoRepo.Clock.set(t1)
            fun.()
          end
        end

        RealDb.race([
          at_t1.(fn -> Ledger.expire_account(c.account_id, "test") end),
          at_t1.(fn -> notify("transaction.completed", renewal) end)
        ])

        db(fn ->
          StabileoRepo.Clock.set(t1)
          {:ok, _} = Ledger.expire_account(c.account_id, "test")

          assert Ledger.balance(c.account_id, "test") == credits(1_000),
                 "round #{round}: #{inspect(entries(c.account_id))}"

          kinds = for {k, _} <- entries(c.account_id), do: k
          assert Enum.count(kinds, &(&1 == "subscription_grant")) == 2
          assert Enum.count(kinds, &(&1 == "expiry")) == 1
          SpendHelpers.conserved!(%{id: c.account_id})
        end)
      end
    end

    test "two managers restore the same reversed chargeback at once: restored once", %{pack: pack} do
      {c, admins} =
        db(fn ->
          c = buyer(6)
          order = order_for(c, pack, "credit_pack")
          {:ok, :processed} = notify("transaction.completed", pack_txn(c, order, "txn_rc_cb"))

          cb =
            adjustment("adj_rc_cb", "txn_rc_cb",
              action: "chargeback",
              type: "full",
              amount: 1_000,
              customer: c.external_id
            )

          {:ok, :processed} = notify("adjustment.created", cb)

          rv =
            adjustment("adj_rc_rv", "txn_rc_cb",
              action: "chargeback_reverse",
              type: "full",
              amount: 1_000,
              customer: c.external_id
            )

          {:ok, :processed} = notify("adjustment.created", rv)
          {c, [staff(), staff()]}
        end)

      adj =
        db(fn ->
          Repo.get_by!(StabileoRepo.Schemas.BillingAdjustment, external_id: "adj_rc_cb")
        end)

      outcomes =
        RealDb.race(
          for admin <- admins do
            fn ->
              after_now(fn ->
                StabileoBilling.Admin.restore_chargeback(admin, adj.id, %{
                  "reason" => "reviewed the reversal"
                })
              end)
            end
          end
        )

      assert Enum.count(outcomes, &match?({:ok, _}, &1)) >= 1, inspect(outcomes)

      db(fn ->
        kinds = for {k, _} <- entries(c.account_id), do: k

        assert Enum.count(kinds, &(&1 == "chargeback_reversal")) == 1,
               inspect(entries(c.account_id))

        StabileoRepo.Clock.set(DateTime.add(DateTime.utc_now(), 60))
        assert Ledger.balance(c.account_id, "test") == credits(500)
        assert Repo.aggregate(StabileoRepo.Schemas.AiScheduledGrant, :count) == 0

        assert Repo.get!(StabileoRepo.Schemas.BillingAdjustment, adj.id).credits_restored_micros ==
                 credits(500)

        SpendHelpers.conserved!(%{id: c.account_id})
      end)
    end

    test "a refund clicked in two tabs at once: one request, one call to Paddle, the other refused",
         %{pack: pack} do
      for round <- 1..@rounds do
        {:ok, remote} = Agent.start_link(fn -> 0 end)

        {txn, admins} =
          db(fn ->
            c = buyer(round)
            order = order_for(c, pack, "credit_pack")

            {:ok, :processed} =
              notify("transaction.completed", pack_txn(c, order, "txn_rc_rf_#{round}"))

            {Repo.get_by!(BillingTransaction, external_id: "txn_rc_rf_#{round}"),
             [staff(), staff()]}
          end)

        outcomes =
          RealDb.race(
            for admin <- admins do
              fn ->
                clocked(fn ->
                  StabileoBilling.HttpStub.put(fn :post, "/adjustments", _ ->
                    n = Agent.get_and_update(remote, &{&1 + 1, &1 + 1})

                    {:ok, 201,
                     %{
                       "data" => %{
                         "id" => "adj_rc_rf_#{round}_#{n}",
                         "status" => "pending_approval"
                       }
                     }}
                  end)

                  StabileoBilling.Admin.refund(admin, txn.id, %{
                    "type" => "full",
                    "reason" => "asked by email"
                  })
                end)
              end
            end
          )

        assert Agent.get(remote, & &1) == 1, "round #{round}: #{inspect(outcomes)}"
        assert Enum.count(outcomes, &match?({:ok, %{"id" => _}}, &1)) == 1

        assert Enum.count(outcomes, fn o ->
                 o == {:error, :billing_refund_in_flight} or match?({:error, {:validation, _}}, o)
               end) == 1

        db(fn ->
          assert [%{status: "sent"}] =
                   Repo.all(
                     from(r in StabileoRepo.Schemas.BillingRefundRequest,
                       where: r.transaction_id == ^txn.id
                     )
                   )
        end)
      end
    end

    test "two first subscriptions for one account at once: both stored, one kept, the other raised and queued for cancellation once",
         %{pro: pro} do
      for round <- 1..@rounds do
        c = db(fn -> buyer(round) end)

        subs =
          for n <- 1..2 do
            db(fn ->
              order = order_for(c, pro, "subscription")

              sub("sub_rc_dup_#{round}_#{n}", c.external_id,
                price: "pri_rc_pro",
                period: @period,
                updated_at: ~U[2026-12-21 04:30:52Z]
              )
              |> Map.put("custom_data", %{"order_id" => order.id})
            end)
          end

        outcomes =
          RealDb.race(
            for(s <- subs, do: fn -> clocked(fn -> notify("subscription.created", s) end) end)
          )

        assert Enum.sort(outcomes) == [ok: :processed, ok: :processed],
               "round #{round}: #{inspect(outcomes)}"

        db(fn ->
          stored =
            Repo.all(
              from(s in StabileoRepo.Schemas.BillingSubscription,
                where: s.account_id == ^c.account_id
              )
            )

          assert length(stored) == 2

          [issue] =
            Repo.all(
              from(i in BillingIssue,
                where: i.kind == "duplicate_subscription" and i.account_id == ^c.account_id
              )
            )

          [duplicate] = Enum.filter(stored, &StabileoBilling.Fulfillment.duplicate?/1)
          [kept] = stored -- [duplicate]
          assert issue.external_id == duplicate.external_id
          assert issue.details["kept"] == kept.external_id

          assert [_one] =
                   Repo.all(
                     from(j in Oban.Job,
                       where: fragment("?->>'subscription_id'", j.args) == ^duplicate.id
                     )
                   )

          assert Repo.aggregate(from(e in BillingEvent, where: e.status == "failed"), :count) == 0
        end)
      end
    end
  end

  defp seven do
    [
      {"transaction.updated", "draft", false, ~U[2026-12-21 04:29:02Z]},
      {"transaction.updated", "ready", false, ~U[2026-12-21 04:30:35Z]},
      {"transaction.paid", "paid", false, ~U[2026-12-21 04:30:51Z]},
      {"transaction.updated", "paid", false, ~U[2026-12-21 04:30:51Z]},
      {"transaction.updated", "paid", true, ~U[2026-12-21 04:30:52Z]},
      {"transaction.completed", "completed", true, ~U[2026-12-21 04:30:52Z]},
      {"transaction.updated", "completed", true, ~U[2026-12-21 04:30:52Z]}
    ]
  end

  defp staff do
    Factory.insert(:admin, %{
      email: Factory.unique_email("rcstaff") |> String.replace(~r/@.*/, "@example.com")
    })
  end

  defp order_for(customer, price, kind) do
    Repo.insert!(%BillingOrder{
      account_id: customer.account_id,
      price_id: price.id,
      provider: "paddle",
      mode: "test",
      kind: kind,
      status: "open"
    })
  end

  defp stub_checkout(id) do
    StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
      {:ok, 201, %{"data" => %{"id" => id, "checkout" => %{"url" => "https://example.test/pay"}}}}
    end)
  end

  defp settle_queued do
    db(fn ->
      for id <-
            Repo.all(
              from(e in BillingEvent,
                where: e.status != "processed" and e.status != "ignored",
                select: e.id
              )
            ) do
        clocked(fn -> StabileoBilling.Events.process(id) end)
      end
    end)
  end
end
