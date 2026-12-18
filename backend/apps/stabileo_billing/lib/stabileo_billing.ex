defmodule StabileoBilling do
  @moduledoc """
  Plans, subscriptions, credit packs and the money behind them. See `specs/services/billing.md`.

  A deployment runs one provider (`BILLING_PROVIDER`): `simulated`, which moves no money, or
  `paddle`. Everything it writes carries the provider's mode: `test` for the simulator and Paddle
  Sandbox, `live` for real money. This build refuses Paddle live: `live_allowed?/0` is read at
  compile time (`config :stabileo_billing, :live_allowed`, false unless a config file says otherwise),
  so no runtime setting or environment variable can make it charge a card.
  """

  alias StabileoBilling.Providers.{Paddle, Simulated}
  alias StabileoRepo.Features

  @providers %{"paddle" => Paddle, "simulated" => Simulated}
  @live_allowed Application.compile_env(:stabileo_billing, :live_allowed, false)

  def live_allowed?, do: @live_allowed

  @doc "On when the runtime flag is on and the deployment's provider is configured."
  def enabled?, do: Features.billing_enabled?() and provider() != nil

  @doc "The provider module this deployment runs, or nil when none is set or it is not configured."
  def provider do
    with name when is_binary(name) <- provider_name(),
         {:ok, module} <- Map.fetch(@providers, name),
         true <- module.configured?() do
      module
    else
      _ -> nil
    end
  end

  @doc "`{:ok, module}` when billing is on and its provider configured."
  def fetch_provider do
    if Features.billing_enabled?() do
      case provider() do
        nil -> {:error, :billing_provider_unavailable}
        module when is_atom(module) -> {:ok, module}
      end
    else
      {:error, :billing_disabled}
    end
  end

  def provider_name, do: settings()[:provider] |> presence()

  def module_for(name) do
    case Map.fetch(@providers, name) do
      {:ok, module} -> {:ok, module}
      :error -> {:error, :not_found}
    end
  end

  @doc "`test` or `live`; `test` when nothing is configured, so nothing is ever taken for real money by default."
  def mode do
    case provider() do
      nil -> "test"
      module -> module.mode()
    end
  end

  def sandbox?, do: mode() == "test"

  @doc "Credit micros in one whole credit: the AI balance's token (`StabileoAi.Pricing`)."
  def credit_micros, do: StabileoAi.Pricing.token_micros()

  def app_url,
    do:
      (settings()[:app_url] || Application.get_env(:stabileo_auth, :app_frontend_url) || "")
      |> String.trim_trailing("/")

  def settings, do: Application.get_env(:stabileo_billing, :config, [])

  def presence(value) when is_binary(value), do: StabileoUtils.presence(value)
  def presence(_value), do: nil
end
