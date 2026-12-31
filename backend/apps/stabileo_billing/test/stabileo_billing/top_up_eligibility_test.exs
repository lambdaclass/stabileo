defmodule StabileoBilling.TopUpEligibilityTest do
  @moduledoc """
  The launch rule for top-ups, decided by `StabileoBilling.Eligibility` and applied when a
  checkout opens or is reused: a live Stabileo+ whose included credits ran out. Packs, promotions and
  grants still to start never count as included credits; open holds do; below one credit counts as
  run out. A pack already paid is always granted, whatever the rule says by then.
  """

  use StabileoBilling.ConnCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.{Checkout, Eligibility}
  alias StabileoRepo.Clock

  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  setup do
    use_provider("paddle")
    Clock.set(~U[2026-12-22 12:00:00Z])
    on_exit(fn -> Clock.reset() end)
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_tu_pro")
    pack = price("credits_500") |> link_price("pri_tu_500")
    customer(account, "ctm_tu")
    {:ok, account: account, pro: pro, pack: pack, token: log_in(account)}
  end

  defp subscribe(account, pro, opts \\ []) do
    {:ok, _} =
      notify(
        "subscription.created",
        sub(
          "sub_tu",
          "ctm_tu",
          Keyword.merge(
            [price: "pri_tu_pro", period: @period, updated_at: ~U[2026-12-21 04:30:52Z]],
            opts
          )
        )
      )

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_tu_pro",
          customer: "ctm_tu",
          sub: "sub_tu",
          items: [item("pri_tu_pro", pro)],
          period: @period,
          order: order(account, pro),
          updated_at: ~U[2026-12-21 04:30:52Z],
          billed_at: ~U[2026-12-21 04:30:51Z]
        )
      )
  end

  defp spend(account, n) do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(Ledger.lock(account.id, "test"), "usage", -credits(n), %{
            source: "test",
            external_id: "spend-#{System.unique_integer([:positive])}"
          })
      end)
  end

  defp pack_grant(account, n, origin \\ "purchase") do
    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(
            Ledger.lock(account.id, "test"),
            if(origin == "promo", do: "promo_grant", else: "purchase"),
            credits(n),
            %{
              source: "test",
              external_id: "extra-#{System.unique_integer([:positive])}",
              lot: %{origin: origin}
            }
          )
      end)
  end

  defp open(account, pack) do
    StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
      {:ok, 201,
       %{"data" => %{"id" => "txn_tu_open", "checkout" => %{"url" => "https://example.test/pay"}}}}
    end)

    Checkout.start(account, %{"price_id" => pack.id})
  end

  test "free account: refused as plan required, from the rule, the checkout and the API", %{
    account: a,
    pack: pack,
    token: token
  } do
    assert %{allowed: false, reason: "plan_required", rule: "plan_exhausted"} =
             Eligibility.top_up(a.id, "test")

    assert open(a, pack) == {:error, :billing_plan_required}
    body = json_body(request(:post, "/checkout", %{"price_id" => pack.id}, token), 409)
    assert body["error"] == "billing_plan_required"

    assert json_body(request(:get, "/account", %{}, token), 200)["data"]["top_up"]["reason"] ==
             "plan_required"
  end

  test "Stabileo+ with included credits left: refused with that reason and the figures behind it",
       %{
         account: a,
         pro: pro,
         pack: pack,
         token: token
       } do
    subscribe(a, pro)
    spend(a, 400)
    e = Eligibility.top_up(a.id, "test")
    assert %{allowed: false, reason: "included_credits_left"} = e
    assert e.quota.left_micros == credits(600) and e.quota.included_left_micros == credits(600)
    assert open(a, pack) == {:error, {:billing_top_up_not_allowed, "included_credits_left"}}
    body = json_body(request(:post, "/checkout", %{"price_id" => pack.id}, token), 409)

    assert body["error"] == "billing_top_up_not_allowed" and
             body["details"]["reason"] == "included_credits_left"

    view = json_body(request(:get, "/account", %{}, token), 200)["data"]["top_up"]
    assert view["allowed"] == false and view["quota"]["left_micros"] == credits(600)
  end

  test "Stabileo+ with the included credits spent and packs or promotions left: allowed; extras never count",
       %{account: a, pro: pro, pack: pack} do
    subscribe(a, pro)
    pack_grant(a, 500)
    pack_grant(a, 50, "promo")
    spend(a, 1_000)
    assert Ledger.balance(a.id, "test") == credits(550)

    assert %{allowed: true, reason: nil, quota: %{left_micros: 0}} =
             Eligibility.top_up(a.id, "test")

    assert {:ok, order, _} = open(a, pack)
    assert order.kind == "credit_pack"
  end

  test "open holds count against what is left, and less than one credit counts as run out", %{
    account: a,
    pro: pro
  } do
    subscribe(a, pro)
    spend(a, 900)
    hold = StabileoBilling.SpendHelpers.reserve!(a, "chat")
    held = hold.reserved_micros - hold.consumed_micros
    e = Eligibility.top_up(a.id, "test")
    assert e.quota.held_micros == held
    assert e.quota.left_micros == max(0, credits(100) - held)
    spend(a, 99)
    {:ok, _} = StabileoBilling.Spend.release(a, hold.id)
    e = Eligibility.top_up(a.id, "test")
    assert e.quota.left_micros == credits(1) and e.allowed == false

    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(Ledger.lock(a.id, "test"), "usage", -5_000, %{
            source: "test",
            external_id: "half"
          })
      end)

    assert %{allowed: true, quota: %{left_micros: 5_000}} = Eligibility.top_up(a.id, "test")
  end

  test "a cancellation scheduled: still Stabileo+ until the end, the rule applies, the pending decision is exposed",
       %{account: a, pro: pro} do
    subscribe(a, pro,
      scheduled: %{
        "action" => "cancel",
        "effective_at" => "2027-01-21T04:30:51Z",
        "resume_at" => nil
      }
    )

    spend(a, 1_000)

    assert %{allowed: true, pending_decisions: ["top_up_while_canceling"]} =
             Eligibility.top_up(a.id, "test")
  end

  test "an expired period: no live plan, refused", %{account: a, pro: pro} do
    subscribe(a, pro)

    {:ok, :processed} =
      notify(
        "subscription.canceled",
        sub("sub_tu", "ctm_tu",
          price: "pri_tu_pro",
          status: "canceled",
          canceled_at: ~U[2027-01-21 04:30:51Z],
          updated_at: ~U[2027-01-21 04:30:52Z]
        )
      )

    Clock.set(~U[2027-01-22 00:00:00Z])
    assert %{allowed: false, reason: "plan_required"} = Eligibility.top_up(a.id, "test")
  end

  test "a pack paid after the rule stopped allowing it is still granted, with no issue", %{
    account: a,
    pro: pro,
    pack: pack
  } do
    subscribe(a, pro)
    spend(a, 1_000)
    {:ok, order, _} = open(a, pack)
    pack_grant(a, 300, "promo")

    Repo.update_all(
      from(l in StabileoRepo.Schemas.AiCreditLot,
        where: l.account_id == ^a.id and l.origin == "subscription"
      ),
      inc: [remaining_micros: credits(10)]
    )

    {:ok, _} =
      Repo.transaction(fn ->
        {:ok, _, _} =
          Ledger.post(Ledger.lock(a.id, "test"), "admin_grant", credits(10), %{
            source: "test",
            external_id: "fix-balance"
          })
      end)

    assert %{allowed: false} = Eligibility.top_up(a.id, "test")

    {:ok, :processed} =
      notify(
        "transaction.completed",
        txn(
          id: "txn_tu_open",
          customer: "ctm_tu",
          order: order,
          items: [item("pri_tu_500", pack)],
          billed_at: ~U[2026-12-22 12:00:00Z]
        )
      )

    assert Repo.get_by!(StabileoRepo.Schemas.BillingTransaction, external_id: "txn_tu_open").credits_granted_micros ==
             credits(500)

    assert Repo.all(from(i in StabileoRepo.Schemas.BillingIssue, where: i.status == "open")) == []
  end

  test "the lab policy sells to anyone, and with packs_require_plan to Stabileo+ only", %{
    account: a
  } do
    StabileoBilling.DataCase.lab_top_ups()
    assert %{allowed: true, rule: "anyone"} = Eligibility.top_up(a.id, "test")
    policy = StabileoRepo.Features.ai_credit_policy("test") |> Map.put("packs_require_plan", true)
    {:ok, _} = StabileoRepo.Features.set_ai_credit_policy(policy, "test")

    assert %{allowed: false, reason: "plan_required", rule: "anyone"} =
             Eligibility.top_up(a.id, "test")
  end

  test "nothing is sold while a credit rule is undecided, and what was paid is still granted", %{
    account: a,
    pro: pro,
    token: token
  } do
    undecided = %{"refund_reach" => "undecided"}
    {:ok, _} = StabileoRepo.Features.set_ai_credit_policy(undecided, "test")

    assert Checkout.start(a, %{"price_id" => pro.id}) == {:error, :billing_policy_undecided}
    refute_received {:paddle_request, _, _, _, _}
    assert Repo.aggregate(StabileoRepo.Schemas.BillingOrder, :count) == 0

    conn = request(:post, "/checkout", %{"price_id" => pro.id}, token)
    assert conn.status == 409
    assert conn.resp_body =~ "pending credit rules"

    {:ok, :processed} = subscribe(a, pro)
    assert Ledger.balance(a.id, "test") == credits(1_000)
  end

  test "the policy only takes known values" do
    assert {:error, {:validation, %{"top_ups" => [_]}}} =
             StabileoAi.CreditPolicy.validate(%{"top_ups" => "everyone"}, "test")

    assert {:ok, %{"top_ups" => "plan"}} =
             StabileoAi.CreditPolicy.validate(%{"top_ups" => "plan"}, "test")

    assert StabileoAi.CreditPolicy.defaults("live")["top_ups"] == "plan_exhausted"
    assert StabileoAi.CreditPolicy.defaults("test")["top_ups"] == "plan_exhausted"
  end
end
