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

  @site_conflicts %{
    site_limit_reached: "You have reached the maximum number of sites",
    site_conflict: "The site was saved from somewhere else since it was opened",
    party_limit_reached: "The site has reached its maximum number of parties",
    party_in_use: "This party still has people or documents",
    document_conflict: "The document was saved from somewhere else since it was opened",
    document_locked: "This document no longer takes that change",
    document_state: "The document is not in a state that allows this",
    document_empty: "The document has neither text nor files",
    site_storage_full: "The site has no room for more files",
    member_limit_reached: "The site has reached its maximum number of people",
    opener_stays: "The account that opened the site always manages it",
    invitation_used: "This invitation was already used"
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

  def call(conn, {:error, :sites_disabled}) do
    error(conn, :forbidden, "sites_disabled", "Construction sites are currently disabled")
  end

  def call(conn, {:error, reason}) when is_map_key(@site_conflicts, reason) do
    error(conn, :conflict, to_string(reason), Map.fetch!(@site_conflicts, reason))
  end

  def call(conn, {:error, :file_too_large}) do
    error(conn, :request_entity_too_large, "file_too_large", "The file is too large")
  end

  def call(conn, {:error, :unsupported_format}) do
    error(
      conn,
      :unsupported_media_type,
      "unsupported_format",
      "This kind of file is not supported"
    )
  end

  def call(conn, {:error, :storage_unavailable}) do
    error(conn, :service_unavailable, "storage_unavailable", "Files cannot be kept right now")
  end

  def call(conn, {:error, :invitation_expired}) do
    error(conn, :gone, "invitation_expired", "This invitation has expired")
  end

  def call(conn, {:error, :invitation_for_another_address}) do
    error(
      conn,
      :forbidden,
      "invitation_for_another_address",
      "This invitation was sent to another email address"
    )
  end

  def call(conn, {:error, :autoresearch_disabled}) do
    error(
      conn,
      :forbidden,
      "autoresearch_disabled",
      "Autoresearch loop is currently turned off"
    )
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
