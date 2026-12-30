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

  @billing_errors %{
    billing_disabled: {:forbidden, "Plans and purchases are currently disabled"},
    billing_provider_unavailable: {:service_unavailable, "No payment provider is configured"},
    billing_provider_error: {:bad_gateway, "The payment provider could not be reached"},
    billing_already_subscribed: {:conflict, "This account already has a subscription"},
    billing_refund_in_flight:
      {:conflict,
       "A refund of this payment is in flight or its result is unknown: check the provider before asking again"},
    billing_refund_uncertain:
      {:bad_gateway,
       "The provider did not answer: the refund may have been made. It is recorded as uncertain; check the provider before asking again"},
    billing_policy_undecided:
      {:conflict, "Nothing is sold until the pending credit rules are decided"},
    billing_sales_closed: {:conflict, "New purchases are closed for now"},
    billing_price_mismatch:
      {:conflict, "This price is under review at the payment provider: it cannot be bought now"},
    billing_plan_required: {:conflict, "Credit packs need a plan first"},
    billing_no_subscription: {:not_found, "This account has no subscription"},
    billing_no_customer: {:not_found, "This account has not bought anything yet"},
    billing_no_receipt: {:not_found, "This payment has no receipt yet"},
    billing_rate_limited: {:too_many_requests, "Too many requests. Try again later."},
    billing_simulator_unavailable: {:not_found, "The payment simulator is not running here"},
    finance_forbidden: {:forbidden, "This needs the billing role"},
    billing_live_locked:
      {:forbidden, "Real money is disabled in this build: only test data can change"},
    spend_controls_sandbox_only:
      {:forbidden, "Spending controls can only be changed in the sandbox for now"},
    insufficient_credits:
      {:unprocessable_entity, "Not enough credits available for this operation"},
    hold_closed: {:conflict, "These credits are no longer set aside"},
    over_reservation:
      {:unprocessable_entity, "That is more than was set aside for this operation"},
    quote_not_found: {:not_found, "That estimate does not exist for this account"},
    quote_expired: {:conflict, "That estimate expired: ask for a new one"},
    quote_used: {:conflict, "That estimate was already used for another reservation"},
    step_key_reused: {:conflict, "That step was already run with a different request"}
  }

  @spend_conflicts %{
    confirmation_required: "This operation needs a confirmation",
    quote_stale: "The price changed since the estimate: ask for a new one",
    idempotency_key_reused: "That key already reserved a different operation",
    reservation_mismatch: "The request is not the operation these credits were set aside for"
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

  def call(conn, {:error, reason}) when is_map_key(@billing_errors, reason) do
    {status, message} = Map.fetch!(@billing_errors, reason)
    error(conn, status, to_string(reason), message)
  end

  def call(conn, {:error, {reason, details}}) when is_map_key(@spend_conflicts, reason) do
    conn
    |> Plug.Conn.put_status(:conflict)
    |> Phoenix.Controller.json(%{
      error: to_string(reason),
      message: Map.fetch!(@spend_conflicts, reason),
      details: details
    })
  end

  def call(conn, {:error, {:spend_refused, details}}) do
    conn
    |> Plug.Conn.put_status(:unprocessable_entity)
    |> Phoenix.Controller.json(%{
      error: "spend_refused",
      message: "This operation is over a limit or over what is available",
      details: details
    })
  end

  def call(conn, {:error, {:billing_top_up_not_allowed, reason}}) when is_binary(reason) do
    conn
    |> put_status(:conflict)
    |> json(%{
      error: "billing_top_up_not_allowed",
      message: "A top-up is not available for this account now",
      details: %{reason: reason}
    })
  end

  def call(conn, {:error, {:billing_provider_refused, detail}}) when is_binary(detail) do
    error(conn, :unprocessable_entity, "billing_provider_refused", detail)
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

  def call(conn, {:error, :ai_spend_cap}) do
    error(conn, :payment_required, "spend_cap_reached", "This request is over the spending limit")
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
    sends_unsettled:
      "A conversion being sent has no outcome yet, or a subscription is still being ended",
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
