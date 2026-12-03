defmodule StabileoMarketing.SpendCsv do
  @moduledoc """
  Reads an Ads Manager export, in English or Spanish: campaign, ad set and ad names, the amount
  spent with its currency in the header (`Amount spent (USD)`), and the reporting start and end,
  or a single day. A line without a campaign or with nothing spent is left out.

  Amounts have at most two decimals, so a lone separator followed by exactly three digits
  (`12,500`, `1.234`) is read as thousands. An amount whose digits are not grouped in a way either
  convention writes is refused with its line number.
  """

  @max_lines 20_000

  @columns %{
    campaign: ["campaign name", "nombre de la campaña", "campaña"],
    ad_set: ["ad set name", "nombre del conjunto de anuncios", "conjunto de anuncios"],
    ad: ["ad name", "nombre del anuncio", "anuncio"],
    day_from: ["reporting starts", "inicio del informe", "day", "día", "dia"],
    day_to: ["reporting ends", "fin del informe", "day", "día", "dia"]
  }

  def parse(text) when is_binary(text) do
    case text |> String.replace_prefix("﻿", "") |> rows() do
      [] -> invalid("is empty")
      [header | body] -> read(header, body)
    end
  end

  def parse(_text), do: invalid("is empty")

  defp read(header, body) do
    names = Enum.map(header, &(&1 |> String.trim() |> String.downcase()))

    with {:ok, columns} <- columns(names),
         {:ok, amount_at, currency} <- amount_column(names),
         true <- length(body) <= @max_lines || invalid("has more than #{@max_lines} lines") do
      lines(body, columns, amount_at, currency)
    end
  end

  defp lines(body, columns, amount_at, currency) do
    body
    |> Enum.with_index(2)
    |> Enum.reduce_while({:ok, []}, fn {row, n}, {:ok, acc} ->
      case line(row, columns, amount_at, currency) do
        :skip -> {:cont, {:ok, acc}}
        {:ok, line} -> {:cont, {:ok, [line | acc]}}
        {:error, why} -> {:halt, invalid("line #{n}: #{why}")}
      end
    end)
    |> case do
      {:ok, lines} -> {:ok, Enum.reverse(lines)}
      error -> error
    end
  end

  defp columns(names) do
    found = Map.new(@columns, fn {key, options} -> {key, Enum.find_index(names, &(&1 in options))} end)

    if found.campaign && found.day_from && found.day_to,
      do: {:ok, found},
      else: invalid("needs the campaign name and the reporting start and end, or the day")
  end

  defp amount_column(names) do
    Enum.find_value(names, invalid("needs the amount spent, with its currency"), fn name ->
      case Regex.run(~r/^(amount spent|importe gastado)\s*\(([a-z]{3})\)$/, name) do
        [_, _, currency] -> {:ok, Enum.find_index(names, &(&1 == name)), String.upcase(currency)}
        nil -> nil
      end
    end)
  end

  defp line(row, columns, amount_at, currency) do
    campaign = cell(row, columns.campaign)

    with false <- campaign == "",
         {:ok, amount} <- amount(cell(row, amount_at)),
         false <- Decimal.equal?(amount, 0),
         {:ok, from} <- date(cell(row, columns.day_from)),
         {:ok, to} <- date(cell(row, columns.day_to)) do
      {:ok,
       %{
         campaign: campaign,
         ad_set: cell(row, columns.ad_set),
         ad: cell(row, columns.ad),
         day_from: from,
         day_to: to,
         amount: amount,
         currency: currency
       }}
    else
      true -> :skip
      {:error, why} -> {:error, why}
    end
  end

  defp cell(_row, nil), do: ""
  defp cell(row, at), do: row |> Enum.at(at, "") |> String.trim()

  defp amount(""), do: {:ok, Decimal.new(0)}

  defp amount(text) do
    normalized =
      cond do
        text =~ ~r/^[1-9]\d{0,2}(,\d{3})+$/ -> String.replace(text, ",", "")
        text =~ ~r/^[1-9]\d{0,2}(\.\d{3})+$/ -> String.replace(text, ".", "")
        text =~ ~r/^(\d+|[1-9]\d{0,2}(,\d{3})+)(\.\d+)?$/ -> String.replace(text, ",", "")
        text =~ ~r/^(\d+|[1-9]\d{0,2}(\.\d{3})+),\d+$/ -> text |> String.replace(".", "") |> String.replace(",", ".")
        true -> nil
      end

    with true <- is_binary(normalized),
         {amount, ""} <- Decimal.parse(normalized) do
      {:ok, Decimal.round(amount, 2)}
    else
      _ -> {:error, "#{inspect(text)} is not an amount"}
    end
  end

  defp date(text) do
    case Date.from_iso8601(text) do
      {:ok, date} -> {:ok, date}
      _ -> {:error, "#{inspect(text)} is not a date (YYYY-MM-DD)"}
    end
  end

  defp invalid(why), do: {:error, {:validation, %{csv: [why]}}}

  @doc false
  def rows(text) do
    text
    |> String.graphemes()
    |> Enum.reduce({[], [], "", false}, &step/2)
    |> finish()
    |> Enum.reject(&(&1 == [""]))
  end

  defp step("\"", {rows, row, cell, false}) when cell == "", do: {rows, row, cell, true}
  defp step("\"", {rows, row, cell, true}), do: {rows, row, cell, :quote}
  defp step("\"", {rows, row, cell, :quote}), do: {rows, row, cell <> "\"", true}
  defp step(",", {rows, row, cell, quoted}) when quoted in [false, :quote], do: {rows, [cell | row], "", false}
  defp step(nl, {rows, row, cell, quoted}) when nl in ["\n", "\r\n", "\r"] and quoted in [false, :quote],
    do: {[Enum.reverse([cell | row]) | rows], [], "", false}

  defp step(char, {rows, row, cell, :quote}), do: {rows, row, cell <> char, false}
  defp step(char, {rows, row, cell, quoted}), do: {rows, row, cell <> char, quoted}

  defp finish({rows, [], "", _quoted}), do: Enum.reverse(rows)
  defp finish({rows, row, cell, _quoted}), do: Enum.reverse([Enum.reverse([cell | row]) | rows])
end
