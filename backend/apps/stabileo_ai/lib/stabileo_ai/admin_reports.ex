defmodule StabileoAi.AdminReports do
  @moduledoc "What staff read about the service: who uses it, and the payments."

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AiBalance, AiPayment, AiRequest, Feedback}

  @account_sorts [
    :email,
    :balance_micros,
    :requests,
    :charged_micros,
    :paid_cents,
    :last_request_at,
    :requested_at
  ]
  @payment_sorts [:inserted_at, :paid_at, :amount_cents]

  @doc """
  The accounts with an AI balance or an open request for trial tokens, each with its balance, its
  use, what it paid and its open request; with `search` (email or name), any account that matches,
  balance or not. Filters: `paid` (`"true"` keeps those that paid) and `requested` (`"true"` keeps
  those whose request is open).
  """
  def accounts(params) do
    usage =
      from(r in AiRequest,
        group_by: r.account_id,
        select: %{
          account_id: r.account_id,
          requests: count(r.id),
          charged_micros: sum(r.charged_micros),
          last_request_at: max(r.inserted_at)
        }
      )

    paid =
      from(p in AiPayment,
        where: not is_nil(p.paid_at),
        group_by: p.account_id,
        select: %{
          account_id: p.account_id,
          paid_cents: sum(p.amount_cents - p.refunded_cents)
        }
      )

    open =
      from(f in Feedback,
        where: f.kind == "ai_tokens" and f.status != "done" and not is_nil(f.account_id),
        select: %{account_id: f.account_id, id: f.id, at: f.inserted_at, message: f.message}
      )

    rows =
      from(a in Account,
        left_join: b in AiBalance,
        on: b.account_id == a.id and b.mode == "live",
        left_join: u in subquery(usage),
        on: u.account_id == a.id,
        left_join: p in subquery(paid),
        on: p.account_id == a.id,
        left_join: r in subquery(open),
        on: r.account_id == a.id,
        select: %{
          id: a.id,
          email: a.email,
          name: a.name,
          balance_micros: type(coalesce(b.balance_micros, 0), :integer),
          requests: type(coalesce(u.requests, 0), :integer),
          charged_micros: type(coalesce(u.charged_micros, 0), :integer),
          paid_cents: type(coalesce(p.paid_cents, 0), :integer),
          last_request_at: u.last_request_at,
          request_id: r.id,
          requested_at: r.at,
          request_message: r.message
        }
      )
      |> listed(params["search"])

    from(s in subquery(rows))
    |> only_paid(params["paid"])
    |> only_requested(params["requested"])
    |> Listing.paginate(params, @account_sorts, :last_request_at, default_dir: :desc)
  end

  @doc "The account's request for trial tokens that is not done yet, or nil."
  def open_request(account_id) do
    Feedback.open_ai_tokens(account_id)
    |> select([f], %{id: f.id, message: f.message, inserted_at: f.inserted_at})
    |> Repo.one()
  end

  @doc "Every payment with its account's email. Filters: `status` and `search` (email or name)."
  def payments(params) do
    rows =
      from(p in AiPayment,
        join: a in Account,
        on: a.id == p.account_id,
        select: %{
          id: p.id,
          account_id: a.id,
          email: a.email,
          source: p.source,
          amount_cents: p.amount_cents,
          currency: p.currency,
          status: p.status,
          refunded_cents: p.refunded_cents,
          paid_at: p.paid_at,
          inserted_at: p.inserted_at
        }
      )
      |> search(params["search"])
      |> status(params["status"])

    from(s in subquery(rows))
    |> Listing.paginate(params, @payment_sorts, :inserted_at, default_dir: :desc)
  end

  defp search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [_row, a], ilike(a.email, ^pattern) or ilike(a.name, ^pattern))
  end

  defp search(query, _term), do: query

  defp status(query, status) when is_binary(status) and status != "" do
    if status in AiPayment.statuses(),
      do: where(query, [p], p.status == ^status),
      else: where(query, false)
  end

  defp status(query, _status), do: query

  defp listed(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [a], ilike(a.email, ^pattern) or ilike(a.name, ^pattern))
  end

  defp listed(query, _term),
    do: where(query, [_a, b, _u, _p, r], not is_nil(b.id) or not is_nil(r.id))

  defp only_requested(query, "true"), do: where(query, [s], not is_nil(s.request_id))
  defp only_requested(query, _requested), do: query

  defp only_paid(query, "true"), do: where(query, [s], s.paid_cents > 0)
  defp only_paid(query, _paid), do: query
end
