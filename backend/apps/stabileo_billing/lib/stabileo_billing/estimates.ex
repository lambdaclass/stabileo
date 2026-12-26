defmodule StabileoBilling.Estimates do
  @moduledoc """
  What an AI operation is likely to cost, in credits, before it runs: a typical figure (p50) and a
  high one (p95). Measured from the last 30 days of real requests of that operation when there are
  at least #{20} with a reported cost; otherwise taken from the assumed table below, which comes
  from the labeled simulation (`priv/demo/economics.exs`, intermediate model) and says so in
  `source`. Each estimate also names cheaper ways to do the same work.
  """

  alias StabileoAi.{CostReport, Pricing}
  alias StabileoRepo.Features

  @min_samples 20

  @operations %{
    "chat" => %{requests: ["chat"], p50: 4.5, p95: 9.8},
    "conversation" => %{requests: ["chat"], p50: 70.5, p95: 130.1},
    "build_model" => %{
      requests: ["edit_model", "build_shed", "build_footbridge", "build_building"],
      p50: 130.9,
      p95: 238.9
    },
    "read_plan" => %{
      requests: ["read_dxf", "read_pdf", "read_image", "edit_model"],
      p50: 30.1,
      p95: 67.0,
      per: "sheet"
    },
    "engineering_review" => %{requests: ["engineering_review"], p50: 72.2, p95: 143.9},
    "edit_model" => %{requests: ["edit_model"], p50: 15.8, p95: 36.3}
  }

  @tiers %{"economico" => 0.1, "intermedio" => 1.0, "frontera" => 4.8}
  @models %{
    "economico" => "anthropic/claude-haiku-5.5",
    "intermedio" => "anthropic/claude-sonnet-5.5",
    "frontera" => "anthropic/claude-opus-5.5"
  }

  def operations, do: Map.keys(@operations)
  def tiers, do: Map.keys(@tiers)

  @doc "The model a tier runs on."
  def model(tier), do: Map.fetch!(@models, tier)

  @doc """
  The AI service operations a request may declare under a hold for `operation`: every call the
  panel makes for it, as the service names it. A model build sends the model tools, which the
  service names `edit_model`, and so does the corrected call after a plan reading.
  """
  def requests(operation), do: get_in(@operations, [operation, :requests]) || []

  @doc "`params`: `operation`, optional `tier` (default intermedio) and `sheets` for plan readings."
  def estimate(params) do
    with {:ok, op} <- fetch(params["operation"]),
         {:ok, tier} <- tier(params["tier"]),
         {:ok, sheets} <- sheets(op, params["sheets"]) do
      base = base(params["operation"], op)
      {:ok, build(params["operation"], op, tier, sheets, base)}
    end
  end

  defp build(name, op, tier, sheets, base) do
    factor = @tiers[tier] * sheets

    %{
      operation: name,
      tier: tier,
      sheets: if(op[:per], do: sheets),
      p50_micros: credits(base.p50 * factor),
      p95_micros: credits(base.p95 * factor),
      source: base.source,
      alternatives: alternatives(name, op, tier, sheets, base)
    }
  end

  defp alternatives(name, op, tier, sheets, base) do
    cheaper_tiers =
      for {t, f} <- @tiers, f < @tiers[tier] do
        %{
          kind: "tier",
          tier: t,
          p50_micros: credits(base.p50 * f * sheets),
          p95_micros: credits(base.p95 * f * sheets)
        }
      end

    by_sheet =
      if op[:per] && sheets > 1,
        do: [
          %{
            kind: "one_sheet",
            sheets: 1,
            p50_micros: credits(base.p50 * @tiers[tier]),
            p95_micros: credits(base.p95 * @tiers[tier])
          }
        ],
        else: []

    smaller =
      case name do
        "engineering_review" ->
          [
            %{
              kind: "one_element",
              operation: "edit_model",
              p50_micros: credits(15.8 * @tiers[tier]),
              p95_micros: credits(36.3 * @tiers[tier])
            }
          ]

        "conversation" ->
          [
            %{
              kind: "single_question",
              operation: "chat",
              p50_micros: credits(4.5 * @tiers[tier]),
              p95_micros: credits(9.8 * @tiers[tier])
            }
          ]

        _ ->
          []
      end

    Enum.sort_by(cheaper_tiers ++ by_sheet ++ smaller, & &1.p95_micros)
  end

  defp base(name, op) do
    case measured(op) do
      {p50, p95} when name not in ["conversation"] -> %{p50: p50, p95: p95, source: "measured"}
      _ -> %{p50: op.p50, p95: op.p95, source: "assumed"}
    end
  end

  defp measured(op) do
    now = DateTime.utc_now()
    report = CostReport.compute(DateTime.add(now, -30 * 86_400), now)
    rows = Enum.map(op.requests, &Map.get(report.by_operation, &1)) |> Enum.reject(&is_nil/1)
    samples = rows |> Enum.map(&(&1.requests - &1.cost_missing_requests)) |> Enum.sum()

    if samples >= @min_samples do
      markup = Features.ai_markup_percent()
      p50 = rows |> Enum.map(&(&1.cost_p50_micros || 0)) |> Enum.max()
      p95 = rows |> Enum.map(&(&1.cost_p95_micros || 0)) |> Enum.max()
      to_credits = &(Pricing.charge(&1, markup) / Pricing.token_micros())
      {to_credits.(p50), to_credits.(p95)}
    end
  end

  defp credits(n), do: round(n * Pricing.token_micros())

  defp fetch(name) when is_map_key(@operations, name), do: {:ok, @operations[name]}

  defp fetch(_),
    do:
      {:error,
       {:validation,
        %{"operation" => ["must be one of #{Enum.join(Enum.sort(Map.keys(@operations)), ", ")}"]}}}

  defp tier(nil), do: {:ok, "intermedio"}
  defp tier(t) when is_map_key(@tiers, t), do: {:ok, t}

  defp tier(_),
    do: {:error, {:validation, %{"tier" => ["must be one of economico, intermedio, frontera"]}}}

  defp sheets(%{per: "sheet"}, nil), do: {:ok, 1}
  defp sheets(%{per: "sheet"}, n) when is_integer(n) and n in 1..200, do: {:ok, n}

  defp sheets(%{per: "sheet"}, _),
    do: {:error, {:validation, %{"sheets" => ["must be a whole number from 1 to 200"]}}}

  defp sheets(_op, _), do: {:ok, 1}
end
