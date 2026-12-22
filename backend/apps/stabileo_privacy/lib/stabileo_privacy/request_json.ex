defmodule StabileoPrivacy.RequestJSON do
  @moduledoc false

  alias StabileoPrivacy.Requests

  def receipt(request) do
    %{
      reference: request.reference,
      kind: request.kind,
      status: request.status,
      received_at: request.received_at,
      executed_at: request.executed_at,
      results: request.results,
      review_reasons: request.review_reasons,
      pending: pending(request)
    }
  end

  def public_receipt(request),
    do: %{reference: request.reference, kind: request.kind, received_at: request.received_at}

  def admin(request) do
    %{
      id: request.id,
      reference: request.reference,
      kind: request.kind,
      channel: request.channel,
      status: request.status,
      received_at: request.received_at,
      due_at: request.due_at,
      overdue: overdue?(request),
      contact_email: request.contact_email,
      locale: request.locale,
      account_id: request.account_id,
      verification_method: request.verification_method,
      verified_at: request.verified_at,
      restricted_at: request.restricted_at,
      executed_at: request.executed_at,
      closed_at: request.closed_at,
      closing_reason: request.closing_reason,
      receipt_sent_at: request.receipt_sent_at,
      review_reasons: request.review_reasons,
      review_due_at: request.review_due_at,
      results: request.results,
      notes: request.notes,
      assignee_id: request.assignee_id,
      identifiers_purged_at: request.identifiers_purged_at,
      inserted_at: request.inserted_at,
      updated_at: request.updated_at
    }
  end

  def detail(request, tasks) do
    request
    |> admin()
    |> Map.merge(%{
      tasks: Enum.map(tasks, &task/1),
      match: Requests.match(request),
      open_duplicates: Requests.duplicates(request)
    })
  end

  def task(task) do
    %{
      id: task.id,
      system: task.system,
      action: task.action,
      status: task.status,
      details: task.details,
      due_at: task.due_at,
      completed_at: task.completed_at,
      completed_by_id: task.completed_by_id,
      note: task.note
    }
  end

  def impact(impact), do: impact

  defp pending(request) do
    request.id
    |> StabileoPrivacy.Tasks.list()
    |> Enum.filter(&(&1.status in ~w(pending failed)))
    |> Enum.map(& &1.system)
    |> Enum.uniq()
  end

  defp overdue?(request) do
    now = DateTime.utc_now()
    open = request.status in StabileoRepo.Schemas.PrivacyRequest.open_statuses()

    cond do
      not open ->
        false

      request.status == "needs_review" and request.review_due_at ->
        DateTime.compare(request.review_due_at, now) == :lt

      request.status == "executed" ->
        false

      request.due_at ->
        DateTime.compare(request.due_at, now) == :lt

      true ->
        false
    end
  end
end
