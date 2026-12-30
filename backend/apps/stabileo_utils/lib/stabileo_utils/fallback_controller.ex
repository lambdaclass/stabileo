defmodule StabileoUtils.FallbackController do
  @moduledoc """
  Translates controller action results into JSON responses. The fallback
  controller for every API controller in the umbrella.
  """

  use StabileoUtils.Controller

  import Plug.Conn

  @assignment_conflicts %{
    stale_revision: "A newer version of this attempt was already saved",
    assignment_limit_reached: "You have reached the maximum number of assignments",
    assignment_started: "The exercise cannot change once someone has started",
    assignment_not_open: "This assignment is not open yet",
    assignment_closed: "This assignment is closed",
    attempt_closed: "The time for this attempt is over",
    attempt_submitted: "This attempt was already submitted"
  }

  @limit_errors %{
    ai_limit_not_allowed: {:forbidden, "You are not among those who may change the limit"},
    reauthenticate: {:forbidden, "Sign in again to change the limit"},
    ai_limits_not_configured: {:conflict, "This deployment cannot change the limit"},
    ai_limit_busy: {:conflict, "Another change of the limit is still open"},
    ai_limit_changed: {:conflict, "The limit is not the one that was shown any more"},
    ai_limit_wrong_key:
      {:conflict, "The key this deployment would change is not the one it uses"},
    ai_limit_too_low: {:unprocessable_entity, "It would leave less than the reserve"},
    ai_limit_unread: {:bad_gateway, "OpenRouter did not say what the limit is. Nothing was sent"},
    ai_limit_not_made: {:bad_gateway, "OpenRouter did not make the change"}
  }

  def call(conn, {:error, :not_found}) do
    error(conn, :not_found, "not_found", "Resource not found")
  end

  def call(conn, {:error, :unauthorized}) do
    error(conn, :unauthorized, "unauthorized", "Authentication required")
  end

  def call(conn, {:error, :forbidden}) do
    error(conn, :forbidden, "forbidden", "Permission denied")
  end

  def call(conn, {:error, :invalid_credentials}) do
    error(conn, :unauthorized, "invalid_credentials", "Invalid email or password")
  end

  def call(conn, {:error, :account_disabled}) do
    error(conn, :forbidden, "account_disabled", "Account is disabled")
  end

  def call(conn, {:error, :user_login_disabled}) do
    error(conn, :forbidden, "user_login_disabled", "Sign-in is currently disabled")
  end

  def call(conn, {:error, :cloud_projects_disabled}) do
    error(conn, :forbidden, "cloud_projects_disabled", "Cloud projects are currently disabled")
  end

  def call(conn, {:error, :assignments_disabled}) do
    error(conn, :forbidden, "assignments_disabled", "Assignments are currently disabled")
  end

  def call(conn, {:error, reason}) when is_map_key(@assignment_conflicts, reason) do
    error(conn, :conflict, to_string(reason), Map.fetch!(@assignment_conflicts, reason))
  end

  def call(conn, {:error, :autoresearch_disabled}) do
    error(
      conn,
      :forbidden,
      "autoresearch_disabled",
      "Autoresearch loop is currently turned off"
    )
  end

  def call(conn, {:error, reason}) when is_map_key(@limit_errors, reason) do
    {status, message} = Map.fetch!(@limit_errors, reason)
    error(conn, status, to_string(reason), message)
  end

  def call(conn, {:error, {:ai_raise_blocked, reason}}) do
    conn
    |> put_status(:conflict)
    |> json(%{
      error: "ai_raise_blocked",
      message: "The automatic raise would not act as things are",
      details: %{reason: [to_string(reason)]}
    })
  end

  def call(conn, {:error, :ai_channel_not_configured}) do
    error(
      conn,
      :conflict,
      "ai_channel_not_configured",
      "This deployment has no channel to send alerts on"
    )
  end

  def call(conn, {:error, :ai_channel_failed}) do
    error(conn, :bad_gateway, "ai_channel_failed", "The alert channel did not take the message")
  end

  def call(conn, {:error, :project_limit_reached}) do
    error(
      conn,
      :conflict,
      "project_limit_reached",
      "You have reached the maximum number of cloud projects"
    )
  end

  def call(conn, {:error, :project_conflict}) do
    error(
      conn,
      :conflict,
      "project_conflict",
      "The project was saved from somewhere else since it was opened"
    )
  end

  def call(conn, {:error, :ai_service_disabled}) do
    error(conn, :forbidden, "ai_service_disabled", "Stabileo AI is currently disabled")
  end

  def call(conn, {:error, :ai_provider_unavailable}) do
    error(
      conn,
      :service_unavailable,
      "provider_unavailable",
      "This AI provider is not available here"
    )
  end

  def call(conn, {:error, :ai_provider_error}) do
    error(conn, :bad_gateway, "provider_error", "The AI provider could not be reached")
  end

  def call(conn, {:error, {:ai_interrupted, retry_after}}) do
    conn = if retry_after, do: put_resp_header(conn, "retry-after", "#{retry_after}"), else: conn

    error(
      conn,
      :service_unavailable,
      "ai_interrupted",
      "Stabileo AI is interrupted for a moment. Nothing was charged"
    )
  end

  def call(conn, {:error, :ai_content_refused}) do
    error(conn, :bad_request, "content_refused", "The AI provider refused what was asked")
  end

  def call(conn, {:error, :ai_request_refused}) do
    error(conn, :bad_request, "request_refused", "The AI provider refused this request")
  end

  def call(conn, {:error, :ai_insufficient_balance}) do
    error(conn, :payment_required, "insufficient_balance", "Your AI balance has run out")
  end

  def call(conn, {:error, :ai_request_in_flight}) do
    error(conn, :conflict, "request_in_flight", "Another AI request of yours is still running")
  end

  def call(conn, {:error, :ai_purchases_disabled}) do
    error(conn, :forbidden, "ai_purchases_disabled", "Buying balance is currently disabled")
  end

  def call(conn, {:error, :ai_payment_source_unavailable}) do
    error(
      conn,
      :service_unavailable,
      "payment_source_unavailable",
      "Payments are not set up here"
    )
  end

  def call(conn, {:error, :ai_payment_source_error}) do
    error(conn, :bad_gateway, "payment_source_error", "The payment could not be started")
  end

  def call(conn, {:error, :ai_rate_limited}) do
    error(conn, :too_many_requests, "rate_limited", "Too many requests. Try again later.")
  end

  def call(conn, {:error, :research_not_allowed}) do
    error(
      conn,
      :forbidden,
      "research_not_allowed",
      "The owner does not allow research with this project"
    )
  end

  def call(conn, {:error, :cannot_remove_self}) do
    error(conn, :unprocessable_entity, "cannot_remove_self", "You cannot remove your own email")
  end

  def call(conn, {:error, :cannot_disable_self}) do
    error(
      conn,
      :unprocessable_entity,
      "cannot_disable_self",
      "You cannot disable your own account"
    )
  end

  def call(conn, {:error, %Ecto.Changeset{} = changeset}) do
    conn
    |> put_status(:unprocessable_entity)
    |> json(%{
      error: "validation_error",
      message: "Validation failed",
      details: format_changeset_errors(changeset)
    })
  end

  def call(conn, {:error, {:validation, errors}}) when is_map(errors) do
    conn
    |> put_status(:unprocessable_entity)
    |> json(%{error: "validation_error", message: "Validation failed", details: errors})
  end

  def call(conn, {:error, {:bad_request, message}}) when is_binary(message) do
    error(conn, :bad_request, "bad_request", message)
  end

  def call(conn, {:error, {:conflict, message}}) when is_binary(message) do
    error(conn, :conflict, "conflict", message)
  end

  def call(conn, {:error, reason}) when is_atom(reason) do
    error(conn, :bad_request, to_string(reason), humanize(reason))
  end

  defp error(conn, status, code, message) do
    conn
    |> put_status(status)
    |> json(%{error: code, message: message})
  end

  defp format_changeset_errors(changeset) do
    Ecto.Changeset.traverse_errors(changeset, fn {msg, opts} ->
      Regex.replace(~r"%{(\w+)}", msg, fn _, key ->
        opts |> Keyword.get(String.to_existing_atom(key), key) |> to_string()
      end)
    end)
  end

  defp humanize(reason) do
    reason
    |> to_string()
    |> String.replace("_", " ")
    |> String.capitalize()
  end
end
