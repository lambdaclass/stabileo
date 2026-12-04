defmodule StabileoInsights.Controllers.Admin.InsightsController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoInsights.{FeedbackInbox, Period, Summary}

  def summary(conn, params) do
    with {:ok, period} <- Period.parse(params),
         {:ok, institution} <- institution(params["institution"]) do
      opts = Map.merge(period, %{segment: params["segment"], institution: institution})
      json(conn, %{data: Summary.build(opts)})
    end
  end

  defp institution(nil), do: {:ok, nil}
  defp institution(""), do: {:ok, nil}

  defp institution(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, {:validation, %{institution: ["is not an institution id"]}}}
    end
  end

  def feedback(conn, params) do
    {rows, meta} = FeedbackInbox.list(params)
    json(conn, %{data: Enum.map(rows, &feedback_json/1), meta: meta})
  end

  def update_feedback(conn, %{"id" => id} = params) do
    with {:ok, feedback} <-
           FeedbackInbox.set_status(conn.assigns.current_account, id, params["status"]) do
      json(conn, %{data: feedback_json(feedback)})
    end
  end

  defp feedback_json(feedback) do
    %{
      id: feedback.id,
      kind: feedback.kind,
      message: feedback.message,
      contact_email: feedback.contact_email,
      page: feedback.page,
      app_version: feedback.app_version,
      user_agent: feedback.user_agent,
      model_link: feedback.model_link,
      status: feedback.status,
      account:
        feedback.account &&
          %{id: feedback.account.id, email: feedback.account.email, name: feedback.account.name},
      inserted_at: feedback.inserted_at,
      updated_at: feedback.updated_at
    }
  end
end
