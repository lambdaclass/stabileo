defmodule StabileoAi.Workers.PendingPayments do
  @moduledoc """
  Asks the payment source about each payment still pending, for the cases the
  notification and the returning browser both miss.
  """

  use Oban.Worker, queue: :ai_payments, max_attempts: 1

  require Logger

  alias StabileoAi.Payments

  @impl Oban.Worker
  def perform(_job) do
    Enum.each(Payments.stale_pending(), &settle/1)
  end

  defp settle(id) do
    case Payments.settle(id) do
      {:ok, _payment} -> :ok
      {:error, reason} -> Logger.warning("AI payment #{id} not settled: #{inspect(reason)}")
    end
  end
end
