defmodule StabileoAi.ProviderJSON do
  @moduledoc "The admin site's OpenRouter page, for the person who asks: what they may change depends on who they are."

  alias StabileoAi.{Limits, Monitor}

  def status(%Plug.Conn{assigns: assigns}) do
    status = Monitor.status()

    limits =
      Map.merge(status.limits, %{
        access: Limits.access(assigns.current_account, assigns.current_session_id),
        changes: Enum.map(status.limits.changes, &change/1)
      })

    %{
      status
      | alerts: Enum.map(status.alerts, &alert/1),
        history: Enum.map(status.history, &alert/1),
        limits: limits
    }
  end

  def change(change) do
    change
    |> Map.take([
      :id,
      :origin,
      :status,
      :failure,
      :previous_micros,
      :requested_micros,
      :found_micros,
      :requested_at,
      :settled_at
    ])
    |> Map.put(:by, by(change.admin))
  end

  defp by(%{name: name}), do: name
  defp by(_nobody), do: nil

  defp alert(alert) do
    Map.take(alert, [
      :id,
      :kind,
      :level,
      :severity,
      :details,
      :opened_at,
      :resolved_at,
      :acknowledged_at,
      :delivery,
      :notified_at,
      :escalated_at
    ])
  end
end
