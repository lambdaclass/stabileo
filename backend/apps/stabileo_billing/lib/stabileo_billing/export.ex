defmodule StabileoBilling.Export do
  @moduledoc """
  One row per movement of money for the accountant: each completed transaction, and each refund or
  chargeback as its own negative row, in one mode and period. Amounts are decimals with a dot,
  converted from the minor unit with the currency's own decimals; nothing is converted between
  currencies and no tax is computed here, only what the provider reported. The file is UTF-8 with a
  byte order mark and RFC 4180 quoting, and a cell that a spreadsheet would read as a formula is
  prefixed with an apostrophe.
  """

  import Ecto.Query

  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    BillingAdjustment,
    BillingPrice,
    BillingProduct,
    BillingTransaction
  }

  @zero_decimal ~w(CLP JPY KRW)
  @header ~w(date mode provider row_type provider_transaction_id provider_adjustment_id invoice_number kind product account_id account_email country currency gross tax discount fee net payout_currency payout_net refunded reconciliation)

  def csv(mode, from, to) do
    rows = transactions(mode, from, to) ++ adjustments(mode, from, to)
    rows = Enum.sort_by(rows, &Enum.at(&1, 0))
    "\uFEFF" <> Enum.map_join([@header | rows], "", &line/1)
  end

  defp transactions(mode, from, to) do
    from(t in BillingTransaction,
      left_join: a in Account,
      on: a.id == t.account_id,
      left_join: p in BillingPrice,
      on: p.id == t.price_id,
      left_join: pr in BillingProduct,
      on: pr.id == p.product_id,
      where:
        t.mode == ^mode and t.status == "completed" and t.billed_at >= ^from and t.billed_at < ^to,
      select: {t, a.email, pr.key}
    )
    |> Repo.all()
    |> Enum.map(fn {t, email, product} ->
      [
        iso(t.billed_at),
        t.mode,
        t.provider,
        "sale",
        t.external_id,
        "",
        t.invoice_number,
        t.kind,
        product,
        t.account_id,
        email,
        t.country,
        t.currency,
        money(t.total, t.currency),
        money(t.tax, t.currency),
        money(t.discount, t.currency),
        money(t.fee, t.currency),
        money(t.earnings, t.currency),
        t.payout_currency,
        money(t.payout_earnings, t.payout_currency),
        money(t.refunded_amount, t.currency),
        reconciliation(t)
      ]
    end)
  end

  defp adjustments(mode, from, to) do
    from(a in BillingAdjustment,
      join: t in BillingTransaction,
      on: t.id == a.transaction_id,
      left_join: acc in Account,
      on: acc.id == a.account_id,
      where:
        a.mode == ^mode and a.status == "approved" and a.action in ["refund", "chargeback"] and
          a.inserted_at >= ^from and a.inserted_at < ^to,
      select: {a, t, acc.email}
    )
    |> Repo.all()
    |> Enum.map(fn {a, t, email} ->
      [
        iso(a.inserted_at),
        a.mode,
        a.provider,
        a.action,
        t.external_id,
        a.external_id,
        t.invoice_number,
        t.kind,
        "",
        a.account_id,
        email,
        t.country,
        a.currency,
        money(-a.amount, a.currency),
        money(-a.tax, a.currency),
        "",
        "",
        "",
        "",
        "",
        "",
        "provider_reported"
      ]
    end)
  end

  defp reconciliation(%{credits_granted_micros: 0, kind: kind})
       when kind not in ["payment_method", "other"],
       do: "no_credits_granted"

  defp reconciliation(_t), do: "ok"

  defp money(nil, _currency), do: ""

  defp money(amount, currency) when currency in @zero_decimal, do: Integer.to_string(amount)

  defp money(amount, _currency) do
    sign = if amount < 0, do: "-", else: ""
    abs = abs(amount)

    "#{sign}#{div(abs, 100)}.#{abs |> rem(100) |> Integer.to_string() |> String.pad_leading(2, "0")}"
  end

  defp iso(nil), do: ""
  defp iso(%DateTime{} = at), do: DateTime.to_iso8601(at)

  defp line(cells), do: Enum.map_join(cells, ",", &cell/1) <> "\r\n"

  defp cell(nil), do: ""

  defp cell(value) do
    text = to_string(value)

    text =
      if String.match?(text, ~r/^[=+\-@\t\r]/) and not String.match?(text, ~r/^-\d/),
        do: "'" <> text,
        else: text

    if String.contains?(text, [",", "\"", "\n", "\r"]),
      do: "\"" <> String.replace(text, "\"", "\"\"") <> "\"",
      else: text
  end
end
