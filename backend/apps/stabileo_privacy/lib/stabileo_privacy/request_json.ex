defmodule StabileoPrivacy.RequestJSON do
  @moduledoc false

  alias StabileoPrivacy.{Impact, Ledger, Requests, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  def receipt(request) do
    %{
      reference: request.reference,
      kind: request.kind,
      status: request.status,
      received_at: request.received_at,
      executed_at: request.executed_at,
      confirmed: Ledger.coverage(request) in ~w(recorded none),
      results: Map.drop(request.results, ["review", "ordered"]),
      review_reasons: request.review_reasons,
      pending: pending(request)
    }
  end

  def public_receipt(request),
    do: %{reference: request.reference, kind: request.kind, received_at: request.received_at}

  def admin(request, uncertain \\ Ledger.uncertain()) do
    late = Requests.late(request)

    %{
      id: request.id,
      reference: request.reference,
      kind: request.kind,
      channel: request.channel,
      status: request.status,
      received_at: request.received_at,
      ack_due_at: request.ack_due_at,
      due_at: request.due_at,
      overdue: late != [],
      late: late,
      delays: Requests.delays(request),
      uncertain: request.reference in uncertain,
      ordered: request.status == "restricted" and Map.has_key?(request.results, "ordered"),
      pending_tasks: Tasks.pending_count(request.id),
      contact_email: request.contact_email,
      subject_email: request.subject_email,
      locale: request.locale,
      account_id: request.account_id,
      verification_method: request.verification_method,
      verification: request.verification,
      verified_at: request.verified_at,
      restricted_at: request.restricted_at,
      executed_at: request.executed_at,
      closed_at: request.closed_at,
      closing_code: request.closing_code,
      closing_reason: request.closing_reason,
      receipt_sent_at: request.receipt_sent_at,
      receipt_channel: request.receipt_channel,
      answered_at: request.answered_at,
      answer_channel: request.answer_channel,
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
      open_duplicates: Requests.duplicates(request),
      review_options: review_options(request),
      review_items: review_items(request),
      ledger: Ledger.coverage(request),
      bases: Impact.bases()
    })
  end

  defp review_items(request) do
    account = request.account_id && Repo.get(Account, request.account_id)
    decided = Map.get(request.results, "review", %{})

    for code <- request.review_reasons,
        account != nil and code in Impact.by_item() and not Map.has_key?(decided, code),
        into: %{},
        do: {code, Impact.items(account, code)}
  end

  defp review_options(request) do
    decided = Map.get(request.results, "review", %{})

    for code <- request.review_reasons, not Map.has_key?(decided, code), into: %{} do
      {code, Map.get(Impact.decisions(), code, [])}
    end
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
      evidence_kind: task.evidence_kind,
      note: task.note
    }
  end

  defp pending(request) do
    request.id
    |> Tasks.list()
    |> Enum.filter(&(&1.status in ~w(pending failed)))
    |> Enum.map(& &1.system)
    |> Enum.uniq()
  end
end
