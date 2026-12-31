defmodule StabileoBilling.PermutationsTest do
  @moduledoc """
  The seven notifications of the 21-December Pro transaction in every order. The pure layer folds
  all 5,040 orders through `StabileoBilling.Versions` with the observed timestamps, with all of
  them tied, with all of them distinct, and with a contradictory final state; the database layer
  applies seeded families of orders through notifications with the subscription delivered before,
  between and after, and, tagged `:exhaustive` for the nightly run, all 5,040.

  Repeat a family with the seed printed in its failure message; run the nightly layer with
  `mix test test/stabileo_billing/permutations_test.exs --only exhaustive`.
  """

  use StabileoBilling.DataCase, async: false

  import StabileoBilling.PaddleBuilder

  alias StabileoAi.Ledger
  alias StabileoBilling.Versions
  alias StabileoRepo.Schemas.{BillingIssue, BillingTransaction}

  @observed [
    {"transaction.updated", "draft", false, ~U[2026-12-21 04:29:02Z]},
    {"transaction.updated", "ready", false, ~U[2026-12-21 04:30:35Z]},
    {"transaction.paid", "paid", false, ~U[2026-12-21 04:30:51Z]},
    {"transaction.updated", "paid", false, ~U[2026-12-21 04:30:51Z]},
    {"transaction.updated", "paid", true, ~U[2026-12-21 04:30:52Z]},
    {"transaction.completed", "completed", true, ~U[2026-12-21 04:30:52Z]},
    {"transaction.updated", "completed", true, ~U[2026-12-21 04:30:52Z]}
  ]
  @period {~U[2026-12-21 04:30:51Z], ~U[2027-01-21 04:30:51Z]}

  def permutations([]), do: [[]]
  def permutations(list), do: for(x <- list, rest <- permutations(list -- [x]), do: [x | rest])

  defp snapshot({_type, status, sub?, at}),
    do: %{status: status, updated_at: at, subscription_id: if(sub?, do: "sub_p")}

  defp forward?(nil, _next), do: true
  defp forward?(kept, next), do: DateTime.compare(next, kept) != :lt

  defp fold(order) do
    start = %{provider_updated_at: nil, status: "draft", external_subscription_id: nil}

    Enum.reduce(order, {start, []}, fn incoming, {kept, conflicts} ->
      case Versions.supersedes(incoming, kept) do
        :yes ->
          next = %{
            provider_updated_at: incoming.updated_at,
            status: incoming.status,
            external_subscription_id: incoming.subscription_id
          }

          assert forward?(kept.provider_updated_at, next.provider_updated_at)
          {next, conflicts}

        :no ->
          {kept, conflicts}

        {:conflict, details} ->
          {kept, [details | conflicts]}
      end
    end)
  end

  describe "pure: Versions over every order" do
    test "the observed timestamps: all 5,040 orders keep the completed snapshot with its subscription" do
      orders = permutations(Enum.map(@observed, &snapshot/1))
      assert length(orders) == 5_040

      for order <- orders do
        {kept, []} = fold(order)

        assert kept == %{
                 provider_updated_at: ~U[2026-12-21 04:30:52Z],
                 status: "completed",
                 external_subscription_id: "sub_p"
               },
               inspect(order)
      end
    end

    test "all seven at the same instant: all 5,040 orders still keep the completed one with its subscription" do
      tied =
        for {t, s, sub?, _} <- @observed, do: snapshot({t, s, sub?, ~U[2026-12-21 04:30:52Z]})

      for order <- permutations(tied) do
        {kept, []} = fold(order)

        assert kept.status == "completed" and kept.external_subscription_id == "sub_p",
               inspect(order)
      end
    end

    test "all seven at distinct instants: all 5,040 orders keep the latest" do
      distinct =
        for {{t, s, sub?, _}, n} <- Enum.with_index(@observed),
            do: snapshot({t, s, sub?, DateTime.add(~U[2026-12-21 04:29:00Z], n)})

      latest = List.last(distinct)

      for order <- permutations(distinct) do
        {kept, []} = fold(order)
        assert kept.provider_updated_at == latest.updated_at and kept.status == latest.status
      end
    end

    test "completed and canceled at the same instant: a conflict in every order, the first final state kept" do
      at = ~U[2026-12-21 04:30:52Z]
      a = %{status: "completed", updated_at: at, subscription_id: "sub_p"}
      b = %{status: "canceled", updated_at: at, subscription_id: "sub_p"}
      others = for {t, s, sub?, w} <- Enum.take(@observed, 5), do: snapshot({t, s, sub?, w})

      for order <- permutations(others ++ [a, b]) do
        {kept, conflicts} = fold(order)
        first = Enum.find(order, &(&1.status in ["completed", "canceled"]))
        assert kept.status == first.status
        assert [%{statuses: [_, _]}] = conflicts
      end
    end

    test "a snapshot without updated_at never replaces a dated one, and an older one never does" do
      kept = %{
        provider_updated_at: ~U[2026-12-21 04:30:52Z],
        status: "completed",
        external_subscription_id: "sub_p"
      }

      assert Versions.supersedes(%{updated_at: nil, status: "ready", subscription_id: nil}, kept) ==
               :no

      assert Versions.supersedes(
               %{
                 updated_at: ~U[2026-12-21 04:30:51Z],
                 status: "completed",
                 subscription_id: "sub_p"
               },
               kept
             ) == :no

      assert Versions.supersedes(%{updated_at: nil, status: "ready", subscription_id: nil}, %{
               kept
               | provider_updated_at: nil
             }) ==
               :yes
    end
  end

  setup do
    use_provider("paddle")
    StabileoRepo.Clock.set(~U[2026-12-21 05:00:00Z])
    on_exit(fn -> StabileoRepo.Clock.reset() end)
    pro = price("pro") |> link_price("pri_perm_pro")
    {:ok, pro: pro}
  end

  defp replay(pro, order, sub_at, n) do
    account = Factory.insert(:account)
    customer(account, "ctm_perm_#{n}")
    sub_id = "sub_perm_#{n}"
    txn_id = "txn_perm_#{n}"
    o = order(account, pro)

    sub_event = fn ->
      {:ok, _} =
        notify(
          "subscription.created",
          sub(sub_id, "ctm_perm_#{n}",
            price: "pri_perm_pro",
            period: @period,
            updated_at: ~U[2026-12-21 04:30:52Z]
          )
        )
    end

    events =
      for {{type, status, sub?, at}, k} <- order do
        fn ->
          payload =
            txn(
              id: txn_id,
              customer: "ctm_perm_#{n}",
              sub: if(sub?, do: sub_id),
              items: [item("pri_perm_pro", pro)],
              period: if(status in ["paid", "completed"], do: @period),
              order: o,
              status: status,
              updated_at: at,
              billed_at: ~U[2026-12-21 04:30:51Z]
            )

          {:ok, _} = notify(type, payload, "evt_perm_#{n}_#{k}")
        end
      end

    events |> List.insert_at(sub_at, sub_event) |> Enum.each(& &1.())

    for id <-
          Repo.all(
            from(e in StabileoRepo.Schemas.BillingEvent,
              where: e.status == "failed",
              select: e.id
            )
          ),
        do: StabileoBilling.Events.process(id)

    row = Repo.get_by!(BillingTransaction, external_id: txn_id)
    {account, row}
  end

  defp settled!(account, row, label) do
    assert row.status == "completed" and row.kind == "subscription_first", label
    assert row.subscription_id, label
    assert Ledger.balance(account.id, "test") == credits(1_000), label

    assert Repo.all(
             from(i in BillingIssue,
               where: i.status == "open" and i.account_id == ^account.id,
               select: i.kind
             )
           ) == [],
           label
  end

  describe "database: seeded families through notifications" do
    test "24 orders, the subscription before, between or after", %{pro: pro} do
      indexed = Enum.with_index(@observed, 1)

      for n <- 1..24 do
        seed = :erlang.phash2({:perm, n})
        :rand.seed(:exsss, {seed, 7, 11})
        order = Enum.shuffle(indexed)
        sub_at = :rand.uniform(8) - 1
        {account, row} = replay(pro, order, sub_at, n)

        settled!(
          account,
          row,
          "seed #{seed}, order #{inspect(Enum.map(order, &elem(&1, 1)))}, subscription at #{sub_at}"
        )
      end
    end

    test "the observed order and its reverse, with the subscription first and last", %{pro: pro} do
      indexed = Enum.with_index(@observed, 1)

      for {order, sub_at, n} <- [
            {indexed, 0, 101},
            {indexed, 7, 102},
            {Enum.reverse(indexed), 0, 103},
            {Enum.reverse(indexed), 7, 104}
          ] do
        {account, row} = replay(pro, order, sub_at, n)
        settled!(account, row, "family #{n}")
      end
    end
  end

  for chunk <- 0..20 do
    @tag :exhaustive
    @tag chunk: chunk
    test "database: orders #{chunk * 240 + 1} to #{chunk * 240 + 240} of 5,040, the subscription first",
         %{pro: pro, chunk: chunk} do
      @observed
      |> Enum.with_index(1)
      |> permutations()
      |> Enum.with_index(1)
      |> Enum.slice(chunk * 240, 240)
      |> Enum.each(fn {order, n} ->
        {account, row} = replay(pro, order, 0, 10_000 + n)
        settled!(account, row, "order #{n}: #{inspect(Enum.map(order, &elem(&1, 1)))}")
      end)
    end
  end
end
