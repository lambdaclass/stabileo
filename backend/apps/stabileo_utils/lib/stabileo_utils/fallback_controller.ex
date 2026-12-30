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

  def call(conn, {:error, :account_unavailable}) do
    error(conn, :forbidden, "account_disabled", "Account is disabled")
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

  def call(conn, {:error, {:ledger_unavailable, _reason}}) do
    error(
      conn,
      :service_unavailable,
      "ledger_unavailable",
      "The erasure register does not answer, so nothing was erased. An execution finishes on its own once it does"
    )
  end

  @privacy_conflicts %{
    erasure_in_progress: "An erasure of this account is in progress",
    invalid_transition: "The request cannot move to that state from where it is",
    not_verified: "The request has not been verified",
    not_restricted: "The request has not been restricted",
    not_in_review: "The request is not waiting for a review",
    no_account: "The request names no account",
    tasks_pending: "The request still has open tasks",
    erasure_already_open: "An erasure of this account is already open",
    third_party_data: "That would remove other people's data",
    answer_before_action:
      "The answer recorded was sent before the erasure finished; record the one sent after it",
    sends_unsettled: "A conversion being sent when the request ran has no outcome yet",
    task_changed: "The task changed since it was opened; read it again",
    items_changed: "Some of the chosen elements are no longer there; read them again",
    receipt_missing: "Record the acknowledgement with its code before closing",
    answer_missing: "Record the answer sent to the person before closing",
    request_closed: "The request is closed",
    review_pending: "Decisions on data shared with other people are pending",
    register_pending: "The erasure is not yet in the register a restored backup is compared with",
    self_service_off:
      "Accounts are not erased from the profile now; write to contact@stabileo.com",
    review_decided: "That review has already been decided",
    identity_conflict: "The account and the address given name different accounts",
    account_already_linked: "The request already names an account",
    reauth_used: "That confirmation was already used"
  }

  def call(conn, {:error, reason}) when is_map_key(@privacy_conflicts, reason) do
    error(conn, :conflict, to_string(reason), Map.fetch!(@privacy_conflicts, reason))
  end

  def call(conn, {:error, :reauth_required}) do
    error(conn, :forbidden, "reauth_required", "Sign in with Google again to confirm")
  end

  def call(conn, {:error, :research_downloads_suspended}) do
    error(conn, :forbidden, "research_downloads_suspended", "Research downloads are suspended")
  end

  def call(conn, {:error, {:decision_not_allowed, allowed}}) when is_list(allowed) do
    conn
    |> put_status(:unprocessable_entity)
    |> json(%{
      error: "decision_not_allowed",
      message: "That decision is not allowed for this review",
      details: %{allowed: allowed}
    })
  end

  def call(conn, {:error, {:blocked, blockers}}) when is_list(blockers) do
    conn
    |> put_status(:unprocessable_entity)
    |> json(%{
      error: "blocked",
      message: "The erasure is blocked",
      details: %{blockers: blockers}
    })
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
