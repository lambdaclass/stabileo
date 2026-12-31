defmodule StabileoAi.Workers.AlertDelivery do
  @moduledoc """
  Sends one message for the alerts that rose, cleared or went unanswered together. A server that
  stops between sending and recording it sends that message once more; none is lost.
  """

  use Oban.Worker, queue: :ai_monitor, max_attempts: 5

  alias StabileoAi.Monitor.{Alerts, Channel, Messages, Settings}

  @impl Oban.Worker
  def backoff(%Oban.Job{attempt: attempt}), do: 15 * Integer.pow(2, attempt - 1)

  @impl Oban.Worker
  def perform(
        %Oban.Job{args: %{"event" => event, "environment" => environment, "alerts" => ids}} = job
      ) do
    case event |> relevant(Alerts.by_ids(ids)) do
      [] ->
        :ok

      alerts ->
        event |> send_to(environment, alerts) |> record(event, Enum.map(alerts, & &1.id), job)
    end
  end

  defp relevant("cleared", alerts), do: Enum.filter(alerts, &(&1.status == "resolved"))

  defp relevant("escalated", alerts),
    do: Enum.filter(alerts, &(&1.status == "open" and is_nil(&1.acknowledged_at)))

  defp relevant(_event, alerts), do: Enum.filter(alerts, &(&1.status == "open"))

  defp send_to(event, environment, alerts) do
    message = Messages.compose(event, environment, alerts, Settings.current()["language"])
    Channel.send(if(event == "escalated", do: :escalation, else: :main), message)
  end

  defp record(:ok, "cleared", _ids, _job), do: :ok

  defp record(:ok, _event, ids, _job) do
    Alerts.delivered(ids, DateTime.utc_now() |> DateTime.truncate(:second))
    :ok
  end

  defp record({:error, :not_configured}, _event, ids, _job) do
    Alerts.undelivered(ids, "off")
    :ok
  end

  defp record({:error, reason}, event, ids, job) do
    if event != "cleared" and job.attempt >= job.max_attempts,
      do: Alerts.undelivered(ids, "failed")

    {:error, reason}
  end
end
