defmodule StabileoBilling.Controllers.SpendController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoBilling.Spend

  def show(conn, _params) do
    with :ok <- enabled(), do: json(conn, %{data: Spend.summary(me(conn))})
  end

  def set_limits(conn, params) do
    with :ok <- enabled(), {:ok, _} <- Spend.set_limits(me(conn), params) do
      json(conn, %{data: Spend.summary(me(conn))})
    end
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

  def consume(conn, %{"id" => id} = params) do
    with :ok <- enabled(),
         {:ok, hold} <- Spend.consume(me(conn), id, params),
         do: json(conn, %{data: hold(hold)})
  end

  def release(conn, %{"id" => id}) do
    with :ok <- enabled(),
         {:ok, hold} <- Spend.release(me(conn), id),
         do: json(conn, %{data: hold(hold)})
  end

  def history(conn, _params) do
    with :ok <- enabled(), do: json(conn, %{data: Spend.history(me(conn))})
  end

  defp hold(h),
    do:
      Map.take(h, [
        :id,
        :operation,
        :idempotency_key,
        :reserved_micros,
        :consumed_micros,
        :status,
        :expires_at,
        :closed_at,
        :inserted_at
      ])

  defp me(conn), do: conn.assigns.current_account

  defp enabled, do: if(StabileoBilling.enabled?(), do: :ok, else: {:error, :billing_disabled})
end
