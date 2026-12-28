defmodule StabileoBilling.Controllers.SpendController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoBilling.{SandboxAi, Spend}

  def show(conn, _params) do
    with :ok <- enabled(),
         {:ok, summary} <- Spend.summary(me(conn)),
         do: json(conn, %{data: summary})
  end

  def set_limits(conn, params) do
    with :ok <- enabled(),
         {:ok, _} <- Spend.set_limits(me(conn), params),
         {:ok, summary} <- Spend.summary(me(conn)),
         do: json(conn, %{data: summary})
  end

  def estimate(conn, params) do
    with :ok <- enabled(),
         {:ok, estimate} <- Spend.estimate(me(conn), params),
         do: json(conn, %{data: estimate})
  end

  def reserve(conn, params) do
    with :ok <- enabled(), {:ok, hold} <- Spend.reserve(me(conn), params) do
      conn |> put_status(:created) |> json(%{data: hold(hold)})
    end
  end

  def hold(conn, %{"id" => id}) do
    with :ok <- enabled(), {:ok, %{hold: hold, events: events}} <- Spend.hold(me(conn), id) do
      json(conn, %{data: Map.put(hold(hold), :events, Enum.map(events, &event/1))})
    end
  end

  def lookup(conn, params) do
    with :ok <- enabled(),
         {:ok, %{hold: hold, events: events}} <-
           Spend.hold_by_key(me(conn), params["idempotency_key"]) do
      json(conn, %{data: Map.put(hold(hold), :events, Enum.map(events, &event/1))})
    end
  end

  def close(conn, %{"id" => id} = params) do
    with :ok <- enabled(),
         {:ok, hold} <- Spend.close(me(conn), id, params["outcome"]),
         do: json(conn, %{data: hold(hold)})
  end

  def simulate(conn, %{"id" => id}) do
    with :ok <- enabled(), {:ok, run} <- SandboxAi.simulate(me(conn), id) do
      json(conn, %{data: Map.put(hold(run.hold), :steps, run.steps)})
    end
  end

  def history(conn, _params) do
    with :ok <- enabled(), do: json(conn, %{data: Spend.history(me(conn))})
  end

  @doc false
  def hold(h),
    do:
      h
      |> Map.take([
        :id,
        :operation,
        :tier,
        :model,
        :sheets,
        :quote_id,
        :idempotency_key,
        :reserved_micros,
        :consumed_micros,
        :steps,
        :status,
        :expires_at,
        :closed_at,
        :inserted_at
      ])
      |> Map.put(:covers, StabileoBilling.Estimates.requests(h.operation))

  defp event(e),
    do: Map.take(e, [:id, :kind, :step_key, :micros, :detail, :inserted_at])

  defp me(conn), do: conn.assigns.current_account

  defp enabled, do: if(StabileoBilling.enabled?(), do: :ok, else: {:error, :billing_disabled})
end
