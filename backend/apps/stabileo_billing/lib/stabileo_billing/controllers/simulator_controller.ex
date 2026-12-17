defmodule StabileoBilling.Controllers.SimulatorController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoBilling.{JSON, Simulator}

  def pay(conn, %{"id" => id} = params) do
    with {:ok, order} <- Simulator.pay(conn.assigns.current_account, id, params) do
      json(conn, %{data: JSON.order(order)})
    end
  end

  def consume(conn, params) do
    with {:ok, balance} <- Simulator.consume(conn.assigns.current_account, params["credits"]) do
      json(conn, %{data: %{balance_micros: balance}})
    end
  end
end
