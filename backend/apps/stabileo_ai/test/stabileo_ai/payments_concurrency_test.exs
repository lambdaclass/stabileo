defmodule StabileoAi.PaymentsConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAi.{Ledger, Payments, PaymentsHttpStub}
  alias StabileoRepo.{Factory, Features, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, AiLedgerEntry, AiPayment}

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_ai_service_enabled(true)
    {:ok, _} = Features.set_ai_purchases_enabled(true)
    account = Factory.insert(:account)

    PaymentsHttpStub.stub_everywhere(fn
      %{method: :post} -> {:ok, 200, PaymentsHttpStub.session("cs_race")}
      %{method: :get} -> {:ok, 200, PaymentsHttpStub.paid_session("cs_race")}
    end)

    on_exit(fn ->
      PaymentsHttpStub.clear_everywhere()
      Sandbox.mode(Repo, :auto)
      Repo.delete(%Account{id: account.id})
      SystemSettings.delete("ai_service_enabled")
      SystemSettings.delete("ai_purchases_enabled")
      Sandbox.mode(Repo, :manual)
    end)

    %{account: account}
  end

  test "the notification, the returning browser and the background check at once add the balance once",
       %{account: account} do
    {:ok, payment, _url} =
      Payments.start(account, %{"amount_cents" => 1_000}, "https://stabileo.test/ai-payment.html")

    {raw, headers} = PaymentsHttpStub.event("checkout.session.completed", %{id: "cs_race"})
    parent = self()

    callers = [
      fn -> Payments.notify("stripe", raw, headers) end,
      fn -> Payments.notify("stripe", raw, headers) end,
      fn -> Payments.refresh(account, payment.id) end,
      fn -> Payments.refresh(account, payment.id) end,
      fn -> Payments.settle(payment.id) end,
      fn -> Payments.settle(payment.id) end
    ]

    tasks =
      for call <- callers do
        Task.async(fn ->
          send(parent, {:ready, self()})

          receive do
            :go -> call.()
          end
        end)
      end

    pids = for _ <- tasks, do: receive(do: ({:ready, pid} -> pid))
    Enum.each(pids, &send(&1, :go))
    results = Task.await_many(tasks, 15_000)

    assert Enum.all?(results, &(&1 == :ok or match?({:ok, %AiPayment{status: "paid"}}, &1)))

    entries = Repo.all(from(e in AiLedgerEntry, where: e.account_id == ^account.id))
    assert [%{kind: "purchase", amount_micros: 10_000_000}] = entries
    assert Ledger.balance(account.id) == 10_000_000
    assert Repo.get!(AiPayment, payment.id).status == "paid"
  end
end
